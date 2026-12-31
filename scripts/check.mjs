// Kiểm tra tự động toàn bộ bản build (dist/):
// - Bất biến tĩnh: không 'unsafe-inline', không style=/script inline, mọi tham chiếu /_a/* tồn tại, không lộ file server
// - Kiểm tra HTTP thực tế (DIST=1): security headers, cache immutable 1 năm, ! CORP trên og-cover.png, Speculation-Rules, 404.html, rate limit 429 & 405 trên /api/sjc/*
// - Chế độ --browser: tràn ngang 1280/390/320, lỗi console/CSP, axe-core WCAG 2.1 AA, modal Case Study, 4/8 game modal trên mobile (0 cuộn dọc, nút >=44px, phím tắt, âm thanh), PWA offline SW
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const runBrowser = process.argv.includes('--browser');

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function checkStaticDist() {
  assert.ok(fs.existsSync(dist), 'Chưa có thư mục dist/ — hãy chạy npm run build trước');

  const required = [
    'index.html',
    '404.html',
    '_headers',
    'manifest.webmanifest',
    'speculation.json',
    'sitemap.xml',
    'robots.txt',
    'sw.js',
    'favicon.ico',
    'apple-touch-icon.png',
    'games/index.html',
    'chitieu/index.html',
    'taisanvang/index.html',
    'assets/og-cover.png',
    'assets/pwa/icon-192.png',
    'assets/pwa/icon-512.png',
    'assets/pwa/icon-maskable-512.png',
  ];
  for (const rel of required) {
    assert.ok(fs.existsSync(path.join(dist, rel)), `Thiếu tệp bắt buộc trong dist/: ${rel}`);
  }
  const ogSize = fs.statSync(path.join(dist, 'assets/og-cover.png')).size;
  assert.ok(ogSize <= 160 * 1024, `assets/og-cover.png quá lớn (${ogSize} bytes > 160 KB)`);

  const forbidden = [
    '.git',
    '.github',
    'worker.js',
    'functions',
    'dev',
    'scripts',
    'firestore.rules',
    'README.md',
    'package.json',
    'package-lock.json',
  ];
  const allDist = Array.from(walk(dist));
  for (const file of allDist) {
    const rel = toPosix(path.relative(dist, file));
    for (const f of forbidden) {
      assert.ok(
        rel !== f && !rel.startsWith(f + '/'),
        `Phát hiện tệp không được phép công khai trong dist/: ${rel}`,
      );
    }
    if (rel.endsWith('.html')) {
      const html = fs.readFileSync(file, 'utf8');
      assert.ok(!/<style\b/i.test(html), `HTML chứa <style> inline: ${rel}`);
      assert.ok(!/\sstyle\s*=/i.test(html), `HTML chứa style= inline: ${rel}`);
      const strippedTags = (html.match(/<[a-zA-Z][^>]*>/g) || []).map((t) =>
        t.replace(/"[^"]*"|'[^']*'/g, '""'),
      );
      assert.ok(
        !strippedTags.some((t) => /\son[a-z]+\s*=/i.test(t)),
        `HTML chứa sự kiện on*= inline: ${rel}`,
      );
      const openTags = html.match(/<script\b[^>]*>/gi) || [];
      const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      assert.equal(openTags.length, blocks.length, `HTML chứa <script> chưa đóng: ${rel}`);
      for (const [, attrs, body] of blocks) {
        if (/\bsrc\s*=/i.test(attrs)) continue;
        const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const scriptType = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').toLowerCase();
        assert.equal(scriptType, 'application/ld+json', `HTML chứa <script> inline không có src=: ${rel}`);
        const parsed = JSON.parse(body.trim());
        assert.ok(parsed && typeof parsed === 'object', `JSON-LD không hợp lệ: ${rel}`);
      }
    }
  }

  const headersTxt = fs.readFileSync(path.join(dist, '_headers'), 'utf8');
  const activeLines = headersTxt
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#'))
    .join('\n');
  assert.ok(!activeLines.includes("'unsafe-inline'"), "dist/_headers không được chứa 'unsafe-inline'");

  const swText = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8');
  assert.ok(
    !swText.includes('__CACHE_VERSION__') &&
      !swText.includes('__CORE_PRECACHE_URLS__') &&
      !swText.includes('__OPTIONAL_PRECACHE_URLS__'),
    'dist/sw.js chưa thay placeholder precache',
  );

  for (const file of allDist) {
    const rel = toPosix(path.relative(dist, file));
    if (
      !rel.endsWith('.html') &&
      rel !== 'sw.js' &&
      !(
        rel.startsWith('_a/') &&
        !rel.startsWith('_a/app/vendor/') &&
        (rel.endsWith('.css') || rel.endsWith('.js'))
      )
    ) {
      continue;
    }
    const content = fs.readFileSync(file, 'utf8');
    const refs = content.match(/\/_a\/[a-zA-Z0-9_.\-/]+/g) || [];
    for (const ref of refs) {
      assert.ok(
        fs.existsSync(path.join(dist, ref.slice(1))),
        `Tham chiếu /_a/ không tồn tại (${ref}) trong ${rel}`,
      );
    }
  }
  console.log('✓ Kiểm tra tĩnh dist/ đạt (0 lỗi)');
}

function startDistServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['dev/server.mjs', '--mock'], {
      cwd: root,
      env: { ...process.env, DIST: '1', PORT: '0', RATE_LIMIT_MAX: '5' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let logs = '';
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error(`Timeout khởi động dev/server.mjs:\n${logs}`));
    }, 10000);

    proc.stdout.on('data', (chunk) => {
      logs += chunk.toString('utf8');
      const m = logs.match(/http:\/\/localhost:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, baseUrl: `http://localhost:${m[1]}` });
      }
    });
    proc.stderr.on('data', (chunk) => {
      logs += chunk.toString('utf8');
    });
    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timer);
        reject(new Error(`dev/server.mjs thoát với mã ${code}:\n${logs}`));
      }
    });
  });
}

