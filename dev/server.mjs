// Server chạy thử trên máy: phục vụ file tĩnh + _headers Cloudflare + 404.html + 2 API /api/sjc/* có rate limit.
//   node dev/server.mjs            -> gọi SJC thật
//   node dev/server.mjs --mock     -> dùng dev/sample-data.json thay cho SJC (chạy offline)
//   DIST=1 RATE_LIMIT_MAX=5 PORT=3000 node dev/server.mjs --mock

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';
import { checkRateLimit } from '../functions/_lib/ratelimit.js';
import { API_SEC_HEADERS } from '../functions/_lib/sjc.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.PORT !== undefined ? Number(process.env.PORT) : 3000;
const rateLimitMax = Number(process.env.RATE_LIMIT_MAX) || 30;
// DIST=1: phục vụ bản đã build trong dist/ (để thử bản nén) thay vì file gốc.
const web = process.env.DIST ? path.join(root, 'dist') : root;

let firebaseDevCache = { mtimeMs: -1, code: '' };
async function getDevFirebaseBundle() {
  const entry = path.join(root, 'app/firebase.js');
  const mtimeMs = fs.statSync(entry).mtimeMs;
  if (firebaseDevCache.mtimeMs === mtimeMs && firebaseDevCache.code) {
    return firebaseDevCache.code;
  }
  const result = await esbuild({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    target: 'es2020',
    charset: 'utf8',
    write: false,
  });
  firebaseDevCache = { mtimeMs, code: result.outputFiles[0].text };
  return firebaseDevCache.code;
}

if (process.argv.includes('--mock')) {
  const sample = JSON.parse(fs.readFileSync(path.join(root, 'dev/sample-data.json'), 'utf8'));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes('sjc.com.vn')) return realFetch(url, init);
    const method = new URLSearchParams(init.body).get('method');
    const body =
      method === 'GetCurrentGoldPrices'
        ? {
            success: true,
            latestDate: sample.current.updatedAt,
            data: sample.current.items.map((i) => ({
              Id: i.id,
              TypeName: i.name,
              BranchName: i.branch,
              BuyValue: i.buy,
              SellValue: i.sell,
            })),
          }
        : {
            success: true,
            data: sample.history.points.map((p) => ({
              Id: sample.history.id,
              TypeName: sample.history.name,
              BranchName: sample.history.branch,
              BuyValue: p.buy,
              SellValue: p.sell,
              GroupDate: `/Date(${p.t})/`,
            })),
          };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  console.log('Chế độ --mock: dùng dev/sample-data.json thay cho SJC');
}

function parseHeadersRules(headersFilePath) {
  if (!fs.existsSync(headersFilePath)) return [];
  const lines = fs.readFileSync(headersFilePath, 'utf8').split(/\r?\n/);
  const rules = [];
  let current = null;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!/^\s/.test(rawLine)) {
      current = { pattern: trimmed, ops: [] };
      rules.push(current);
      continue;
    }
    if (!current) continue;
    if (trimmed.startsWith('!')) {
      const name = trimmed.slice(1).trim().toLowerCase();
      if (name) current.ops.push({ detach: name });
      continue;
    }
    const colon = trimmed.indexOf(':');
    if (colon > 0) {
      const name = trimmed.slice(0, colon).trim();
      const value = trimmed.slice(colon + 1).trim();
      current.ops.push({ name, value });
    }
  }
  return rules;
}

function matchHeaderPattern(pattern, pathname) {
  if (pattern === pathname) return true;
  if (pattern.endsWith('/*')) {
    const prefix = pattern.slice(0, -1); // giữ '/' cuối, ví dụ '/_a/' hoặc '/'
    return pathname.startsWith(prefix);
  }
  return false;
}

function headersForPath(rules, pathname, defaultHeaders = {}) {
  const out = new Map();
  for (const [k, v] of Object.entries(defaultHeaders)) {
    out.set(k.toLowerCase(), { name: k, value: String(v) });
  }
  for (const rule of rules) {
    if (!matchHeaderPattern(rule.pattern, pathname)) continue;
    for (const op of rule.ops) {
      if (op.detach) {
        out.delete(op.detach);
        continue;
      }
      const key = op.name.toLowerCase();
      const prev = out.get(key);
      // Theo chuẩn Cloudflare _headers: Content-Type ghi đè, các header khác nối dấu phẩy nếu không dùng !
      if (prev && key !== 'content-type') {
        out.set(key, { name: prev.name, value: `${prev.value}, ${op.value}` });
      } else {
        out.set(key, { name: op.name, value: op.value });
      }
    }
  }
  const obj = {};
  for (const { name, value } of out.values()) obj[name] = value;
  return obj;
}

