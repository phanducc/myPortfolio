// Bộ chọn tháng dùng chung cho bảng chi tiêu, bảng mua vàng và bảng lãi lỗ.

import { esc, monthLabel } from './format.js';

export function fillSelect(sel, opts, value) {
  sel.innerHTML = opts.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
  sel.value = value;
}

export function syncMonthPicker(months, current, sel, olderBtn, newerBtn) {
  if (!months.length) return '';
  let val = current;
  if (val === 'all' && months.length <= 1) val = months[0];
  else if (val !== 'all' && !months.includes(val)) val = months[0];

  const opts = months.map((m) => [m, monthLabel(m)]);
  if (months.length > 1) opts.push(['all', `Tất cả (${months.length} tháng)`]);
  fillSelect(sel, opts, val);

  const idx = months.indexOf(val);
  olderBtn.disabled = val === 'all' || idx >= months.length - 1;
  newerBtn.disabled = val === 'all' || idx <= 0;
  return val;
}

export function stepMonth(months, current, dir) {
  const i = months.indexOf(current) + dir;
  return i >= 0 && i < months.length ? months[i] : null;
}
