// Lấy giá vàng từ API nội bộ của sjc.com.vn (chạy trên Cloudflare Pages Functions / Workers, cũng chạy được trên Node 18+).
// Lưu ý: đây là API không công khai của SJC, có thể đổi bất cứ lúc nào.

const SJC_URL = 'https://sjc.com.vn/GoldPrice/Services/PriceService.ashx';

export const GOLD_IDS = {
  NHAN_SJC_1_2_5_CHI: 49, // Vàng nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ (Hồ Chí Minh)
  MIEN_TRUNG_SJC_1L: 188, // Vàng SJC 1L, 10L, 1KG — Miền Trung
};

// Chỉ cho phép đúng các loại vàng và số ngày web đang dùng, để người ngoài không lợi dụng proxy này gọi SJC tuỳ ý.
export const ALLOWED_IDS = new Set(Object.values(GOLD_IDS));
const ALLOWED_DAYS = [7, 30, 90]; // số ngày được chọn = mức nhỏ nhất >= số ngày yêu cầu (tối đa 90)
export const snapDays = (n) => ALLOWED_DAYS.find((d) => d >= n) ?? ALLOWED_DAYS[ALLOWED_DAYS.length - 1];

async function callSjc(params) {
  let res;
  try {
    res = await fetch(SJC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
        'X-Requested-With': 'XMLHttpRequest',
        Origin: 'https://sjc.com.vn',
        Referer: 'https://sjc.com.vn/bieu-do-gia-vang',
        // SJC có thể chặn User-Agent lạ nên dùng UA giống trình duyệt thông thường
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    // Lỗi mạng / hết thời gian chờ: nói rõ để dễ chẩn đoán
    throw new Error(`Không kết nối được SJC (${e.name === 'TimeoutError' ? 'quá 10 giây' : e.message})`);
  }
  const text = await res.text();
  if (!res.ok)
    throw new Error(
      `SJC trả về HTTP ${res.status}${res.status === 403 ? ' (SJC từ chối request từ máy chủ)' : ''}`,
    );
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      `SJC không trả về JSON (${res.headers.get('content-type') || 'không rõ loại'}, ${text.length} ký tự)`,
    );
  }
  if (!json.success) throw new Error('SJC trả về success=false');
  return json;
}

// "/Date(1795224226970)/" -> 1795224226970 (NaN nếu chuỗi không hợp lệ)
export const parseNetDate = (s) => {
  const m = String(s ?? '').match(/-?\d+/);
  return m ? Number(m[0]) : NaN;
};

// Date -> "dd/MM/yyyy" theo giờ Việt Nam
export function vnDate(d) {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(d);
  const get = (t) => p.find((x) => x.type === t).value;
  return `${get('day')}/${get('month')}/${get('year')}`;
}

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** Giá hiện tại (trang "Giá vàng online") */
export async function getCurrent() {
  const json = await callSjc({ method: 'GetCurrentGoldPrices' });
  const items = [];
  for (const d of json.data || []) {
    if (!d || !isNum(d.Id) || !isNum(d.BuyValue) || !isNum(d.SellValue)) continue;
    items.push({
      id: Number(d.Id),
      name: String(d.TypeName ?? ''),
      branch: String(d.BranchName ?? ''),
      buy: Math.round(Number(d.BuyValue)), // VNĐ / lượng
      sell: Math.round(Number(d.SellValue)),
    });
  }
  return { updatedAt: json.latestDate ?? '', items };
}

/** Lịch sử giá (trang "Biểu đồ giá vàng") cho 1 loại vàng trong N ngày gần nhất */
export async function getHistory(id, days = 30) {
  const to = new Date();
  const from = new Date(to.getTime() - days * 86400000);
  const json = await callSjc({
    method: 'GetGoldPriceHistory',
    goldPriceId: String(id),
    fromDate: vnDate(from),
    toDate: vnDate(to),
  });
  const rows = Array.isArray(json.data) ? json.data : [];
  const points = [];
  for (const d of rows) {
    if (!d || !isNum(d.BuyValue) || !isNum(d.SellValue)) continue;
    const t = parseNetDate(d.GroupDate);
    if (!Number.isFinite(t)) continue;
    points.push({
      t,
      buy: Math.round(Number(d.BuyValue)),
      sell: Math.round(Number(d.SellValue)),
    });
  }
  points.sort((a, b) => a.t - b.t);
  return {
    id,
    name: String(rows[0]?.TypeName ?? ''),
    branch: String(rows[0]?.BranchName ?? ''),
    points,
  };
}

// ---- Cache ----
// Trên Cloudflare: dùng Cache API (caches.default). Có thêm bản "stale" giữ 7 ngày để trả về khi SJC lỗi.
// Ngoài Cloudflare (chạy thử bằng Node): dùng Map trong bộ nhớ.
const memory = new Map();
const STALE_TTL = 7 * 24 * 3600;

const cfCache = () => (typeof caches !== 'undefined' && caches.default ? caches.default : null);
const cacheKey = (name) => new Request(`https://sjc-cache.internal/${name}`);

async function readCache(name) {
  const c = cfCache();
  if (c) {
    const hit = await c.match(cacheKey(name));
    return hit ? hit.json() : null;
  }
  const m = memory.get(name);
  return m && m.exp > Date.now() ? m.value : null;
}

function writeCache(name, value, ttlSec, ctx) {
  const c = cfCache();
  if (c) {
    const put = c.put(
      cacheKey(name),
      new Response(JSON.stringify(value), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttlSec}` },
      }),
    );
    if (ctx && ctx.waitUntil) ctx.waitUntil(put);
    else return put;
    return;
  }
  memory.set(name, { value, exp: Date.now() + ttlSec * 1000 });
}

/** Trả về dữ liệu còn tươi trong cache, nếu không thì gọi SJC; SJC lỗi thì dùng bản cũ. */
export async function cached(ctx, name, ttlSec, fn) {
  const fresh = await readCache(name);
  if (fresh) {
    console.log(JSON.stringify({ event: 'sjc_cache', name, status: 'hit' }));
    return { value: fresh, stale: false };
  }
  try {
    const value = await fn();
    await writeCache(name, value, ttlSec, ctx);
    await writeCache(`${name}:stale`, value, STALE_TTL, ctx);
    console.log(JSON.stringify({ event: 'sjc_cache', name, status: 'miss' }));
    return { value, stale: false };
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'sjc_upstream_error',
        name,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    const old = await readCache(`${name}:stale`);
    if (old) {
      console.log(JSON.stringify({ event: 'sjc_cache', name, status: 'stale' }));
      return { value: old, stale: true };
    }
    throw err;
  }
}

export const API_SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      ...API_SEC_HEADERS,
      ...extra,
    },
  });
}
