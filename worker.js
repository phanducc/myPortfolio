// Cloudflare Worker: xử lý 2 API giá vàng SJC có giới hạn tần suất, mọi đường khác trả về file tĩnh.
// Cấu hình trong wrangler.jsonc ("main" + assets.run_worker_first = ["/api/*"]).
import { onRequestGet as current } from './functions/api/sjc/current.js';
import { onRequestGet as history } from './functions/api/sjc/history.js';
import { checkRateLimit } from './functions/_lib/ratelimit.js';

const routes = {
  '/api/sjc/current': current,
  '/api/sjc/history': history,
};

const API_SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const handler = routes[url.pathname];
    const waitUntil = (p) => ctx.waitUntil(p);
    if (handler) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', {
          status: 405,
          headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store', ...API_SEC_HEADERS },
        });
      }
      const rl = await checkRateLimit(request, { env, waitUntil, bucket: 'sjc', limit: 30, windowSec: 60 });
      if (!rl.ok) {
        return new Response(JSON.stringify({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' }), {
          status: 429,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Retry-After': String(rl.resetSec),
            'X-RateLimit-Limit': String(rl.limit),
            'X-RateLimit-Remaining': '0',
            'Cache-Control': 'no-store',
            ...API_SEC_HEADERS,
          },
        });
      }
      const res = await handler({ request, waitUntil });
      const headers = new Headers(res.headers);
      headers.set('X-RateLimit-Limit', String(rl.limit));
      if (rl.remaining !== null && rl.remaining !== undefined) {
        headers.set('X-RateLimit-Remaining', String(rl.remaining));
      }
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }
    if (url.pathname.startsWith('/api/')) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'Cache-Control': 'no-store', ...API_SEC_HEADERS },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