async function checkHttp(baseUrl) {
  for (const pagePath of ['/', '/games/', '/lab/', '/chitieu/', '/taisanvang/']) {
    const res = await fetch(baseUrl + pagePath);
    assert.equal(res.status, 200, `${pagePath} phải trả về 200`);
    const ct = res.headers.get('content-type') || '';
    assert.ok(ct.includes('text/html'), `${pagePath} thiếu text/html Content-Type`);

    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("style-src 'self'"), `${pagePath} thiếu style-src 'self'`);
    assert.ok(
      csp.includes('https://*.googleusercontent.com'),
      `${pagePath} CSP thiếu wildcard googleusercontent.com cho avatar Google`,
    );
    assert.ok(!csp.includes("'unsafe-inline'"), `${pagePath} CSP không được chứa 'unsafe-inline'`);
    assert.ok(
      (res.headers.get('strict-transport-security') || '').includes('preload'),
      `${pagePath} thiếu HSTS preload`,
    );
    assert.equal(
      res.headers.get('cross-origin-opener-policy'),
      'same-origin-allow-popups',
      `${pagePath} sai COOP`,
    );
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin', `${pagePath} sai CORP`);
    assert.equal(res.headers.get('x-frame-options'), 'DENY', `${pagePath} sai X-Frame-Options`);
    assert.equal(
      res.headers.get('x-content-type-options'),
      'nosniff',
      `${pagePath} sai X-Content-Type-Options`,
    );
    assert.equal(
      res.headers.get('speculation-rules'),
      '"/speculation.json"',
      `${pagePath} thiếu Speculation-Rules`,
    );
    const cc = res.headers.get('cache-control') || '';
    assert.ok(
      cc.includes('max-age=0') && cc.includes('must-revalidate'),
      `${pagePath} sai Cache-Control (${cc})`,
    );
  }

  // Tài nguyên /_a/* phải cache immutable 1 năm
  const homeHtml = await (await fetch(baseUrl + '/')).text();
  const assetMatch = homeHtml.match(/\/_a\/[a-zA-Z0-9_.\-/]+/);
  assert.ok(assetMatch, 'Trang chủ không tham chiếu tài nguyên /_a/*');
  const assetRes = await fetch(baseUrl + assetMatch[0]);
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');

  // /assets/og-cover.png phải tách same-origin khỏi CORP bằng dấu !
  const ogRes = await fetch(baseUrl + '/assets/og-cover.png');
  assert.equal(ogRes.status, 200);
  assert.equal(
    ogRes.headers.get('cross-origin-resource-policy'),
    'cross-origin',
    'og-cover.png CORP phải là cross-origin duy nhất',
  );

  const swRes = await fetch(baseUrl + '/sw.js');
  assert.equal(swRes.status, 200);
  assert.ok((swRes.headers.get('cache-control') || '').includes('no-cache'), '/sw.js phải no-cache');

  const mfRes = await fetch(baseUrl + '/manifest.webmanifest');
  assert.equal(mfRes.status, 200);
  assert.ok((mfRes.headers.get('content-type') || '').includes('application/manifest+json'));
  const mf = await mfRes.json();
  assert.ok(Array.isArray(mf.icons) && mf.icons.length >= 3, 'manifest.webmanifest thiếu icons');

  const specRes = await fetch(baseUrl + '/speculation.json');
  assert.equal(specRes.status, 200);
  assert.ok((specRes.headers.get('content-type') || '').includes('application/speculationrules+json'));
  const spec = await specRes.json();
  assert.ok(Array.isArray(spec.prefetch), 'speculation.json thiếu prefetch');

  const robotsRes = await fetch(baseUrl + '/robots.txt');
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(
    robotsTxt.includes('Sitemap: https://phanduc.eu.org/sitemap.xml'),
    'robots.txt thiếu dòng Sitemap:',
  );

  const smRes = await fetch(baseUrl + '/sitemap.xml');
  assert.equal(smRes.status, 200);
  assert.ok((smRes.headers.get('content-type') || '').includes('xml'), '/sitemap.xml thiếu content-type XML');
  const smXml = await smRes.text();
  assert.ok(
    smXml.includes('https://phanduc.eu.org/') && smXml.includes('https://phanduc.eu.org/games/'),
    '/sitemap.xml thiếu URL công khai',
  );

  assert.equal((await fetch(baseUrl + '/_headers')).status, 404, '/_headers phải bị ẩn (404)');

  const nfRes = await fetch(baseUrl + '/khong-ton-tai-check');
  assert.equal(nfRes.status, 404);
  const nfHtml = await nfRes.text();
  assert.ok(
    nfHtml.includes('404') && nfHtml.includes('Trang chủ'),
    '404.html chưa được phục vụ cho đường dẫn không tồn tại',
  );

  // Kiểm tra rate limit trên /api/sjc/* (RATE_LIMIT_MAX=5); tránh ranh giới giây thứ 60 làm reset cửa sổ giữa burst
  const secInWindow = Math.floor(Date.now() / 1000) % 60;
  if (secInWindow >= 55) {
    await new Promise((r) => setTimeout(r, (61 - secInWindow) * 1000));
  }
  const rlHeaders = { 'x-forwarded-for': '198.51.100.10' };
  for (let i = 1; i <= 5; i++) {
    const r = await fetch(baseUrl + '/api/sjc/current?ids=49', { headers: rlHeaders });
    assert.equal(r.status, 200, `Yêu cầu SJC thứ ${i} phải đạt 200`);
    assert.equal(r.headers.get('x-ratelimit-limit'), '5');
    assert.equal(r.headers.get('x-ratelimit-remaining'), String(5 - i));
  }
  const limited = await fetch(baseUrl + '/api/sjc/current?ids=49', { headers: rlHeaders });
  assert.equal(limited.status, 429, 'Yêu cầu thứ 6 vượt ngưỡng phải trả 429');
  assert.ok(Number(limited.headers.get('retry-after')) >= 1, '429 thiếu Retry-After');
  assert.equal(limited.headers.get('x-ratelimit-remaining'), '0');
  const limitedBody = await limited.json();
  assert.ok(limitedBody && typeof limitedBody.error === 'string' && limitedBody.error.length > 0);

  const headRes = await fetch(baseUrl + '/api/sjc/current?ids=49', {
    method: 'HEAD',
    headers: { 'x-forwarded-for': '10.0.0.3' },
  });
  assert.equal(headRes.status, 200, 'HEAD /api/sjc/current phải trả 200');
  assert.equal(await headRes.text(), '', 'HEAD /api/sjc/current phải trả body rỗng');

  const badId = await fetch(baseUrl + '/api/sjc/current?ids=999', {
    headers: { 'x-forwarded-for': '10.0.0.2' },
  });
  assert.equal(badId.status, 400, 'ID vàng không hợp lệ phải trả 400');

  const mixedBadId = await fetch(baseUrl + '/api/sjc/current?ids=49,999', {
    headers: { 'x-forwarded-for': '10.0.0.2' },
  });
  assert.equal(mixedBadId.status, 400, 'ids trộn giá trị không hợp lệ phải trả 400');

  const badHistId = await fetch(baseUrl + '/api/sjc/history?id=abc', {
    headers: { 'x-forwarded-for': '10.0.0.2' },
  });
  assert.equal(badHistId.status, 400, 'history id không hợp lệ phải trả 400');

  const postRes = await fetch(baseUrl + '/api/sjc/current?ids=49', { method: 'POST' });
  assert.equal(postRes.status, 405, 'POST tới /api/sjc/current phải trả 405');

  console.log('✓ Kiểm tra HTTP, header bảo mật, cache, 404 và rate limit 429 đạt');
}