const headerRules = parseHeadersRules(path.join(web, '_headers'));

const routes = {
  '/api/sjc/current': () => import(pathToFileURL(path.join(root, 'functions/api/sjc/current.js')).href),
  '/api/sjc/history': () => import(pathToFileURL(path.join(root, 'functions/api/sjc/history.js')).href),
};

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

function sendNotFound(res, pathname, method) {
  const notFoundPage = path.join(web, '404.html');
  const headers = headersForPath(headerRules, pathname, { 'Content-Type': 'text/html; charset=utf-8' });
  if (fs.existsSync(notFoundPage)) {
    const body = fs.readFileSync(notFoundPage);
    res.writeHead(404, headers);
    return res.end(method === 'HEAD' ? undefined : body);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...API_SEC_HEADERS });
  return res.end(method === 'HEAD' ? undefined : 'Not found');
}

const server = http.createServer(async (req, res) => {
  const host = req.headers.host || `localhost:${port}`;
  const url = new URL(req.url, `http://${host}`);

  if (url.pathname.startsWith('/api/')) {
    const handler = routes[url.pathname];
    if (!handler) {
      res.writeHead(404, {
        'Cache-Control': 'no-store',
        'Content-Type': 'text/plain; charset=utf-8',
        ...API_SEC_HEADERS,
      });
      return res.end(req.method === 'HEAD' ? undefined : 'Not Found');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {
        Allow: 'GET, HEAD',
        'Cache-Control': 'no-store',
        'Content-Type': 'text/plain; charset=utf-8',
        ...API_SEC_HEADERS,
      });
      return res.end('Method Not Allowed');
    }
    const reqHeaders = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') reqHeaders.set(k, v);
      else if (Array.isArray(v)) reqHeaders.set(k, v.join(', '));
    }
    const cfReq = new Request(url, { method: req.method, headers: reqHeaders });
    const rl = await checkRateLimit(cfReq, {
      bucket: 'sjc',
      limit: rateLimitMax,
      windowSec: 60,
      trustProxy: true,
    });
    if (!rl.ok) {
      const body = JSON.stringify({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' });
      res.writeHead(429, {
        'Content-Type': 'application/json; charset=utf-8',
        'Retry-After': String(rl.resetSec),
        'X-RateLimit-Limit': String(rl.limit),
        'X-RateLimit-Remaining': '0',
        'Cache-Control': 'no-store',
        ...API_SEC_HEADERS,
      });
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    const mod = await handler();
    const r = await mod.onRequestGet({ request: cfReq, waitUntil() {} });
    const outHeaders = Object.fromEntries(r.headers);
    outHeaders['X-RateLimit-Limit'] = String(rl.limit);
    outHeaders['X-RateLimit-Remaining'] = String(rl.remaining);
    res.writeHead(r.status, outHeaders);
    return res.end(req.method === 'HEAD' ? undefined : await r.text());
  }

  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, API_SEC_HEADERS);
    return res.end('Bad request');
  }

  if (rel === '/_headers' || rel.endsWith('/_headers')) {
    return sendNotFound(res, url.pathname, req.method);
  }

  if (!process.env.DIST && rel === '/app/firebase.js') {
    const code = await getDevFirebaseBundle();
    const outHeaders = headersForPath(headerRules, url.pathname, { 'Content-Type': types['.js'] });
    res.writeHead(200, outHeaders);
    return res.end(req.method === 'HEAD' ? undefined : code);
  }

  let file = path.join(web, rel);
  if (!file.startsWith(web + path.sep) && file !== web) {
    res.writeHead(403, API_SEC_HEADERS);
    return res.end('Forbidden');
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!url.pathname.endsWith('/')) {
      res.writeHead(301, { Location: url.pathname + '/', ...API_SEC_HEADERS });
      return res.end();
    }
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return sendNotFound(res, url.pathname, req.method);
  }

  const mime = types[path.extname(file)] || 'application/octet-stream';
  const outHeaders = headersForPath(headerRules, url.pathname, { 'Content-Type': mime });
  res.writeHead(200, outHeaders);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
});

server.listen(port, () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  console.log(`http://localhost:${actualPort}  (/, /games/, /chitieu/, /taisanvang/)`);
});
