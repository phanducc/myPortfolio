// Đóng gói web để triển khai:
// - Hash nội dung theo từng tầng phụ thuộc vào dist/_a/<path>.<8hex>.<ext> để cache immutable 1 năm
// - Giữ nguyên URL công khai gốc cho HTML, /sw.js, /_headers, /manifest.webmanifest, /speculation.json, /robots.txt, favicon & OG/PWA icons
// - Tự động sinh CACHE_VERSION và PRECACHE_URLS cho /sw.js
// - Kiểm tra chặt chẽ sau khi build (CSP không 'unsafe-inline', không style=/script inline, mọi đường dẫn /_a/* tồn tại)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild, transform } from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const PUBLIC = [
  'index.html',
  '404.html',
  'base.css',
  'style.css',
  '_headers',
  'manifest.webmanifest',
  'speculation.json',
  'sitemap.xml',
  'robots.txt',
  'sw.js',
  'favicon.ico',
  'apple-touch-icon.png',
  'chitieu',
  'taisanvang',
  'games',
  'lab',
  'app',
  'assets',
];

const HTML_ROUTES = [
  'index.html',
  '404.html',
  'games/index.html',
  'lab/index.html',
  'chitieu/index.html',
  'taisanvang/index.html',
];
const UNHASHED_STATIC = new Set([
  '_headers',
  'manifest.webmanifest',
  'speculation.json',
  'sitemap.xml',
  'robots.txt',
  'favicon.ico',
  'apple-touch-icon.png',
  'assets/og-cover.png',
]);
const UNHASHED_PREFIXES = ['assets/pwa/'];

const SKIP_MIN_RE = /(^|[\\/])vendor[\\/]|\.min\.js$/;
const FORBIDDEN_DIST = [
  '.git',
  '.github',
  'worker.js',
  'functions',
  'dev',
  'scripts',
  'tests',
  'types',
  'firestore.rules',
  'README.md',
  'package.json',
  'package-lock.json',
  'biome.json',
  'jsconfig.json',
];

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

function hashBytes(buf, len = 8) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, len);
}

function hashedRel(relPosix, buf) {
  const parsed = path.posix.parse(relPosix);
  const h = hashBytes(buf, 8);
  const fileName = `${parsed.name}.${h}${parsed.ext}`;
  return parsed.dir ? `_a/${parsed.dir}/${fileName}` : `_a/${fileName}`;
}

function isUnhashedStatic(relPosix) {
  if (UNHASHED_STATIC.has(relPosix)) return true;
  return UNHASHED_PREFIXES.some((prefix) => relPosix.startsWith(prefix));
}

function writeDist(relPosix, data) {
  const out = path.join(dist, relPosix);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, data);
}

async function minifyJs(text, relPosix) {
  if (SKIP_MIN_RE.test(relPosix)) return Buffer.from(text, 'utf8');
  const out = await transform(text, {
    loader: 'js',
    minify: true,
    legalComments: 'none',
    target: 'es2020',
    charset: 'utf8',
  });
  return Buffer.from(out.code, 'utf8');
}

async function minifyCss(text) {
  const out = await transform(text, {
    loader: 'css',
    minify: true,
    legalComments: 'none',
    charset: 'utf8',
  });
  return Buffer.from(out.code, 'utf8');
}

function rewriteCssUrls(text, cssRelPosix, manifestMap) {
  const cssDir = '/' + path.posix.dirname(cssRelPosix);
  return text.replace(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/g, (full, quote, ref) => {
    if (/^(data:|blob:|https?:|\/\/)/i.test(ref)) return full;
    const cleanRef = ref.split('#')[0].split('?')[0];
    const resolved = ref.startsWith('/') ? cleanRef : path.posix.normalize(path.posix.join(cssDir, cleanRef));
    const mapped = manifestMap.get(resolved);
    if (!mapped) return full;
    const suffix = ref.slice(cleanRef.length);
    return `url(${quote}${mapped}${suffix}${quote})`;
  });
}