function loadBrowserModules() {
  const paths = [path.join(root, 'node_modules')];
  if (process.env.NODE_PATH) {
    for (const p of process.env.NODE_PATH.split(path.delimiter)) {
      if (p) paths.push(p);
    }
  }
  const req = createRequire(import.meta.url);
  const resolvePkg = (name) => {
    const resolved = req.resolve(name, { paths });
    return { mod: req(resolved), file: resolved };
  };
  const { mod: playwright } = resolvePkg('playwright-core');
  const { file: axeMain } = resolvePkg('axe-core');
  const axeSource = fs.readFileSync(path.join(path.dirname(axeMain), 'axe.min.js'), 'utf8');
  return { chromium: playwright.chromium, axeSource };
}

function resolveChromePath(chromium) {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  try {
    const pwExec = chromium.executablePath();
    if (pwExec && fs.existsSync(pwExec)) return undefined;
  } catch {
    /* fallback sang trình duyệt hệ thống nếu có */
  }
  if (fs.existsSync('/usr/bin/google-chrome')) return '/usr/bin/google-chrome';
  return undefined;
}

function rectsOverlap(a, b) {
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
}

async function checkBrowser(baseUrl) {
  const { chromium, axeSource } = loadBrowserModules();
  const executablePath = resolveChromePath(chromium);
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    // 1. Ngữ cảnh CSP thật (bypassCSP: false): tràn ngang, lỗi console/CSP, tương tác & Service Worker offline
    const strictCtx = await browser.newContext({ bypassCSP: false });
    const viewports = [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ];
    const routes = [
      { path: '/', checkExternalSafe: false },
      { path: '/games/', checkExternalSafe: false },
      { path: '/chitieu/', checkExternalSafe: true },
      { path: '/taisanvang/', checkExternalSafe: true },
      { path: '/khong-ton-tai-404', checkExternalSafe: false, expect404: true },
    ];

    for (const vp of viewports) {
      const page = await strictCtx.newPage();
      await page.setViewportSize(vp);
      await page.addInitScript(() => {
        window.__cspErrors = [];
        document.addEventListener('securitypolicyviolation', (e) => {
          window.__cspErrors.push(`${e.violatedDirective}: ${e.blockedURI}`);
        });
      });
      for (const route of routes) {
        const cspViolations = [];
        const pageErrors = [];
        const consoleErrors = [];
        const badAssets = [];
        const onConsole = (msg) => {
          if (msg.type() !== 'error') return;
          const text = msg.text();
          if (route.expect404 && /status of 404/i.test(text)) return;
          // Trang quản trị dùng Firebase SDK ngoài; nếu môi trường CI/sandbox chặn mạng ngoài thì bỏ qua lỗi tải từ gstatic
          if (
            route.checkExternalSafe &&
            /gstatic\.com|googleapis\.com|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(text)
          )
            return;
          consoleErrors.push(text);
        };
        const onResponse = (res) => {
          const u = new URL(res.url());
          if (u.origin !== new URL(baseUrl).origin) return;
          if (route.expect404 && u.pathname === route.path) return;
          if (res.status() >= 400) badAssets.push(`${res.status()} ${u.pathname}`);
        };
        const onPageErr = (err) => pageErrors.push(String(err));
        page.on('console', onConsole);
        page.on('response', onResponse);
        page.on('pageerror', onPageErr);

        await page.goto(baseUrl + route.path, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(route.path === '/' ? 450 : 200);

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          csp: window.__cspErrors || [],
        }));
        assert.equal(
          overflow.clientWidth,
          vp.width,
          `Viewport chưa áp dụng tại ${route.path}: ${overflow.clientWidth} !== ${vp.width}`,
        );
        assert.ok(
          overflow.scrollWidth <= overflow.clientWidth + 1,
          `Tràn ngang tại ${route.path} (${vp.width}×${vp.height}): ${overflow.scrollWidth} > ${overflow.clientWidth}`,
        );
        cspViolations.push(...overflow.csp);
        assert.equal(
          badAssets.length,
          0,
          `Tài nguyên lỗi tại ${route.path} (${vp.width}): ${badAssets.join('; ')}`,
        );
        assert.equal(
          cspViolations.length,
          0,
          `Vi phạm CSP tại ${route.path} (${vp.width}): ${cspViolations.join('; ')}`,
        );
        assert.equal(
          pageErrors.length,
          0,
          `Lỗi JS chưa bắt tại ${route.path} (${vp.width}): ${pageErrors.join('; ')}`,
        );
        assert.equal(
          consoleErrors.length,
          0,
          `Lỗi console tại ${route.path} (${vp.width}): ${consoleErrors.join('; ')}`,
        );

        if (vp.width === 1280 && (route.path === '/' || route.path === '/games/')) {
          const ldItems = await page.evaluate(() =>
            Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(
              (el) => el.textContent || '',
            ),
          );
          assert.ok(ldItems.length >= 1, `Thiếu JSON-LD trên ${route.path}`);
          for (const raw of ldItems) {
            const parsed = JSON.parse(raw);
            assert.equal(
              parsed['@context'],
              'https://schema.org',
              `JSON-LD @context không hợp lệ trên ${route.path}`,
            );
          }
        }

        if (route.path === '/' && (vp.width === 1280 || vp.width === 390)) {
          await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
          await page.waitForTimeout(150);
          const headerCheck = await page.evaluate(() => {
            const h = document.querySelector('.glass-header');
            const r = h ? h.getBoundingClientRect() : { top: -999, bottom: -999 };
            return {
              hasHide: Boolean(h && h.classList.contains('hide')),
              top: r.top,
              bottom: r.bottom,
            };
          });
          assert.ok(!headerCheck.hasHide, `Header không được gắn .hide khi cuộn (${vp.width})`);
          assert.ok(
            headerCheck.top >= -1 && headerCheck.bottom >= 40,
            `Header bị ẩn khỏi màn hình khi cuộn (${vp.width}): top=${headerCheck.top}, bottom=${headerCheck.bottom}`,
          );
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        }

        if (route.path === '/' && vp.width === 1280) {
          const imgsOk = await page.evaluate(() => {
            const imgs = /** @type {HTMLImageElement[]} */ (
              Array.from(document.querySelectorAll('.project-thumb img'))
            );
            return (
              imgs.length === 6 &&
              imgs.every((img) => {
                img.loading = 'eager';
                return img.complete ? img.naturalWidth > 0 : true;
              })
            );
          });
          assert.ok(imgsOk, 'Trang chủ phải có đủ 6 ảnh thu nhỏ dự án hợp lệ');
          await page.evaluate(() =>
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }),
          );
          await page.waitForTimeout(650);
          const layoutCheck = await page.evaluate(() => {
            const loaded = /** @type {HTMLImageElement[]} */ (
              Array.from(document.querySelectorAll('.project-thumb img'))
            ).filter((i) => i.naturalWidth > 0).length;
            const skillRects = Array.from(document.querySelectorAll('.skills-list .skill-row')).map((el) =>
              el.getBoundingClientRect(),
            );
            const skillOffsets = Array.from(document.querySelectorAll('.skill-row')).map((el) => {
              const tf = getComputedStyle(el).transform;
              if (!tf || tf === 'none') return 0;
              const m = new DOMMatrixReadOnly(tf);
              return Math.abs(m.m41);
            });
            const tour = document.getElementById('projects');
            return {
              loaded,
              isStaged: Boolean(tour && tour.classList.contains('staged')),
              skillTops: skillRects.map((r) => r.top),
              skillWidths: skillRects.map((r) => r.width),
              maxSkillOffset: Math.max(0, ...skillOffsets),
            };
          });
          assert.equal(layoutCheck.loaded, 6, 'Cả 6 ảnh dự án phải tải thành công');
          assert.equal(layoutCheck.isStaged, true, 'Sân khấu 16:9 phải bật .staged ở 1280×720');
          assert.ok(
            Math.max(...layoutCheck.skillTops) - Math.min(...layoutCheck.skillTops) <= 2,
            `3 ô kỹ năng không thẳng hàng ngang: ${layoutCheck.skillTops.join(', ')}`,
          );
          assert.ok(
            Math.max(...layoutCheck.skillWidths) - Math.min(...layoutCheck.skillWidths) <= 2,
            `3 ô kỹ năng không đều độ rộng: ${layoutCheck.skillWidths.join(', ')}`,
          );
          assert.ok(
            layoutCheck.maxSkillOffset <= 1,
            `Ô kỹ năng bị dịch ngang bất thường: ${layoutCheck.maxSkillOffset}px`,
          );

          // Cuộn tới trạng thái nghỉ của slide 0 (local ≈ 0.56) để kiểm tra tỷ lệ 16:9, bộ lọc và Case Study
          await page.evaluate(() => {
            const tour = document.getElementById('projects');
            const stage = tour?.querySelector('.projects-stage');
            const count = tour?.querySelectorAll('.project-slide:not([hidden])').length || 6;
            if (!tour || !stage) return;
            const docTop = tour.getBoundingClientRect().top + window.scrollY;
            const stageH = stage.clientHeight || window.innerHeight;
            const span = Math.max(1, count - 1 + 0.8 - 0.05);
            const perSlide = Math.max(1, tour.offsetHeight - stageH) / span;
            window.scrollTo({ top: Math.round(docTop + 0.56 * perSlide), behavior: 'instant' });
          });
          await page.waitForFunction(() => {
            const active = document.querySelector('.project-slide.is-active .slide-visual');
            if (!active) return false;
            return Number(getComputedStyle(active).opacity) > 0.9;
          });
          const stageCheck = await page.evaluate(() => {
            const activeVis = document.querySelector('.project-slide.is-active .slide-visual');
            const r = activeVis ? activeVis.getBoundingClientRect() : { width: 0, height: 0 };
            return { ratio: r.height > 0 ? r.width / r.height : 0 };
          });
          assert.ok(
            Math.abs(stageCheck.ratio - 16 / 9) < 0.08,
            `Khung visual slide phải có tỷ lệ gần 16:9 (nhận được ${stageCheck.ratio.toFixed(2)})`,
          );

          await page.click('.filter-btn[data-filter="hardware"]');
          await page.waitForFunction(
            () => (document.getElementById('stage-counter')?.textContent || '').trim() === '01 / 03',
          );
          await page.click('.filter-btn[data-filter="all"]');
          await page.waitForFunction(
            () => (document.getElementById('stage-counter')?.textContent || '').trim() === '01 / 06',
          );

          await page.click('.project-slide.is-active .btn-detail');
          await page.waitForSelector('#case-backdrop:not([hidden])');
          await page.waitForFunction(() => {
            const img = /** @type {HTMLImageElement | null} */ (document.getElementById('case-img'));
            return Boolean(img && img.complete && img.naturalWidth > 0);
          });
          const modalCheck = await page.evaluate(() => {
            const img = /** @type {HTMLImageElement | null} */ (document.getElementById('case-img'));
            const rect = img ? img.getBoundingClientRect() : { width: 0, height: 0 };
            return {
              hasFocus: document.getElementById('case-modal').contains(document.activeElement),
              imgSrc: img ? img.getAttribute('src') : '',
              imgOk: Boolean(img && img.complete && img.naturalWidth > 0),
              imgH: rect.height,
            };
          });
          assert.ok(modalCheck.hasFocus, 'Case Study modal phải nhận focus');
          assert.ok(modalCheck.imgOk, `Ảnh Case Study chưa tải được (${modalCheck.imgSrc})`);
          assert.ok(
            modalCheck.imgH > 150,
            `Ảnh Case Study bị co chiều cao bất thường (${modalCheck.imgH}px)`,
          );
          await page.keyboard.press('Escape');
          await page.waitForSelector('#case-backdrop', { state: 'hidden' });
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        }

        page.off('console', onConsole);
        page.off('response', onResponse);
        page.off('pageerror', onPageErr);
      }
      await page.close();
    }

    // Kiểm tra chi tiết /games/ trên điện thoại 390×844 (đủ 8/8 game) và 320×568
    for (const gVp of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      const gPage = await strictCtx.newPage();
      await gPage.setViewportSize(gVp);
      await gPage.goto(baseUrl + '/games/', { waitUntil: 'networkidle' });
      const gameIds =
        gVp.width === 390
          ? ['2048', 'flappy', 'snake', 'dino', 'blocks', 'bricks', 'miner', 'pairs']
          : ['dino'];
      for (const id of gameIds) {
        await gPage.click(`#card-${id}`);
        await gPage.waitForSelector(`#game-modal-backdrop:not([hidden])`);
        await gPage.waitForSelector(`#game-panel[data-game="${id}"]`);
        await gPage.waitForTimeout(320);
        const metrics = await gPage.evaluate(() => {
          const panel = document.getElementById('game-panel');
          const utils = Array.from(document.querySelectorAll('.game-util-btn')).map((b) => {
            const r = b.getBoundingClientRect();
            return {
              id: b.id,
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            };
          });
          return {
            scrollH: panel.scrollHeight,
            clientH: panel.clientHeight,
            scrollW: panel.scrollWidth,
            clientW: panel.clientWidth,
            utils,
          };
        });
        assert.ok(
          metrics.scrollH <= metrics.clientH + 2,
          `Modal #${id} trên ${gVp.width}×${gVp.height} bị tràn dọc: ${metrics.scrollH} > ${metrics.clientH}`,
        );
        assert.ok(
          metrics.scrollW <= metrics.clientW + 1,
          `Modal #${id} trên ${gVp.width}×${gVp.height} bị tràn ngang: ${metrics.scrollW} > ${metrics.clientW}`,
        );
        assert.equal(metrics.utils.length, 4, 'Thiếu nút tiện ích trong game modal');
        for (let i = 0; i < metrics.utils.length; i++) {
          const u = metrics.utils[i];
          assert.ok(
            u.width >= 44 && u.height >= 44,
            `Nút #${u.id} trên điện thoại nhỏ hơn 44px (${u.width}×${u.height})`,
          );
          for (let j = i + 1; j < metrics.utils.length; j++) {
            assert.ok(!rectsOverlap(u, metrics.utils[j]), `Nút #${u.id} chồng lên #${metrics.utils[j].id}`);
          }
        }

        if (id === '2048') {
          const beforeSound = await gPage.getAttribute('#btn-sound', 'aria-pressed');
          await gPage.click('#btn-sound');
          assert.notEqual(
            await gPage.getAttribute('#btn-sound', 'aria-pressed'),
            beforeSound,
            'Nút âm thanh không đổi trạng thái',
          );
          await gPage.click('#btn-sound');

          await gPage.keyboard.press('?');
          await gPage.waitForSelector('#game-shortcuts-overlay:not([hidden])');
          const rowsCount = await gPage.locator('#game-shortcuts-list .game-shortcut-row').count();
          assert.ok(rowsCount >= 5, 'Bảng phím tắt phải liệt kê đầy đủ phím game + toàn cục');
          await gPage.keyboard.press('Escape');
          await gPage.waitForSelector('#game-shortcuts-overlay', { state: 'hidden' });
          assert.equal(
            await gPage.getAttribute('#game-modal-backdrop', 'hidden'),
            null,
            'Escape đầu tiên chỉ được đóng bảng phím tắt',
          );
        }

        if (id === 'dino') {
          await gPage.keyboard.press('Space');
          await gPage.waitForTimeout(140);
          await gPage.click('#btn-pause');
          await gPage.waitForSelector('#game-overlay:not([hidden])');
          await gPage.waitForTimeout(260);
          const pauseBounds = await gPage.evaluate(() => {
            const panel = document.getElementById('game-panel');
            const overlay = document.getElementById('game-overlay');
            const card = overlay.querySelector('.game-overlay-card');
            const pr = panel.getBoundingClientRect();
            const cr = card.getBoundingClientRect();
            return {
              panelScrollH: panel.scrollHeight,
              panelClientH: panel.clientHeight,
              overlayScrollH: overlay.scrollHeight,
              overlayClientH: overlay.clientHeight,
              pTop: pr.top,
              pBottom: pr.bottom,
              cTop: cr.top,
              cBottom: cr.bottom,
            };
          });
          assert.ok(
            pauseBounds.cTop >= pauseBounds.pTop - 1 && pauseBounds.cBottom <= pauseBounds.pBottom + 1,
            `Overlay tạm dừng dino (${gVp.width}) bị cắt/lệch khỏi khung modal`,
          );
          assert.ok(
            pauseBounds.panelScrollH <= pauseBounds.panelClientH + 2,
            `Modal dino khi hiện overlay (${gVp.width}) bị tràn dọc`,
          );
          assert.ok(
            pauseBounds.overlayScrollH <= pauseBounds.overlayClientH + 2,
            `Overlay tạm dừng dino (${gVp.width}) bị cuộn`,
          );

          await gPage.keyboard.press('?');
          await gPage.waitForSelector('#game-shortcuts-overlay:not([hidden])');
          await gPage.waitForTimeout(260);
          const scBounds = await gPage.evaluate(() => {
            const panel = document.getElementById('game-panel');
            const ov = document.getElementById('game-shortcuts-overlay');
            const card = ov.querySelector('.game-shortcuts-card');
            const pr = panel.getBoundingClientRect();
            const cr = card.getBoundingClientRect();
            return {
              panelScrollH: panel.scrollHeight,
              panelClientH: panel.clientHeight,
              pTop: pr.top,
              pBottom: pr.bottom,
              cTop: cr.top,
              cBottom: cr.bottom,
            };
          });
          assert.ok(
            scBounds.cTop >= scBounds.pTop - 1 && scBounds.cBottom <= scBounds.pBottom + 1,
            `Bảng phím tắt dino (${gVp.width}) bị cắt khỏi modal`,
          );
          assert.ok(
            scBounds.panelScrollH <= scBounds.panelClientH + 2,
            `Modal dino khi mở phím tắt (${gVp.width}) bị tràn dọc`,
          );
          await gPage.keyboard.press('Escape');
          await gPage.waitForSelector('#game-shortcuts-overlay', { state: 'hidden' });
        }

        await gPage.keyboard.press('Escape');
        await gPage.waitForSelector('#game-modal-backdrop', { state: 'hidden' });
      }
      await gPage.close();
    }

    // Kiểm tra PWA Service Worker hoạt động ngoại tuyến
    const swPage = await strictCtx.newPage();
    await swPage.setViewportSize({ width: 390, height: 844 });
    const swErrors = [];
    swPage.on('pageerror', (e) => swErrors.push(String(e)));
    await swPage.goto(baseUrl + '/', { waitUntil: 'networkidle' });
    await swPage.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await swPage.waitForFunction(
      async () => {
        const keys = await caches.keys();
        const k = keys.find((x) => x.startsWith('pd-static-'));
        if (!k) return false;
        const c = await caches.open(k);
        const list = await c.keys();
        return list.length >= 10;
      },
      { timeout: 10000 },
    );

    await strictCtx.setOffline(true);
    await swPage.reload({ waitUntil: 'domcontentloaded' });
    await swPage.waitForTimeout(250);
    const homeOffline = await swPage.evaluate(() => ({
      bg: getComputedStyle(document.documentElement).backgroundColor,
      title: document.title,
      visibleMain: Boolean(document.querySelector('main') && document.querySelector('main').offsetHeight > 0),
    }));
    assert.ok(homeOffline.visibleMain, 'Trang chủ không hiển thị khi ngoại tuyến');
    assert.equal(
      homeOffline.bg,
      'rgb(5, 5, 7)',
      `Trang chủ ngoại tuyến thiếu CSS nền đen (${homeOffline.bg})`,
    );

    await swPage.goto(baseUrl + '/games/', { waitUntil: 'domcontentloaded' });
    await swPage.waitForTimeout(250);
    const gamesOfflineCards = await swPage.locator('#games-grid .game-card').count();
    assert.equal(gamesOfflineCards, 8, 'Trang /games/ phải hoạt động ngoại tuyến với đủ 8 trò chơi');
    await swPage.click('#card-2048');
    await swPage.waitForSelector('#game-modal-backdrop:not([hidden]) .m2048-board');
    assert.equal(swErrors.length, 0, `Có lỗi JS khi chạy ngoại tuyến: ${swErrors.join('; ')}`);
    await strictCtx.setOffline(false);
    await swPage.close();
    await strictCtx.close();

    // Kiểm tra avatar, tương tác CRUD (/chitieu/ & /taisanvang/), moveDoc, moneyInput & hộp thoại <dialog> dưới CSP thật
    const avatarBytes = fs.readFileSync(path.join(root, 'assets/avatar.webp'));
    const MOCK_FIREBASE_JS = `(() => {
  const store = { chitieu: {}, tietkiem: {}, vang: {} };
  const watchers = [];
  const notify = (col) => {
    const rows = Object.entries(store[col] || {}).map(([id, data]) => ({ ...data, id }));
    for (const w of watchers) if (w.col === col) w.cb(rows);
  };
  window.__PDTestLog = { moveCalls: [] };
  window.PDCloud = {
    onUser: (cb) => {
      const t = setTimeout(() => cb({
        email: 'phanduc.2915@gmail.com',
        displayName: 'Phan Văn Đức',
        photoURL: 'https://lh3.googleusercontent.com/a/ci-avatar-test',
      }), 20);
      return () => clearTimeout(t);
    },
    signIn: async () => {},
    signOut: async () => {},
    watch: (col, cb) => {
      const entry = { col, cb };
      watchers.push(entry);
      queueMicrotask(() => notify(col));
      return () => {
        const idx = watchers.indexOf(entry);
        if (idx >= 0) watchers.splice(idx, 1);
      };
    },
    put: async (col, id, data) => {
      store[col] = store[col] || {};
      store[col][id] = { ...data };
      notify(col);
    },
    remove: async (col, id) => {
      if (store[col]) delete store[col][id];
      notify(col);
    },
    moveDoc: async (col, oldId, newId, data) => {
      window.__PDTestLog.moveCalls.push({ col, oldId, newId });
      store[col] = store[col] || {};
      if (oldId && oldId !== newId) delete store[col][oldId];
      store[col][newId] = { ...data };
      notify(col);
    },
    putMany: async (col, items) => {
      store[col] = store[col] || {};
      for (const it of items) store[col][it.id] = { ...it.data };
      notify(col);
    },
    replaceAll: async (col, items) => {
      store[col] = {};
      for (const it of items) store[col][it.id] = { ...it.data };
      notify(col);
    },
  };
})();`;

    const avCtx = await browser.newContext({ bypassCSP: false });
    await avCtx.route('https://lh3.googleusercontent.com/**', (route) => {
      route.fulfill({ status: 200, contentType: 'image/webp', body: avatarBytes });
    });
    await avCtx.route('**/_a/app/firebase.*.js', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: MOCK_FIREBASE_JS,
      });
    });

    const avDesk = await avCtx.newPage();
    await avDesk.setViewportSize({ width: 1280, height: 800 });
    const avCsp = [];
    const avDeskErrors = [];
    avDesk.on('pageerror', (err) => avDeskErrors.push(String(err)));
    await avDesk.addInitScript(() => {
      window.__avCsp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__avCsp.push(e.violatedDirective));
    });
    await avDesk.goto(baseUrl + '/chitieu/', { waitUntil: 'domcontentloaded' });
    await avDesk.waitForFunction(
      () => {
        const i = /** @type {HTMLImageElement | null} */ (
          document.querySelector('.auth-photo img.avatar-img')
        );
        return Boolean(i && i.complete && i.naturalWidth > 0);
      },
      { timeout: 10000 },
    );
    await avDesk.waitForSelector('#content:not([hidden])');

    // Kiểm tra moneyInput giữ con trỏ chính xác khi chèn chữ số ở giữa
    await avDesk.click('#f-cash');
    await avDesk.keyboard.type('1000000');
    await avDesk.keyboard.press('Home');
    await avDesk.keyboard.press('ArrowRight');
    await avDesk.keyboard.press('ArrowRight');
    await avDesk.keyboard.type('5');
    const cursorState = await avDesk.evaluate(() => {
      const inp = /** @type {HTMLInputElement} */ (document.getElementById('f-cash'));
      return { value: inp.value, start: inp.selectionStart, end: inp.selectionEnd };
    });
    assert.deepEqual(
      cursorState,
      { value: '15.000.000', start: 2, end: 2 },
      'moneyInput phải giữ đúng vị trí con trỏ khi chèn giữa chuỗi',
    );

    // Kiểm tra CRUD /chitieu/: Thêm -> Sửa đổi ngày (moveDoc) -> Xoá qua <dialog>
    await avDesk.fill('#f-date', '2026-05-01');
    await avDesk.fill('#f-cash', '500000');
    await avDesk.fill('#f-bank', '1500000');
    await avDesk.click('#f-submit');
    await avDesk.waitForFunction(() =>
      (document.getElementById('tbody')?.textContent || '').includes('01/05/2026'),
    );

    await avDesk.click('#tbody button[data-a="edit"][data-d="2026-05-01"]');
    assert.equal(await avDesk.inputValue('#f-date'), '2026-05-01');
    await avDesk.fill('#f-date', '2026-05-02');
    await avDesk.click('#f-submit');
    await avDesk.waitForFunction(() => {
      const text = document.getElementById('tbody')?.textContent || '';
      return text.includes('02/05/2026') && !text.includes('01/05/2026');
    });
    const moveCalls = await avDesk.evaluate(() => window['__PDTestLog']?.moveCalls || []);
    assert.deepEqual(
      moveCalls,
      [{ col: 'chitieu', oldId: '2026-05-01', newId: '2026-05-02' }],
      'Sửa đổi ngày /chitieu/ phải gọi PDCloud.moveDoc',
    );

    await avDesk.click('#tbody button[data-a="del"][data-d="2026-05-02"]');
    await avDesk.waitForSelector('dialog.confirm-dialog[open]');
    const dlgModalOk = await avDesk.evaluate(() => {
      const dlg = /** @type {HTMLDialogElement | null} */ (document.querySelector('dialog.confirm-dialog'));
      return Boolean(dlg && dlg.open && dlg.matches(':modal'));
    });
    assert.ok(dlgModalOk, 'Hộp thoại xác nhận phải dùng native <dialog>.showModal()');
    await avDesk.click('dialog.confirm-dialog button[value="confirm"]');
    await avDesk.waitForSelector('dialog.confirm-dialog', { state: 'hidden' });
    await avDesk.waitForFunction(
      () => !(document.getElementById('tbody')?.textContent || '').includes('02/05/2026'),
    );

    avCsp.push(...(await avDesk.evaluate(() => window.__avCsp || [])));
    assert.equal(avCsp.length, 0, `CSP chặn tài nguyên trên /chitieu/: ${avCsp.join(', ')}`);
    assert.equal(avDeskErrors.length, 0, `Lỗi JS trên /chitieu/ tương tác: ${avDeskErrors.join('; ')}`);
    await avDesk.close();

    const avMob = await avCtx.newPage();
    await avMob.setViewportSize({ width: 390, height: 844 });
    await avMob.goto(baseUrl + '/taisanvang/', { waitUntil: 'domcontentloaded' });
    await avMob.waitForFunction(
      () => {
        const i = /** @type {HTMLImageElement | null} */ (
          document.querySelector('button.avatar img.avatar-img')
        );
        return Boolean(i && i.complete && i.naturalWidth > 0);
      },
      { timeout: 10000 },
    );
    await avMob.click('button.avatar');
    await avMob.waitForSelector('#auth-bar.open');
    assert.equal(await avMob.getAttribute('button.avatar', 'aria-expanded'), 'true');
    await avMob.keyboard.press('Escape');
    assert.equal(await avMob.getAttribute('button.avatar', 'aria-expanded'), 'false');
    await avMob.close();

    // Kiểm tra /taisanvang/ khi API SJC trả 502 + nhập giá thủ công + thêm/xoá lần mua qua <dialog>
    const goldPage = await avCtx.newPage();
    await goldPage.setViewportSize({ width: 1280, height: 800 });
    const goldErrors = [];
    goldPage.on('pageerror', (err) => goldErrors.push(String(err)));
    await goldPage.route('**/api/sjc/**', (route) => {
      route.fulfill({
        status: 502,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ error: 'SJC lỗi' }),
      });
    });
    await goldPage.goto(baseUrl + '/taisanvang/', { waitUntil: 'domcontentloaded' });
    await goldPage.waitForSelector('#content:not([hidden])');
    await goldPage.waitForSelector('#sjc-err:not([hidden])');
    await goldPage.fill('#pl-manual', '85000000');
    await goldPage.fill('#f-date', '2026-05-01');
    await goldPage.fill('#f-qty', '1,5');
    await goldPage.fill('#f-price', '8000000');
    await goldPage.click('#f-submit');
    await goldPage.waitForFunction(() =>
      (document.getElementById('lots-body')?.textContent || '').includes('01/05/2026'),
    );
    await goldPage.waitForFunction(() => {
      const sub = document.getElementById('pl-sub')?.textContent || '';
      const plBody = document.getElementById('pl-body')?.textContent || '';
      return sub.includes('85.000.000') && plBody.includes('01/05/2026');
    });
    await goldPage.click('#lots-body button[data-a="del"]');
    await goldPage.waitForSelector('dialog.confirm-dialog[open]');
    await goldPage.click('dialog.confirm-dialog button[value="confirm"]');
    await goldPage.waitForSelector('dialog.confirm-dialog', { state: 'hidden' });
    await goldPage.waitForFunction(
      () => !(document.getElementById('lots-body')?.textContent || '').includes('01/05/2026'),
    );
    assert.equal(goldErrors.length, 0, `Lỗi JS trên /taisanvang/ fallback 502: ${goldErrors.join('; ')}`);
    await goldPage.close();
    await avCtx.close();

    // 2. Ngữ cảnh audit axe-core WCAG 2.1 AA (bypassCSP để nạp axe.min.js sạch)
    const axeCtx = await browser.newContext({ bypassCSP: true });
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const page = await axeCtx.newPage();
      await page.setViewportSize(vp);
      for (const route of ['/', '/games/', '/lab/', '/chitieu/', '/taisanvang/', '/khong-ton-tai-404']) {
        await page.goto(baseUrl + route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(250);
        await page.addScriptTag({ content: axeSource });
        const result = await page.evaluate(() =>
          window.axe.run({
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          }),
        );
        assert.equal(
          result.violations.length,
          0,
          `Vi phạm axe WCAG 2.1 AA tại ${route} (${vp.width}): ` +
            result.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', '),
        );

        if (route === '/' && vp.width === 320) {
          const isStaged320 = await page.evaluate(() =>
            Boolean(document.getElementById('projects')?.classList.contains('staged')),
          );
          assert.equal(isStaged320, false, 'Màn 320×568 (<580px cao) phải dùng chế độ xếp dọc không .staged');
        }

        if (route === '/' && (vp.width === 1280 || vp.width === 390)) {
          const isStaged = await page.evaluate(() =>
            Boolean(document.getElementById('projects')?.classList.contains('staged')),
          );
          assert.equal(isStaged, true, `Sân khấu 16:9 phải bật .staged ở ${vp.width}px`);
          await page.evaluate(() => {
            const tour = document.getElementById('projects');
            const stage = tour?.querySelector('.projects-stage');
            const count = tour?.querySelectorAll('.project-slide:not([hidden])').length || 6;
            if (!tour || !stage) return;
            const docTop = tour.getBoundingClientRect().top + window.scrollY;
            const stageH = stage.clientHeight || window.innerHeight;
            const span = Math.max(1, count - 1 + 0.8 - 0.05);
            const perSlide = Math.max(1, tour.offsetHeight - stageH) / span;
            window.scrollTo({ top: Math.round(docTop + 0.25 * perSlide), behavior: 'instant' });
          });
          await page.waitForFunction(() => {
            const cat = document.getElementById('pd-scroll-cat');
            const d = cat?.querySelector('.scat-string')?.getAttribute('d') || '';
            return Boolean(cat?.classList.contains('is-visible') && /^M\s.+L\s.+L\s.+Q\s.+/.test(d));
          });
          const overflowAfterScroll = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth + 1,
          );
          assert.equal(
            overflowAfterScroll,
            false,
            `Bị tràn ngang khi hiện #pd-scroll-cat trên / (${vp.width}px)`,
          );
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

          const cmdkVisible = await page.locator('#cmdk-open').isVisible();
          assert.equal(cmdkVisible, true, `Nút #cmdk-open phải hiển thị trên / (${vp.width}px)`);
          await page.click('#cmdk-open');
          await page.waitForSelector('dialog#pd-cmdk[open]');
          if (vp.width === 1280) {
            await page.fill('#pd-cmdk-input', 'điện trở');
            await page.waitForFunction(() =>
              (document.getElementById('pd-cmdk-list')?.textContent || '').includes('Góc công cụ Điện tử'),
            );
            const cmdkAxe = await page.evaluate(() =>
              window.axe.run({
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              }),
            );
            assert.equal(
              cmdkAxe.violations.length,
              0,
              'Vi phạm axe WCAG 2.1 AA khi mở #pd-cmdk: ' +
                cmdkAxe.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', '),
            );
          }
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.getElementById('pd-cmdk')?.hasAttribute('open'));
        }

        if (route === '/lab/' && vp.width === 390) {
          assert.equal(
            await page.locator('#cmdk-open').isVisible(),
            true,
            'Nút #cmdk-open phải hiển thị trên /lab/ (390px)',
          );
          await page.click('#cmdk-open');
          await page.waitForSelector('dialog#pd-cmdk[open]');
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.getElementById('pd-cmdk')?.hasAttribute('open'));
        }

        if (route === '/lab/' && vp.width === 1280) {
          await page.click('#btn-5band');
          await page.click('[data-res-preset="4k7"]');
          await page.waitForFunction(() => {
            const el = document.getElementById('res-value');
            return (el?.getAttribute('aria-label') || el?.textContent || '').includes('4,7 kΩ');
          });
          await page.click('#tab-led');
          await page.waitForSelector('#panel-led:not([hidden])');
          const ledText = await page.textContent('#led-r-e12');
          assert.ok(ledText && ledText.includes('150 Ω'), `LED E12 sai trên /lab/: ${ledText}`);
          await page.click('#tab-divider');
          await page.waitForSelector('#panel-divider:not([hidden])');
          const beforeSwap = await page.textContent('#div-vout');
          await page.click('#div-swap');
          await page.waitForTimeout(480);
          const afterSwap = await page.textContent('#div-vout');
          assert.notEqual(afterSwap, beforeSwap, 'Đảo R1 ↔ R2 trên /lab/ không đổi Vout');
        }

        if (route === '/games/') {
          await page.click('#card-2048');
          await page.waitForSelector('#game-modal-backdrop:not([hidden]) .m2048-board');
          await page.waitForTimeout(250);
          const modalRes = await page.evaluate(() =>
            window.axe.run({
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            }),
          );
          assert.equal(
            modalRes.violations.length,
            0,
            `Vi phạm axe WCAG 2.1 AA khi mở modal /games/#2048 (${vp.width}): ` +
              modalRes.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', '),
          );
          await page.keyboard.press('Escape');
          await page.waitForSelector('#game-modal-backdrop', { state: 'hidden' });
        }
      }
      await page.close();
    }

    // Kiểm tra WCAG 2.1 AA cho màn hình đã đăng nhập + chế độ riêng tư + hộp thoại <dialog class="confirm-dialog">
    const axeDlgPage = await axeCtx.newPage();
    await axeDlgPage.setViewportSize({ width: 1280, height: 800 });
    await axeDlgPage.route('https://lh3.googleusercontent.com/**', (route) => {
      route.fulfill({ status: 200, contentType: 'image/webp', body: avatarBytes });
    });
    await axeDlgPage.route('**/_a/app/firebase.*.js', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: MOCK_FIREBASE_JS,
      });
    });
    await axeDlgPage.goto(baseUrl + '/chitieu/', { waitUntil: 'domcontentloaded' });
    await axeDlgPage.waitForSelector('#content:not([hidden])');
    await axeDlgPage.click('#privacy-toggle');
    await axeDlgPage.waitForFunction(
      () =>
        document.body.classList.contains('privacy-on') &&
        document.getElementById('privacy-toggle')?.getAttribute('aria-pressed') === 'true' &&
        (document.getElementById('privacy-toggle')?.textContent || '').includes('Hiện lại số tiền'),
    );
    await axeDlgPage.reload({ waitUntil: 'domcontentloaded' });
    await axeDlgPage.waitForSelector('#content:not([hidden])');
    const keptPrivacy = await axeDlgPage.evaluate(() => document.body.classList.contains('privacy-on'));
    assert.equal(keptPrivacy, true, 'Chế độ che số riêng tư không được lưu lại sau khi tải lại trang');
    // Chờ hiệu ứng vào trang (.fx-in / rise opacity 0 -> 1) kết thúc để axe không báo sai lỗi tương phản
    await axeDlgPage.evaluate(async () => {
      const anims = document
        .getAnimations()
        .filter((a) => a.effect?.getTiming?.().iterations !== Number.POSITIVE_INFINITY);
      await Promise.all(anims.map((a) => a.finished.catch(() => {})));
    });
    await axeDlgPage.addScriptTag({ content: axeSource });
    const privAxeRes = await axeDlgPage.evaluate(() =>
      window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      }),
    );
    assert.equal(
      privAxeRes.violations.length,
      0,
      'Vi phạm axe WCAG 2.1 AA trên /chitieu/ khi bật che số riêng tư: ' +
        privAxeRes.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', '),
    );
    await axeDlgPage.setViewportSize({ width: 390, height: 844 });
    const mobPrivVisible = await axeDlgPage.locator('#privacy-toggle').isVisible();
    assert.equal(mobPrivVisible, true, 'Nút #privacy-toggle phải hiển thị trên /chitieu/ (390px)');
    const mobPrivAxe = await axeDlgPage.evaluate(() =>
      window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      }),
    );
    assert.equal(
      mobPrivAxe.violations.length,
      0,
      'Vi phạm axe WCAG 2.1 AA trên /chitieu/ (390px) khi bật che số riêng tư: ' +
        mobPrivAxe.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', '),
    );
    await axeDlgPage.setViewportSize({ width: 1280, height: 800 });
    await axeDlgPage.click('#privacy-toggle');
    await axeDlgPage.waitForFunction(
      () =>
        !document.body.classList.contains('privacy-on') &&
        (document.getElementById('privacy-toggle')?.textContent || '').includes('Che số riêng tư'),
    );

    await axeDlgPage.fill('#f-date', '2026-05-01');
    await axeDlgPage.fill('#f-cash', '500000');
    await axeDlgPage.fill('#f-bank', '1500000');
    await axeDlgPage.click('#f-submit');
    await axeDlgPage.waitForSelector('#tbody button[data-a="del"][data-d="2026-05-01"]');
    await axeDlgPage.click('#tbody button[data-a="del"][data-d="2026-05-01"]');
    await axeDlgPage.waitForSelector('dialog.confirm-dialog[open]');
    const dlgAxeRes = await axeDlgPage.evaluate(() =>
      window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      }),
    );
    assert.equal(
      dlgAxeRes.violations.length,
      0,
      'Vi phạm axe WCAG 2.1 AA trên /chitieu/ + <dialog class="confirm-dialog">: ' +
        dlgAxeRes.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', '),
    );
    await axeDlgPage.click('dialog.confirm-dialog button[value="cancel"]');
    await axeDlgPage.close();
    await axeCtx.close();

    console.log(
      '✓ Kiểm tra trình duyệt: 0 lỗi tràn ngang, 0 lỗi CSP/JS, axe WCAG 2.1 AA đạt 100%, /lab/, #pd-cmdk, che số riêng tư, CRUD/moveDoc/dialog, 8/8 /games/ mobile 0 cuộn dọc, PWA offline hoạt động',
    );
  } finally {
    await browser.close();
  }
}

async function main() {
  checkStaticDist();
  const { proc, baseUrl } = await startDistServer();
  try {
    await checkHttp(baseUrl);
    if (runBrowser) await checkBrowser(baseUrl);
  } finally {
    proc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('✗ Kiểm tra thất bại:', err);
  process.exit(1);
});
