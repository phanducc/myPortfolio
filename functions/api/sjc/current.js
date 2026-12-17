// GET /api/sjc/current?ids=49   (mặc định: vàng nhẫn SJC 1-2-5 chỉ) — cache 5 phút
import { ALLOWED_IDS, cached, GOLD_IDS, getCurrent, json } from '../../_lib/sjc.js';

export async function onRequestGet({ request, waitUntil }) {
  try {
    const params = new URL(request.url).searchParams;
    let ids = [GOLD_IDS.NHAN_SJC_1_2_5_CHI];
    if (params.has('ids')) {
      const raw = (params.get('ids') ?? '').trim();
      if (!raw) return json({ error: 'ids không hợp lệ' }, 400, { 'Cache-Control': 'no-store' });
      const parts = raw.split(',').map((s) => s.trim());
      const parsed = [];
      for (const part of parts) {
        if (!/^\d+$/.test(part))
          return json({ error: 'ids không hợp lệ' }, 400, { 'Cache-Control': 'no-store' });
        const n = Number(part);
        if (!ALLOWED_IDS.has(n))
          return json({ error: 'ids không hợp lệ' }, 400, { 'Cache-Control': 'no-store' });
        parsed.push(n);
      }
      ids = [...new Set(parsed)];
    }
    const { value, stale } = await cached({ waitUntil }, 'current', 5 * 60, () => getCurrent());
    return json(
      { updatedAt: value.updatedAt, items: value.items.filter((i) => ids.includes(i.id)) },
      200,
      stale ? { 'X-Stale': '1', 'Cache-Control': 'no-store' } : {},
    );
  } catch (e) {
    return json({ error: e.message }, 502, { 'Cache-Control': 'no-store' });
  }
}
