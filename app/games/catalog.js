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
    icon: 'mi-grid-4x4',
    tone: 'accent',
    tag: 'Giải đố',
    subtitle: 'Trượt và gộp các ô cùng giá trị để tạo thành ô 2048',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: false,
    controlsHint: 'Phím mũi tên hoặc WASD để trượt · Vuốt trên màn hình · Z để hoàn tác 1 bước',
    shortcuts: [
      { keys: '↑ ↓ ← → / WASD', desc: 'Trượt các ô' },
      { keys: 'Z', desc: 'Hoàn tác 1 bước' },
      { keys: 'R', desc: 'Chơi lại từ đầu' },
    ],
  },
  {
    id: 'flappy',
    hash: '#flappy',
    title: 'Chim bay',
    icon: 'mi-air',
    tone: 'sky',
    tag: 'Phản xạ',
    subtitle: 'Giữ nhịp vỗ cánh vượt qua từng cặp cột hẹp',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Space, mũi tên Lên, click hoặc chạm để vỗ cánh · P để tạm dừng',
    shortcuts: [
      { keys: 'Space / ↑ / Click', desc: 'Vỗ cánh bay lên' },
      { keys: 'P', desc: 'Tạm dừng / Tiếp tục' },
      { keys: 'R', desc: 'Chơi lại' },
    ],
  },
  {
    id: 'snake',
    hash: '#snake',
    title: 'Rắn săn mồi',
    icon: 'mi-gesture',
    tone: 'mint',
    tag: 'Kinh điển',
    subtitle: 'Ăn mồi tăng độ dài, tránh va tường và tự cắn đuôi',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Phím mũi tên hoặc WASD để rẽ · Vuốt trên màn hình · P để tạm dừng',
    shortcuts: [
      { keys: '↑ ↓ ← → / WASD', desc: 'Điều khiển hướng rắn' },
      { keys: 'P', desc: 'Tạm dừng / Tiếp tục' },
      { keys: 'R', desc: 'Chơi lại' },
    ],
  },
  {
    id: 'dino',
    hash: '#dino',
    title: 'Khủng long',
    icon: 'mi-directions-run',
    tone: 'gold',
    tag: 'Tốc độ',
    subtitle: 'Nhảy qua xương rồng và cúi né chim bay trên sa mạc',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Space / ↑ / chạm để nhảy · Giữ ↓ hoặc S để cúi thấp · P để tạm dừng',
    shortcuts: [
      { keys: 'Space / ↑ / Chạm', desc: 'Nhảy qua chướng ngại' },
      { keys: '↓ / S', desc: 'Giữ để cúi thấp' },
      { keys: 'P', desc: 'Tạm dừng / Tiếp tục' },
    ],
  },
  {
    id: 'blocks',
    hash: '#blocks',
    title: 'Xếp khối',
    icon: 'mi-dashboard',
    tone: 'accent',
    tag: 'Chiến thuật',
    subtitle: 'Xếp khối 10×20 với bóng dự đoán và khối kế tiếp',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: '←/→ (A/D) di chuyển · ↑/X xoay · ↓/S rơi nhanh · Space thả thẳng · P tạm dừng',
    shortcuts: [
      { keys: '← → / A D', desc: 'Di chuyển khối' },
      { keys: '↑ / X', desc: 'Xoay khối' },
      { keys: '↓ / S', desc: 'Rơi nhanh hơn' },
      { keys: 'Space', desc: 'Thả rơi thẳng' },
      { keys: 'P', desc: 'Tạm dừng' },
    ],
  },
  {
    id: 'bricks',
    hash: '#bricks',
    title: 'Phá gạch',
    icon: 'mi-sports-tennis',
    tone: 'rose',
    tag: 'Arcade',
    subtitle: '6 màn thiết kế riêng với gạch giáp 2–3 lớp, tốc độ tăng dần',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: true,
    controlsHint: 'Di chuyển chuột/chạm hoặc ←/→ (A/D) điều khiển thanh đỡ · Click/Space phóng bóng',
    shortcuts: [
      { keys: '← → / A D / Chuột', desc: 'Di chuyển thanh đỡ' },
      { keys: 'Space / Click', desc: 'Phóng bóng' },
      { keys: 'P', desc: 'Tạm dừng / Tiếp tục' },
    ],
  },
  {
    id: 'miner',
    hash: '#miner',
    title: 'Dò mìn',
    icon: 'mi-flag',
    tone: 'gold',
    tag: 'Tư duy',
    subtitle: 'Vượt màn từ lưới 7×7 đến 12×12 với mật độ mìn tăng dần',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: false,
    controlsHint: 'Click/chạm mở ô · Click ô số đã đủ cờ để mở nhanh · Chuột phải, nhấn giữ hoặc bật Cắm cờ',
    shortcuts: [
      { keys: 'Click / Chạm', desc: 'Mở ô hoặc mở nhanh quanh số' },
      { keys: 'Chuột phải / Giữ', desc: 'Cắm hoặc bỏ cờ' },
      { keys: 'R', desc: 'Chơi lại từ màn 1' },
    ],
  },
  {
    id: 'pairs',
    hash: '#pairs',
    title: 'Lật thẻ',
    icon: 'mi-style',
    tone: 'sky',
    tag: 'Trí nhớ',
    subtitle: 'Vượt màn từ 6 đến 18 cặp thẻ, chuỗi đúng cộng thưởng và giới hạn lượt sai',
    metricLabel: 'Điểm',
    recordMode: 'higher-is-better',
    formatMetric: fmtPoints,
    realTime: false,
    controlsHint: 'Click hoặc chạm để lật 2 thẻ ghép cặp · Ghép liên tiếp nhận thưởng combo và qua màn mới',
    shortcuts: [
      { keys: 'Click / Chạm', desc: 'Lật 2 thẻ để ghép cặp' },
      { keys: 'R', desc: 'Chơi lại từ màn 1' },
    ],
  },
]);

export function findGameByHash(hash) {
  const clean = String(hash || '').replace(/^#/, '').trim().toLowerCase();
  if (!clean) return null;
  return CATALOG.find((item) => item.id === clean) || null;
}

export function resolveGameFromHash(hash) {
  return findGameByHash(hash) || CATALOG[0];
}
