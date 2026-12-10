// Danh mục 8 trò chơi cổ điển tự xây dựng cho myPortfolio.

const nf = new Intl.NumberFormat('vi-VN');

export function fmtPoints(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return nf.format(Math.round(value));
}

export function fmtSeconds(value) {
  if (value === null || value === undefined || Number.isNaN(value) || value < 0) return '—';
  return `${Math.round(value)}s`;
}

export function fmtMoves(value) {
  if (value === null || value === undefined || Number.isNaN(value) || value < 0) return '—';
  return `${nf.format(Math.round(value))} lượt`;
}

export function isBetterMetric(candidate, record, mode = 'higher-is-better') {
  if (candidate === null || candidate === undefined || Number.isNaN(candidate)) return false;
  if (mode === 'lower-is-better') {
    if (candidate <= 0) return false;
    return record === null || record === undefined || record <= 0 || candidate < record;
  }
  return candidate > (record || 0);
}

export const CATALOG = Object.freeze([
  {
    id: '2048',
    hash: '#2048',
    title: '2048',
    subtitle: 'Trượt và gộp các ô cùng giá trị để tạo thành ô 2048',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: false,
    controlsHint: 'Phím mũi tên hoặc WASD để trượt · Vuốt trên màn hình · Z để hoàn tác 1 bước',
  },
  {
    id: 'flappy',
    hash: '#flappy',
    title: 'Chim bay',
    subtitle: 'Giữ nhịp vỗ cánh vượt qua từng cặp cột hẹp',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Space, mũi tên Lên, click hoặc chạm để vỗ cánh · P để tạm dừng',
  },
  {
    id: 'snake',
    hash: '#snake',
    title: 'Rắn săn mồi',
    subtitle: 'Ăn mồi tăng độ dài, tránh va tường và tự cắn đuôi',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Phím mũi tên hoặc WASD để rẽ · Vuốt trên màn hình · P để tạm dừng',
  },
  {
    id: 'dino',
    hash: '#dino',
    title: 'Khủng long',
    subtitle: 'Nhảy qua xương rồng và cúi né chim bay trên sa mạc',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Space / ↑ / chạm để nhảy · Giữ ↓ hoặc S để cúi thấp · P để tạm dừng',
  },
  {
    id: 'blocks',
    hash: '#blocks',
    title: 'Xếp khối',
    subtitle: 'Xếp khối 10×20 với bóng dự đoán và khối kế tiếp',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: '←/→ (A/D) di chuyển · ↑/X xoay · ↓/S rơi nhanh · Space thả thẳng · P tạm dừng',
  },
  {
    id: 'bricks',
    hash: '#bricks',
    title: 'Phá gạch',
    subtitle: '6 màn thiết kế riêng với gạch giáp 2–3 lớp, tốc độ tăng dần',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Di chuyển chuột/chạm hoặc ←/→ (A/D) điều khiển thanh đỡ · Click/Space phóng bóng',
  },
  {
    id: 'miner',
    hash: '#miner',
    title: 'Dò mìn',
    subtitle: 'Vượt màn từ lưới 7×7 đến 12×12 với mật độ mìn tăng dần',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: false,
    controlsHint: 'Click/chạm mở ô · Click ô số đã đủ cờ để mở nhanh · Chuột phải, nhấn giữ hoặc bật Cắm cờ',
  },
  {
    id: 'pairs',
    hash: '#pairs',
    title: 'Lật thẻ',
    subtitle: 'Vượt màn từ 6 đến 18 cặp thẻ, chuỗi đúng cộng thưởng và giới hạn lượt sai',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: false,
    controlsHint: 'Click hoặc chạm để lật 2 thẻ ghép cặp · Ghép liên tiếp nhận thưởng combo và qua màn mới',
  },
]);

export function resolveGameFromHash(hash) {
  const clean = String(hash || '').replace(/^#/, '').trim().toLowerCase();
  return CATALOG.find((item) => item.id === clean) || CATALOG[0];
}
