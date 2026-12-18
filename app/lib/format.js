// Tiện ích định dạng số, ngày giờ (múi giờ VN) và phân tích chuỗi nhập liệu (thuần JS, không chạm DOM).

export const TZ = 'Asia/Ho_Chi_Minh';

const nf = new Intl.NumberFormat('vi-VN');
const pad = (n) => (n < 10 ? '0' : '') + n;
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function vnd(n) {
  return nf.format(Math.round(n));
}

export function signed(n) {
  return (n > 0 ? '+' : n < 0 ? '−' : '') + nf.format(Math.round(Math.abs(n)));
}

export function num(n, maxFrac = 2) {
  return n.toLocaleString('vi-VN', { maximumFractionDigits: maxFrac });
}

export function pct(p) {
  return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(1).replace('.', ',') + '%';
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
}

export function today() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t) => parts.find((x) => x.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function dayMs(s) {
  const p = s.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
}

export function msToDay(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(s, n) {
  return msToDay(dayMs(s) + n * 86400000);
}

export function fmtDay(s) {
  const p = s.split('-');
  return `${p[2]}/${p[1]}/${p[0]}`;
}

export function fmtDM(ms) {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

export function isDay(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && msToDay(dayMs(s)) === s;
}

/** Thời điểm thật (ms) -> "dd/MM[/yyyy] [HH:mm]" theo giờ VN */
export function fmtStamp(t, withTime = false) {
  /** @type {Intl.DateTimeFormatOptions} */
  const o = { timeZone: TZ, day: '2-digit', month: '2-digit' };
  if (withTime) {
    o.year = 'numeric';
    o.hour = '2-digit';
    o.minute = '2-digit';
    o.hour12 = false;
  }
  return new Intl.DateTimeFormat('vi-VN', o).format(new Date(t));
}

export function dow(date) {
  return ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(dayMs(date)).getUTCDay()];
}

export function monthLabel(ym) {
  const p = ym.split('-');
  return `Tháng ${Number(p[1])}/${p[0]}`;
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function parseMoney(s) {
  const d = String(s || '').replace(/\D/g, '');
  return d === '' ? NaN : Number(d);
}

/** "0,5" hoặc "0.5" -> 0.5; sai định dạng -> NaN */
export function parseDecimal(s) {
  const t = String(s || '')
    .trim()
    .replace(',', '.');
  if (!/^\d*\.?\d+$/.test(t)) return NaN;
  return Number(t);
}

/**
 * Định dạng chuỗi tiền phân tách hàng nghìn và tính lại vị trí con trỏ chính xác khi sửa giữa chuỗi.
 * @param {string} rawValue
 * @param {number} [cursorPos]
 * @returns {{ value: string, cursor: number }}
 */
export function formatMoneyValue(rawValue, cursorPos) {
  const raw = String(rawValue ?? '');
  const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return { value: '', cursor: 0 };

  const leadingMatch = digits.match(/^0+(?=\d)/);
  const leadingZeros = leadingMatch ? leadingMatch[0].length : 0;
  const trimmed = leadingZeros ? digits.slice(leadingZeros) : digits;
  const digitsBefore = raw.slice(0, pos).replace(/\D/g, '').length;
  const targetDigits = Math.max(0, digitsBefore - leadingZeros);
  const formatted = nf.format(Number(trimmed));

  if (targetDigits === 0) return { value: formatted, cursor: 0 };

  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      seen++;
      if (seen >= targetDigits) return { value: formatted, cursor: i + 1 };
    }
  }
  return { value: formatted, cursor: formatted.length };
}
