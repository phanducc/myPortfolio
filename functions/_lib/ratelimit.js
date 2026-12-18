// Giới hạn tần suất gọi API proxy /api/sjc/* theo IP (cửa sổ cố định 60 giây).
// Hỗ trợ Cloudflare Rate Limiting binding nếu được gắn (env.SJC_RATE_LIMITER),
// mặc định dùng bộ nhớ cục bộ giới hạn kích thước kết hợp Cache API trên Cloudflare (chạy được cả trên Node dev).

const MAX_KEYS = 1000;
const memory = new Map();

function getClientIp(request, trustProxy) {
  const cfIp = request.headers.get('cf-connecting-ip');
  const xff = trustProxy ? request.headers.get('x-forwarded-for') : '';
  const raw = cfIp || (xff ? xff.split(',')[0] : '') || 'anonymous';
  return (
    String(raw)
      .trim()
      .slice(0, 64)
      .replace(/[^a-zA-Z0-9_-]/g, '_') || 'anonymous'
  );
}

function pruneMemory(currentWindowId) {
  for (const [k, entry] of memory) {
    if (entry.windowId < currentWindowId) memory.delete(k);
  }
  while (memory.size >= MAX_KEYS) {
    const oldestKey = memory.keys().next().value;
    if (oldestKey === undefined) break;
    memory.delete(oldestKey);
  }
}

export async function checkRateLimit(request, opts = {}) {
  const bucket = opts.bucket || 'sjc';
  const limit = Number.isFinite(opts.limit) && opts.limit > 0 ? Math.floor(opts.limit) : 30;
  const windowSec = Number.isFinite(opts.windowSec) && opts.windowSec > 0 ? Math.floor(opts.windowSec) : 60;
  const ip = getClientIp(request, Boolean(opts.trustProxy));

  if (opts.env && opts.env.SJC_RATE_LIMITER && typeof opts.env.SJC_RATE_LIMITER.limit === 'function') {
    const res = await opts.env.SJC_RATE_LIMITER.limit({ key: `${bucket}:${ip}` });
    return {
      ok: Boolean(res && res.success),
      limit,
      remaining: res && res.success ? null : 0,
      resetSec: windowSec,
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const windowId = Math.floor(nowSec / windowSec);
  const resetSec = Math.max(1, (windowId + 1) * windowSec - nowSec);
  const key = `${bucket}:${ip}`;

  let memCount = 0;
  const prev = memory.get(key);
  if (prev && prev.windowId === windowId) memCount = prev.count;
  else if (memory.size > 500) pruneMemory(windowId);

  const cfCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheReq = cfCache ? new Request(`https://sjc-rl.internal/${bucket}/${windowId}/${ip}`) : null;
  let cacheCount = 0;
  if (cfCache && cacheReq) {
    try {
      const hit = await cfCache.match(cacheReq);
      if (hit) {
        const data = await hit.json();
        if (data && Number.isFinite(data.count)) cacheCount = data.count;
      }
    } catch {
      // Bỏ qua nếu đọc Cache API lỗi
    }
  }

  const count = Math.max(memCount, cacheCount) + 1;
  memory.set(key, { windowId, count });

  if (cfCache && cacheReq) {
    const put = cfCache.put(
      cacheReq,
      new Response(JSON.stringify({ count }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${windowSec}` },
      }),
    );
    if (opts.waitUntil) opts.waitUntil(put);
    else await put;
  }

  return {
    ok: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetSec,
  };
}