function rewriteJsRefs(text, jsRelPosix, manifestMap) {
  if (SKIP_MIN_RE.test(jsRelPosix)) return text;
  const jsDir = '/' + path.posix.dirname(jsRelPosix);
  return text.replace(
    /(['"])(\/(?:assets|app)\/[^'"\\]+|\.\.?\/[^'"\\]+\.(?:js|css|svg|png|webp|woff2))\1/g,
    (full, quote, ref) => {
      const cleanRef = ref.split('#')[0].split('?')[0];
      const resolved = ref.startsWith('/')
        ? cleanRef
        : path.posix.normalize(path.posix.join(jsDir, cleanRef));
      const mapped = manifestMap.get(resolved);
      if (!mapped) return full;
      const suffix = ref.slice(cleanRef.length);
      return `${quote}${mapped}${suffix}${quote}`;
    },
  );
}

function rewriteHtmlRefs(text, manifestMap) {
  return text.replace(/\b(href|src)\s*=\s*(["'])(\/[^"'?#\s]+)\2/gi, (full, attr, quote, ref) => {
    const mapped = manifestMap.get(ref);
    if (!mapped) return full;
    return `${attr}=${quote}${mapped}${quote}`;
  });
}

const CORE_PRECACHE_STATIC = new Set([
  '/assets/fonts/fonts.css',
  '/base.css',
  '/style.css',
  '/app/app-shell.css',
  '/app/games.css',
  '/app/lab.css',
  '/assets/avatar.webp',
  '/assets/logo-80.webp',
  '/assets/logo-176.webp',
  '/app/sw-register.js',
]);
const PUBLIC_CSS_FOR_ICONS = new Set([
  'base.css',
  'style.css',
  'app/app-shell.css',
  'app/games.css',
  'app/lab.css',
]);

function isCoreStaticAsset(origWebPath) {
  return CORE_PRECACHE_STATIC.has(origWebPath) || origWebPath.startsWith('/assets/fonts/');
}

fs.rmSync(dist, { recursive: true, force: true });

for (const item of PUBLIC) {
  if (!fs.existsSync(path.join(root, item))) {
    throw new Error(`Thiếu mục PUBLIC: ${item}`);
  }
}

const manifestMap = new Map(); // '/style.css' -> '/_a/style.<hash>.css'
let beforeBytes = 0;
let afterBytes = 0;

function recordStats(rawBuf, outBuf) {
  beforeBytes += rawBuf.length;
  afterBytes += outBuf.length;
}

const allAssets = Array.from(walk(path.join(root, 'assets')))
  .map((p) => toPosix(path.relative(root, p)))
  .sort();
const allApp = Array.from(walk(path.join(root, 'app')))
  .map((p) => toPosix(path.relative(root, p)))
  .sort();

// Tầng 1: tài nguyên gốc không phụ thuộc file khác (font/icon/ảnh trừ og/pwa/fonts.css + app/vendor/*.js)
const tier1Files = [
  ...allAssets.filter((rel) => rel !== 'assets/fonts/fonts.css' && !isUnhashedStatic(rel)),
  ...allApp.filter((rel) => rel.startsWith('app/vendor/') && rel.endsWith('.js')),
];

for (const rel of tier1Files) {
  const raw = fs.readFileSync(path.join(root, rel));
  const outRel = hashedRel(rel, raw);
  writeDist(outRel, raw);
  manifestMap.set('/' + rel, '/' + outRel);
  recordStats(raw, raw);
}

// Tầng 2: CSS (rewrite url() -> minify -> hash)
const cssFiles = [
  'assets/fonts/fonts.css',
  'base.css',
  'style.css',
  'app/app-shell.css',
  'app/app.css',
  'app/games.css',
  'app/lab.css',
];
const publicCssIcons = new Set();
for (const rel of cssFiles) {
  const raw = fs.readFileSync(path.join(root, rel));
  const rewritten = rewriteCssUrls(raw.toString('utf8'), rel, manifestMap);
  if (PUBLIC_CSS_FOR_ICONS.has(rel)) {
    const iconRefs = rewritten.match(/\/_a\/assets\/icons\/[a-zA-Z0-9_.\-/]+/g) || [];
    for (const ref of iconRefs) publicCssIcons.add(ref);
  }
  const outBuf = await minifyCss(rewritten);
  const outRel = hashedRel(rel, outBuf);
  writeDist(outRel, outBuf);
  manifestMap.set('/' + rel, '/' + outRel);
  recordStats(raw, outBuf);
}

// Tầng 3: Script đăng ký Service Worker (tệp classic độc lập)
const swRegRel = 'app/sw-register.js';
const swRegRaw = fs.readFileSync(path.join(root, swRegRel));
const swRegOut = await minifyJs(swRegRaw.toString('utf8'), swRegRel);
const swRegOutRel = hashedRel(swRegRel, swRegOut);
writeDist(swRegOutRel, swRegOut);
manifestMap.set('/' + swRegRel, '/' + swRegOutRel);
recordStats(swRegRaw, swRegOut);

// Tầng 4: Đóng gói & tree-shake ES Modules bằng esbuild (chia chunk tự động + nạp động game)
const bundleEntries = [
  'app/home.js',
  'app/notfound.js',
  'app/firebase.js',
  'app/chitieu.js',
  'app/taisanvang.js',
  'app/games/hub.js',
  'app/lab.js',
];
const rewriteAssetsPlugin = {
  name: 'rewrite-assets',
  setup(build) {
    build.onLoad({ filter: /\.js$/ }, async (args) => {
      if (args.path.includes(`${path.sep}node_modules${path.sep}`)) return null;
      const relPosix = toPosix(path.relative(root, args.path));
      const raw = fs.readFileSync(args.path, 'utf8');
      const contents = rewriteJsRefs(raw, relPosix, manifestMap);
      return { contents, loader: 'js', resolveDir: path.dirname(args.path) };
    });
  },
};

const bundleResult = await esbuild({
  absWorkingDir: root,
  entryPoints: bundleEntries.map((rel) => path.join(root, rel)),
  outbase: path.join(root, 'app'),
  outdir: path.join(dist, '_a/app'),
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  target: 'es2020',
  entryNames: '[dir]/[name].[hash]',
  chunkNames: 'chunks/[name]-[hash]',
  legalComments: 'none',
  charset: 'utf8',
  metafile: true,
  plugins: [rewriteAssetsPlugin],
});

for (const info of Object.values(bundleResult.metafile.inputs)) {
  beforeBytes += info.bytes;
}

const publicBundleSeedKeys = new Set();
for (const [outKey, info] of Object.entries(bundleResult.metafile.outputs)) {
  afterBytes += info.bytes;
  if (info.entryPoint) {
    const entryRel = toPosix(path.relative(root, path.resolve(root, info.entryPoint)));
    const outDistRel = toPosix(path.relative(dist, path.resolve(root, outKey)));
    manifestMap.set('/' + entryRel, '/' + outDistRel);
    if (
      entryRel === 'app/home.js' ||
      entryRel === 'app/notfound.js' ||
      entryRel === 'app/games/hub.js' ||
      entryRel === 'app/lab.js'
    ) {
      publicBundleSeedKeys.add(toPosix(outKey));
    }
  }
}

// Truy vết toàn bộ chunk JS của trang công khai (trang chủ + góc trò chơi gồm chunk nạp động)
const coreJsWebPaths = new Set();
const bundleQueue = Array.from(publicBundleSeedKeys);
const visitedBundleKeys = new Set(bundleQueue);
while (bundleQueue.length > 0) {
  const key = bundleQueue.shift();
  const absOut = path.resolve(root, key);
  coreJsWebPaths.add('/' + toPosix(path.relative(dist, absOut)));
  const info = bundleResult.metafile.outputs[key];
  if (!info) continue;
  for (const imp of info.imports || []) {
    const normKey = toPosix(path.relative(root, path.resolve(root, imp.path)));
    if (bundleResult.metafile.outputs[normKey] && !visitedBundleKeys.has(normKey)) {
      visitedBundleKeys.add(normKey);
      bundleQueue.push(normKey);
    }
  }
}

// Kiểm tra không bỏ sót file app/ hay assets/ nào chưa xử lý
const bundledInputs = new Set(
  Object.keys(bundleResult.metafile.inputs).map((k) => toPosix(path.relative(root, path.resolve(root, k)))),
);
const handledRel = new Set([...tier1Files, ...cssFiles, swRegRel, ...bundleEntries]);
for (const rel of allAssets) {
  if (!handledRel.has(rel) && !isUnhashedStatic(rel)) {
    throw new Error(`Chưa phân tầng hash cho file assets: ${rel}`);
  }
}
for (const rel of allApp) {
  if (handledRel.has(rel) || isUnhashedStatic(rel)) continue;
  if (rel.endsWith('.js') && bundledInputs.has(rel)) continue;
  throw new Error(`Tệp trong app/ không được đóng gói hoặc đưa vào bản build: ${rel}`);
}

// Tầng 5: HTML (rewrite local href/src đã hash, minify, giữ nguyên route gốc)
const builtHtmlMap = new Map();
for (const rel of HTML_ROUTES) {
  const raw = fs.readFileSync(path.join(root, rel));
  const rewritten = rewriteHtmlRefs(raw.toString('utf8'), manifestMap);
  const minified = await minifyHtml(rewritten, {
    collapseWhitespace: true,
    conservativeCollapse: true,
    removeComments: true,
    minifyCSS: false,
    minifyJS: false,
    removeRedundantAttributes: true,
  });
  const outBuf = Buffer.from(minified, 'utf8');
  writeDist(rel, outBuf);
  builtHtmlMap.set(rel, outBuf);
  recordStats(raw, outBuf);
}

// Tầng 6: File passthrough không hash + Service Worker (/sw.js)
const passthroughFiles = [
  '_headers',
  'manifest.webmanifest',
  'speculation.json',
  'sitemap.xml',
  'robots.txt',
  'favicon.ico',
  'apple-touch-icon.png',
  ...allAssets.filter(isUnhashedStatic),
];

for (const rel of passthroughFiles) {
  const raw = fs.readFileSync(path.join(root, rel));
  writeDist(rel, raw);
  recordStats(raw, raw);
}

const versionHasher = crypto.createHash('sha256');
for (const [k, v] of Array.from(manifestMap.entries()).sort()) {
  versionHasher.update(`${k}=>${v}\n`);
}
for (const [outKey, info] of Object.entries(bundleResult.metafile.outputs).sort(([a], [b]) =>
  a.localeCompare(b),
)) {
  versionHasher.update(`${outKey}:${info.bytes}\n`);
}
for (const rel of HTML_ROUTES) versionHasher.update(builtHtmlMap.get(rel));
const cacheVersion = versionHasher.digest('hex').slice(0, 10);

const corePrecacheSet = new Set([
  '/',
  '/games/',
  '/lab/',
  '/404.html',
  '/manifest.webmanifest',
  '/favicon.ico',
]);
for (const [origPath, hashedPath] of manifestMap.entries()) {
  if (isCoreStaticAsset(origPath)) corePrecacheSet.add(hashedPath);
}
for (const webPath of coreJsWebPaths) {
  corePrecacheSet.add(webPath);
}

const optionalPrecacheSet = new Set(publicCssIcons);
for (const htmlRel of ['index.html', '404.html', 'games/index.html', 'lab/index.html']) {
  const text = builtHtmlMap.get(htmlRel).toString('utf8');
  const refs = text.match(/\/_a\/assets\/(?:icons|projects|memes)\/[a-zA-Z0-9_.\-/]+/g) || [];
  for (const ref of refs) optionalPrecacheSet.add(ref);
}
for (const jsWebPath of coreJsWebPaths) {
  const text = fs.readFileSync(path.join(dist, jsWebPath.slice(1)), 'utf8');
  const refs = text.match(/\/_a\/assets\/(?:icons|projects|memes)\/[a-zA-Z0-9_.\-/]+/g) || [];
  for (const ref of refs) optionalPrecacheSet.add(ref);
}

const corePrecacheUrls = Array.from(corePrecacheSet).sort();
const optionalPrecacheUrls = Array.from(optionalPrecacheSet)
  .filter((u) => !corePrecacheSet.has(u))
  .sort();

const swRaw = fs.readFileSync(path.join(root, 'sw.js'));
const swInjected = swRaw
  .toString('utf8')
  .replace("'__CACHE_VERSION__'", JSON.stringify(cacheVersion))
  .replace("/*__CORE_PRECACHE_URLS__*/['/', '/games/', '/404.html']", JSON.stringify(corePrecacheUrls))
  .replace('/*__OPTIONAL_PRECACHE_URLS__*/[]', JSON.stringify(optionalPrecacheUrls));
const swOut = await minifyJs(swInjected, 'sw.js');
writeDist('sw.js', swOut);
recordStats(swRaw, swOut);

// Tầng 7: Kiểm tra bất biến sau khi build
const distHeaders = fs.readFileSync(path.join(dist, '_headers'), 'utf8');
const activeHeaderLines = distHeaders
  .split(/\r?\n/)
  .filter((l) => l.trim() && !l.trim().startsWith('#'))
  .join('\n');
if (activeHeaderLines.includes("'unsafe-inline'")) {
  throw new Error("dist/_headers không được chứa 'unsafe-inline'");
}

const checkFiles = Array.from(walk(dist));
for (const filePath of checkFiles) {
  const relPosix = toPosix(path.relative(dist, filePath));
  if (FORBIDDEN_DIST.some((f) => relPosix === f || relPosix.startsWith(f + '/'))) {
    throw new Error(`Phát hiện tệp không được phép trong dist/: ${relPosix}`);
  }
  if (relPosix.endsWith('.html')) {
    const html = fs.readFileSync(filePath, 'utf8');
    if (/<style\b/i.test(html)) throw new Error(`HTML chứa thẻ <style> nội tuyến: ${relPosix}`);
    if (/\sstyle\s*=/i.test(html)) throw new Error(`HTML chứa thuộc tính style= nội tuyến: ${relPosix}`);
    const strippedTags = (html.match(/<[a-zA-Z][^>]*>/g) || []).map((t) =>
      t.replace(/"[^"]*"|'[^']*'/g, '""'),
    );
    if (strippedTags.some((t) => /\son[a-z]+\s*=/i.test(t))) {
      throw new Error(`HTML chứa sự kiện on*= nội tuyến: ${relPosix}`);
    }
    const openTags = html.match(/<script\b[^>]*>/gi) || [];
    const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    if (openTags.length !== blocks.length) {
      throw new Error(`HTML chứa thẻ <script> chưa đóng hợp lệ: ${relPosix}`);
    }
    for (const [, attrs, body] of blocks) {
      if (/\bsrc\s*=/i.test(attrs)) continue;
      const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const scriptType = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').toLowerCase();
      if (scriptType === 'application/ld+json') {
        const parsed = JSON.parse(body.trim());
        if (!parsed || typeof parsed !== 'object') {
          throw new Error(`JSON-LD không hợp lệ trong ${relPosix}`);
        }
        continue;
      }
      throw new Error(`HTML chứa thẻ <script> nội tuyến không có src=: ${relPosix}`);
    }
  }
}

const refSources = checkFiles.filter((filePath) => {
  const relPosix = toPosix(path.relative(dist, filePath));
  if (relPosix.endsWith('.html')) return true;
  if (relPosix === 'sw.js') return true;
  if (relPosix.startsWith('_a/app/vendor/')) return false;
  return relPosix.startsWith('_a/') && (relPosix.endsWith('.css') || relPosix.endsWith('.js'));
});

for (const filePath of refSources) {
  const relPosix = toPosix(path.relative(dist, filePath));
  const text = fs.readFileSync(filePath, 'utf8');
  const refs = text.match(/\/_a\/[a-zA-Z0-9_.\-/]+/g) || [];
  for (const ref of refs) {
    const diskPath = path.join(dist, ref.slice(1));
    if (!fs.existsSync(diskPath)) {
      throw new Error(`Tham chiếu /_a/ không tồn tại (${ref}) trong ${relPosix}`);
    }
  }
}

const swBuilt = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8');
if (
  swBuilt.includes('__CACHE_VERSION__') ||
  swBuilt.includes('__CORE_PRECACHE_URLS__') ||
  swBuilt.includes('__OPTIONAL_PRECACHE_URLS__') ||
  !swBuilt.includes(cacheVersion)
) {
  throw new Error('dist/sw.js chưa được nhúng CACHE_VERSION và PRECACHE_URLS hợp lệ');
}

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(
  `Build xong -> dist/  (${kb(beforeBytes)} -> ${kb(afterBytes)}, ${manifestMap.size} mục manifest, sw v=${cacheVersion}, core=${corePrecacheUrls.length}, opt=${optionalPrecacheUrls.length})`,
);
