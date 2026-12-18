// Đọc/ghi kỷ lục điểm trò chơi vào localStorage và cập nhật giao diện bảng chọn /games/.

import { CATALOG } from './catalog.js';

const STORAGE_PREFIX = 'pd_game_best_';

export function readBest(id) {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + id);
    if (raw === null) return 0;
    const num = Number.parseInt(raw, 10);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function writeBest(id, value) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + id, String(Math.round(value)));
  } catch {
    // Bỏ qua khi trình duyệt không cho phép ghi localStorage
  }
}

export function refreshLauncherRecords(gridEl) {
  if (!gridEl) return;
  for (const meta of CATALOG) {
    const slot = gridEl.querySelector(`[data-best-for="${meta.id}"]`);
    if (!slot) continue;
    const valEl = slot.querySelector('.game-card-best-val');
    const best = readBest(meta.id);
    if (best > 0) {
      if (valEl) valEl.textContent = meta.formatMetric(best);
      slot.classList.add('has-record');
    } else {
      if (valEl) valEl.textContent = 'Chưa chơi';
      slot.classList.remove('has-record');
    }
  }
}
