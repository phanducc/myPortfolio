import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CASE_STUDIES } from '../app/data/projects.js';
import { CATALOG } from '../app/games/catalog.js';
import { MEMES } from '../app/lib/memes.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('dự án trong index.html khớp với CASE_STUDIES và có đủ ảnh trên đĩa', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const htmlKeys = Array.from(html.matchAll(/\bdata-project="([^"]+)"/g), (m) => m[1]);
  const jsKeys = Object.keys(CASE_STUDIES);

  assert.equal(new Set(htmlKeys).size, htmlKeys.length, 'index.html có data-project bị trùng');
  assert.deepEqual(
    new Set(htmlKeys),
    new Set(jsKeys),
    'Danh sách dự án ở index.html lệch với app/data/projects.js',
  );

  for (const [id, item] of Object.entries(CASE_STUDIES)) {
    assert.ok(item.image.startsWith('/assets/projects/'), `Ảnh dự án ${id} phải nằm trong /assets/projects/`);
    const diskPath = path.join(root, item.image.slice(1));
    assert.ok(fs.existsSync(diskPath), `Thiếu ảnh dự án trên đĩa: ${item.image}`);
  }
});

test('trò chơi trong games/index.html khớp với CATALOG', () => {
  const html = fs.readFileSync(path.join(root, 'games/index.html'), 'utf8');
  const htmlIds = Array.from(html.matchAll(/\bdata-game-id="([^"]+)"/g), (m) => m[1]);
  const bestIds = Array.from(html.matchAll(/\bdata-best-for="([^"]+)"/g), (m) => m[1]);
  const catIds = CATALOG.map((g) => g.id);

  assert.equal(new Set(htmlIds).size, htmlIds.length, 'games/index.html có data-game-id bị trùng');
  assert.deepEqual(
    new Set(htmlIds),
    new Set(catIds),
    'Danh sách trò chơi ở games/index.html lệch với app/games/catalog.js',
  );
  assert.deepEqual(
    new Set(bestIds),
    new Set(catIds),
    'Danh sách data-best-for ở games/index.html lệch với app/games/catalog.js',
  );
});

test('toàn bộ icon của game Lật thẻ (pairs.js) đều được khai báo CSS và có tệp SVG', () => {
  const pairsSrc = fs.readFileSync(path.join(root, 'app/games/pairs.js'), 'utf8');
  const iconMatches = Array.from(pairsSrc.matchAll(/'(mi-[a-z0-9-]+)'/g), (m) => m[1]);
  assert.ok(iconMatches.length >= 16, 'Không đọc được danh sách ICON_POOL trong pairs.js');

  const cssCombined =
    fs.readFileSync(path.join(root, 'base.css'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(root, 'app/games.css'), 'utf8');

  for (const cls of iconMatches) {
    assert.ok(
      cssCombined.includes('.' + cls),
      `Thiếu CSS class .${cls} trong base.css/app/games.css cho game Lật thẻ`,
    );
  }

  // Mọi SVG tham chiếu qua url(...) trong base.css, app/games.css và style.css phải tồn tại
  for (const cssFile of [
    'base.css',
    'style.css',
    'app/app-shell.css',
    'app/app.css',
    'app/games.css',
    'app/lab.css',
  ]) {
    const cssText = fs.readFileSync(path.join(root, cssFile), 'utf8');
    for (const m of cssText.matchAll(/url\(\s*['"]?(\/assets\/icons\/[^)'"\s]+)['"]?\s*\)/g)) {
      const diskPath = path.join(root, m[1].slice(1));
      assert.ok(fs.existsSync(diskPath), `Thiếu icon SVG tham chiếu trong ${cssFile}: ${m[1]}`);
    }
  }
});

test('sitemap.xml và PUBLIC trong build.mjs hợp lệ', () => {
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('https://phanduc.eu.org/</loc>'));
  assert.ok(sitemap.includes('https://phanduc.eu.org/games/</loc>'));
  assert.ok(sitemap.includes('https://phanduc.eu.org/lab/</loc>'));

  const buildSrc = fs.readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  for (const forbidden of [
    "'.git'",
    "'worker.js'",
    "'functions'",
    "'dev'",
    "'scripts'",
    "'firestore.rules'",
    "'README.md'",
  ]) {
    const pubMatch = buildSrc.match(/const PUBLIC\s*=\s*\[([\s\S]*?)\];/);
    assert.ok(pubMatch && !pubMatch[1].includes(forbidden), `PUBLIC không được chứa ${forbidden}`);
  }
});

test('bộ 9 sticker meme mèo trong MEMES đều tồn tại trên đĩa và tối ưu WebP <= 30 KB', () => {
  const entries = Object.entries(MEMES);
  assert.equal(entries.length, 9, 'MEMES phải có đủ 9 sticker mèo');

  const expectedKeys = [
    'thumbUp',
    'slay',
    'pointing',
    'judging',
    'metal',
    'chubby',
    'hardworking',
    'cool',
    'questioning',
  ];
  assert.deepEqual(new Set(Object.keys(MEMES)), new Set(expectedKeys), 'Danh sách khoá MEMES bị lệch');

  for (const [key, webPath] of entries) {
    assert.ok(
      webPath.startsWith('/assets/memes/') && webPath.endsWith('.webp'),
      `Đường dẫn meme ${key} phải là /assets/memes/*.webp: ${webPath}`,
    );
    const diskPath = path.join(root, webPath.slice(1));
    assert.ok(fs.existsSync(diskPath), `Thiếu ảnh meme trên đĩa: ${webPath}`);
    const size = fs.statSync(diskPath).size;
    assert.ok(size > 0 && size <= 30 * 1024, `Ảnh meme ${webPath} có kích thước bất thường: ${size} bytes`);
  }
});
