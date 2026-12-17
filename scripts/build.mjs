// Đóng gói web để triển khai:
// - Hash nội dung theo từng tầng phụ thuộc vào dist/_a/<path>.<8hex>.<ext> để cache immutable 1 năm
// - Giữ nguyên URL công khai gốc cho HTML, /sw.js, /_headers, /manifest.webmanifest, /speculation.json, /robots.txt, favicon & OG/PWA icons
// - Tự động sinh CACHE_VERSION và PRECACHE_URLS cho /sw.js
// - Kiểm tra chặt chẽ sau khi build (CSP không 'unsafe-inline', không style=/script inline, mọi đường dẫn /_a/* tồn tại)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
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
  'app',
  'assets',
];

const HTML_ROUTES = ['index.html', '404.html', 'games/index.html', 'chitieu/index.html', 'taisanvang/index.html'];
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
const FORBIDDEN_DIST = ['.git', '.github', 'worker.js', 'functions', 'dev', 'scripts', 'firestore.rules', 'README.md', 'package.json', 'package-lock.json'];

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
    const resolved = ref.startsWith('/')
      ? cleanRef
      : path.posix.normalize(path.posix.join(cssDir, cleanRef));
    const mapped = manifestMap.get(resolved);
    if (!mapped) return full;
    const suffix = ref.slice(cleanRef.length);
    return `url(${quote}${mapped}${suffix}${quote})`;
  });
}

function rewriteJsRefs(text, jsRelPosix, manifestMap) {
  if (SKIP_MIN_RE.test(jsRelPosix)) return text;
  const jsDir = '/' + path.posix.dirname(jsRelPosix);
  return text.replace(/(['"])(\/(?:assets|app)\/[^'"\\]+|\.\.?\/[^'"\\]+\.(?:js|css|svg|png|webp|woff2))\1/g, (full, quote, ref) => {
    const cleanRef = ref.split('#')[0].split('?')[0];
    const resolved = ref.startsWith('/')
      ? cleanRef
      : path.posix.normalize(path.posix.join(jsDir, cleanRef));
    const mapped = manifestMap.get(resolved);
    if (!mapped) return full;
    const suffix = ref.slice(cleanRef.length);
    return `${quote}${mapped}${suffix}${quote}`;
  });
}

