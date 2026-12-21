// Cloudflare Worker: xử lý 2 API giá vàng SJC có giới hạn tần suất, mọi đường khác trả về file tĩnh.
// Cấu hình trong wrangler.jsonc ("main" + assets.run_worker_first = ["/api/*"]).

import { checkRateLimit } from './functions/_lib/ratelimit.js';
import { API_SEC_HEADERS } from './functions/_lib/sjc.js';
import { onRequestGet as current } from './functions/api/sjc/current.js';
import { onRequestGet as history } from './functions/api/sjc/history.js';

const routes = {
  '/api/sjc/current': current,
  '/api/sjc/history': history,
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      const handler = routes[url.pathname];
      const waitUntil = (p) => ctx.waitUntil(p);
      const isHead = request.method === 'HEAD';
      if (handler) {
        if (request.method !== 'GET' && !isHead) {
          return new Response('Method Not Allowed', {
            status: 405,
            headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store', ...API_SEC_HEADERS },
          });
        }
        const rl = await checkRateLimit(request, { env, waitUntil, bucket: 'sjc', limit: 30, windowSec: 60 });
        if (!rl.ok) {
          console.log(JSON.stringify({ event: 'rate_limited', bucket: 'sjc', path: url.pathname }));
          return new Response(
            isHead
              ? null
              : JSON.stringify({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' }),
            {
              status: 429,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Retry-After': String(rl.resetSec),
                'X-RateLimit-Limit': String(rl.limit),
                'X-RateLimit-Remaining': '0',
                'Cache-Control': 'no-store',
                ...API_SEC_HEADERS,
              },
            },
          );
        }
        const res = await handler({ request, waitUntil });
        const headers = new Headers(res.headers);
        headers.set('X-RateLimit-Limit', String(rl.limit));
        if (rl.remaining !== null && rl.remaining !== undefined) {
          headers.set('X-RateLimit-Remaining', String(rl.remaining));
        }
        if (isHead) {
          if (res.body) {
            try {
              await res.body.cancel();
            } catch {
              /* bỏ qua */
            }
          }
          return new Response(null, { status: res.status, statusText: res.statusText, headers });
        }
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
      }
      if (url.pathname.startsWith('/api/')) {
        return new Response(isHead ? null : 'Not Found', {
          status: 404,
          headers: { 'Cache-Control': 'no-store', ...API_SEC_HEADERS },
        });
      }
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'worker_error',
          path: url.pathname,
          method: request.method,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return new Response(
        request.method === 'HEAD' ? null : JSON.stringify({ error: 'Lỗi hệ thống nội bộ.' }),
        {
          status: 500,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...API_SEC_HEADERS,
          },
        },
      );
    }
  },
};
