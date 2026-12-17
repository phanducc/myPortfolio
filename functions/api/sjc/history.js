// GET /api/sjc/history?id=188&days=30   (mặc định: Miền Trung, 30 ngày) — cache 30 phút
import { ALLOWED_IDS, cached, GOLD_IDS, getHistory, json, snapDays } from '../../_lib/sjc.js';

export async function onRequestGet({ request, waitUntil }) {
  try {
    const p = new URL(request.url).searchParams;
    let id = GOLD_IDS.MIEN_TRUNG_SJC_1L;
    if (p.has('id')) {
      const rawId = (p.get('id') ?? '').trim();
      const parsedId = /^\d+$/.test(rawId) ? Number(rawId) : NaN;
      if (!ALLOWED_IDS.has(parsedId)) {
        return json({ error: 'id không hợp lệ' }, 400, { 'Cache-Control': 'no-store' });
      }
      id = parsedId;
    }
    let days = 30;
    if (p.has('days')) {
      const rawDays = (p.get('days') ?? '').trim();
      const parsedDays = rawDays ? Number(rawDays) : NaN;
      if (!Number.isFinite(parsedDays) || parsedDays <= 0) {
        return json({ error: 'days không hợp lệ' }, 400, { 'Cache-Control': 'no-store' });
      }
      days = snapDays(Math.round(parsedDays));
    }
    const { value, stale } = await cached({ waitUntil }, `history:${id}:${days}`, 30 * 60, () =>
      getHistory(id, days),
    );
    return json(value, 200, stale ? { 'X-Stale': '1', 'Cache-Control': 'no-store' } : {});
  } catch (e) {
    return json({ error: e.message }, 502, { 'Cache-Control': 'no-store' });
  }
}