function rewriteHtmlRefs(text, manifestMap) {
  return text.replace(/\b(href|src)\s*=\s*(["'])(\/[^"'?#\s]+)\2/gi, (full, attr, quote, ref) => {
    const mapped = manifestMap.get(ref);
    if (!mapped) return full;
    return `${attr}=${quote}${mapped}${quote}`;
  });
}

function isPrecacheAsset(origWebPath) {
  if (origWebPath.startsWith('/app/vendor/')) return false;
  if (
    origWebPath === '/app/firebase.js'
    || origWebPath === '/app/common.js'
    || origWebPath === '/app/chitieu.js'
    || origWebPath === '/app/taisanvang.js'
    || origWebPath === '/app/app.css'
  ) {
    return false;
  }
  if (origWebPath.endsWith('.css')) return true;
  if (origWebPath.startsWith('/assets/fonts/')) return true;
  if (origWebPath.startsWith('/assets/icons/')) return true;
  if (origWebPath.startsWith('/assets/projects/')) return true;
  if (origWebPath === '/assets/avatar.webp' || origWebPath === '/assets/logo-80.webp' || origWebPath === '/assets/logo-176.webp') return true;
  if (origWebPath === '/app/sw-register.js' || origWebPath === '/app/home.js') return true;
  if (origWebPath.startsWith('/app/games/')) return true;
  return false;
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

const allAssets = Array.from(walk(path.join(root, 'assets'))).map((p) => toPosix(path.relative(root, p))).sort();
const allApp = Array.from(walk(path.join(root, 'app'))).map((p) => toPosix(path.relative(root, p))).sort();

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

// Tầng 2: CSS (rewrite url() -> minify -> hash) + leaf JS không import nội bộ
const cssFiles = ['assets/fonts/fonts.css', 'base.css', 'style.css', 'app/app-shell.css', 'app/app.css', 'app/games.css'];
for (const rel of cssFiles) {
  const raw = fs.readFileSync(path.join(root, rel));
  const rewritten = rewriteCssUrls(raw.toString('utf8'), rel, manifestMap);
  const outBuf = await minifyCss(rewritten);
  const outRel = hashedRel(rel, outBuf);
  writeDist(outRel, outBuf);
  manifestMap.set('/' + rel, '/' + outRel);
  recordStats(raw, outBuf);
}

const leafJsFiles = ['app/games/kit.js', 'app/games/catalog.js', 'app/games/sound.js', 'app/firebase.js', 'app/sw-register.js'];
for (const rel of leafJsFiles) {
  const raw = fs.readFileSync(path.join(root, rel));
  const outBuf = await minifyJs(raw.toString('utf8'), rel);
  const outRel = hashedRel(rel, outBuf);
  writeDist(outRel, outBuf);
  manifestMap.set('/' + rel, '/' + outRel);
  recordStats(raw, outBuf);
}

// Tầng 3: Mid JS (cài đặt module con của games + script từng trang dùng assets/vendor/leaf JS)
const midJsFiles = [
  ...allApp.filter((rel) => rel.startsWith('app/games/') && rel.endsWith('.js') && rel !== 'app/games/hub.js' && !leafJsFiles.includes(rel)),
  'app/common.js',
  'app/home.js',
  'app/chitieu.js',
  'app/taisanvang.js',
];

for (const rel of midJsFiles) {
  const raw = fs.readFileSync(path.join(root, rel));
  const rewritten = rewriteJsRefs(raw.toString('utf8'), rel, manifestMap);
  const outBuf = await minifyJs(rewritten, rel);
  const outRel = hashedRel(rel, outBuf);
  writeDist(outRel, outBuf);
  manifestMap.set('/' + rel, '/' + outRel);
  recordStats(raw, outBuf);
}

// Tầng 4: Top JS (hub.js dynamic import các trò chơi + catalog + sound)
const topJsFiles = ['app/games/hub.js'];
for (const rel of topJsFiles) {
  const raw = fs.readFileSync(path.join(root, rel));
  const rewritten = rewriteJsRefs(raw.toString('utf8'), rel, manifestMap);
  const outBuf = await minifyJs(rewritten, rel);
  const outRel = hashedRel(rel, outBuf);
  writeDist(outRel, outBuf);
  manifestMap.set('/' + rel, '/' + outRel);
  recordStats(raw, outBuf);
}

// Kiểm tra không bỏ sót file app/ hay assets/ nào chưa xử lý
const handledRel = new Set([...tier1Files, ...cssFiles, ...leafJsFiles, ...midJsFiles, ...topJsFiles]);
for (const rel of [...allAssets, ...allApp]) {
  if (!handledRel.has(rel) && !isUnhashedStatic(rel)) {
    throw new Error(`Chưa phân tầng hash cho file: ${rel}`);
  }
}

// Tầng 5: HTML (rewrite local href/src đã hash, minify, giữ nguyên route gốc)
const builtHtml = [];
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
  builtHtml.push(outBuf);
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
for (const buf of builtHtml) versionHasher.update(buf);
const cacheVersion = versionHasher.digest('hex').slice(0, 10);

const precacheSet = new Set(['/', '/games/', '/404.html', '/manifest.webmanifest', '/favicon.ico']);
for (const [origPath, hashedPath] of manifestMap.entries()) {
  if (isPrecacheAsset(origPath)) precacheSet.add(hashedPath);
}
const precacheUrls = Array.from(precacheSet).sort();

const swRaw = fs.readFileSync(path.join(root, 'sw.js'));
const swInjected = swRaw
  .toString('utf8')
  .replace("'__CACHE_VERSION__'", JSON.stringify(cacheVersion))
  .replace("/*__PRECACHE_URLS__*/['/', '/games/', '/404.html']", JSON.stringify(precacheUrls));
const swOut = await minifyJs(swInjected, 'sw.js');
writeDist('sw.js', swOut);
recordStats(swRaw, swOut);

// Tầng 7: Kiểm tra bất biến sau khi build
const distHeaders = fs.readFileSync(path.join(dist, '_headers'), 'utf8');
const activeHeaderLines = distHeaders.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#')).join('\n');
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
    const strippedTags = (html.match(/<[a-zA-Z][^>]*>/g) || []).map((t) => t.replace(/"[^"]*"|'[^']*'/g, '""'));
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
if (swBuilt.includes('__CACHE_VERSION__') || swBuilt.includes('__PRECACHE_URLS__') || !swBuilt.includes(cacheVersion)) {
  throw new Error('dist/sw.js chưa được nhúng CACHE_VERSION và PRECACHE_URLS hợp lệ');
}

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(`Build xong -> dist/  (${kb(beforeBytes)} -> ${kb(afterBytes)}, ${manifestMap.size} tài nguyên /_a/*, sw v=${cacheVersion})`);
