/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

const nf = new Intl.NumberFormat('vi-VN');

export const MORPHE_PALETTE = Object.freeze({
  brandTeal: '#1DB5A4',
  brandBlue: '#3B74E8',
  goldRecord: '#EDC22E',
});

export const BLOCKS_COLS = 11;
export const BLOCKS_ROWS = 18;
export const BLOCKS_ASPECT_RATIO = BLOCKS_COLS / BLOCKS_ROWS;

export function formatIntegerScore(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return nf.format(Math.round(value));
}

export function isBetterRecord(candidate, currentRecord, mode = 'higher-is-better') {
  if (candidate === null || candidate === undefined || Number.isNaN(candidate)) return false;
  if (mode === 'lower-is-better') {
    if (candidate <= 0) return false;
    return currentRecord === null || currentRecord === undefined || currentRecord <= 0 || candidate < currentRecord;
  }
  return candidate > (currentRecord || 0);
}

export function bestRecordOf(candidate, currentRecord, mode = 'higher-is-better') {
  if (mode === 'lower-is-better') {
    const hasRec = currentRecord !== null && currentRecord !== undefined && currentRecord > 0;
    const hasCand = candidate !== null && candidate !== undefined && candidate > 0;
    if (!hasRec) return hasCand ? candidate : 0;
    if (!hasCand) return currentRecord;
    return Math.min(currentRecord, candidate);
  }
  return Math.max(currentRecord || 0, candidate || 0);
}

/**
 * Cấu hình 8 mini-game theo MiniGameConfig.kt của Morphe Manager.
 * Tất cả 8 game trong bản gốc đều tính điểm tích luỹ (higher-is-better),
 * đồng thời giữ sẵn cấu trúc recordMode để hỗ trợ cả lower-is-better.
 */
export const GAMES = Object.freeze([
  {
    id: '2048',
    hash: '#2048',
    title: '2048',
    subtitle: 'Trượt và ghép các ô số giống nhau để đạt 2048',
    icon: 'grid_4x4',
    iconClass: 'mi-grid-4x4',
    accent: '#F59563',
    aspectRatio: 1,
    realTime: false,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Phím mũi tên hoặc WASD để trượt · Vuốt trên màn hình cảm ứng',
  },
  {
    id: 'flappy',
    hash: '#flappy',
    title: 'Flappy',
    subtitle: 'Chạm nhịp nhàng để bay qua các khe ống',
    icon: 'air',
    iconClass: 'mi-air',
    accent: '#73C02A',
    aspectRatio: 1,
    realTime: true,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Space, mũi tên Lên, click hoặc chạm để bay · P để tạm dừng',
  },
  {
    id: 'snake',
    hash: '#snake',
    title: 'Snake',
    subtitle: 'Điều khiển rắn ăn mồi, tránh đụng tường và đuôi',
    icon: 'gesture',
    iconClass: 'mi-gesture',
    accent: MORPHE_PALETTE.brandTeal,
    aspectRatio: 1,
    realTime: true,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Phím mũi tên hoặc WASD để đổi hướng · Vuốt trên màn hình · P để tạm dừng',
  },
  {
    id: 'dino',
    hash: '#dino',
    title: 'Dino',
    subtitle: 'Chạy sa mạc và nhảy qua xương rồng',
    icon: 'directions_run',
    iconClass: 'mi-directions-run',
    accent: '#C8B060',
    aspectRatio: 1,
    realTime: true,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Space, mũi tên Lên, click hoặc chạm để nhảy · Mũi tên Xuống rơi nhanh · P tạm dừng',
  },
  {
    id: 'blocks',
    hash: '#blocks',
    title: 'Blocks',
    subtitle: 'Xếp các khối rơi lấp đầy hàng ngang để ghi điểm',
    icon: 'dashboard',
    iconClass: 'mi-dashboard',
    accent: '#7E57C2',
    aspectRatio: BLOCKS_ASPECT_RATIO,
    realTime: true,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: '←/→ (A/D) di chuyển · ↑/X xoay · ↓/S rơi nhanh · Space thả thẳng · Chạm xoay, vuốt di chuyển/thả',
  },
  {
    id: 'bricks',
    hash: '#bricks',
    title: 'Bricks',
    subtitle: 'Di chuyển thanh đỡ nảy bóng phá sạch tường gạch',
    icon: 'sports_tennis',
    iconClass: 'mi-sports-tennis',
    accent: '#EF5350',
    aspectRatio: 1,
    realTime: true,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Kéo chuột/chạm hoặc ←/→ (A/D) di chuyển thanh đỡ · Click/Space phóng bóng · P tạm dừng',
  },
  {
    id: 'miner',
    hash: '#miner',
    title: 'Miner',
    subtitle: 'Dò mìn an toàn, mở hết các ô không có mìn',
    icon: 'flag',
    iconClass: 'mi-flag',
    accent: '#64B5F6',
    aspectRatio: 1,
    realTime: false,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Click/chạm mở ô · Chuột phải, nhấn giữ hoặc bật chế độ Cắm cờ để đánh dấu mìn',
  },
  {
    id: 'pairs',
    hash: '#pairs',
    title: 'Pairs',
    subtitle: 'Lật thẻ ghi nhớ và ghép cặp biểu tượng giống nhau',
    icon: 'style',
    iconClass: 'mi-style',
    accent: MORPHE_PALETTE.brandBlue,
    aspectRatio: 1,
    realTime: false,
    recordMode: 'higher-is-better',
    formatScore: formatIntegerScore,
    controlsHint: 'Click hoặc chạm để lật 2 thẻ tìm cặp giống nhau · Khớp thẻ hồi lại 1 lượt sai',
  },
]);

export const DEFAULT_GAME_ID = GAMES[0].id;

export function getGameById(id) {
  return GAMES.find((g) => g.id === id) || null;
}

export function getGameFromHash(hash) {
  const clean = String(hash || '').replace(/^#/, '').trim().toLowerCase();
  return getGameById(clean) || GAMES[0];
}

/**
 * Port từ lớp GameScore trong MiniGameConfig.kt.
 * Giữ điểm vòng hiện tại, kỷ lục đã lưu và kỷ lục mốc đầu vòng.
 */
export function createScoreTracker(game, initialHigh, onSave) {
  let value = 0;
  let high = Number.isFinite(initialHigh) && initialHigh > 0 ? initialHigh : 0;
  let roundStartHigh = high;
  const mode = game.recordMode || 'higher-is-better';

  return {
    get value() {
      return value;
    },
    set value(v) {
      value = Number.isFinite(v) ? v : 0;
    },
    get high() {
      return high;
    },
    get best() {
      return bestRecordOf(value, high, mode);
    },
    get isNewRecord() {
      return isBetterRecord(value, roundStartHigh, mode);
    },
    commit() {
      if (isBetterRecord(value, high, mode)) {
        high = value;
        if (onSave) onSave(high);
      }
    },
    reset() {
      this.commit();
      value = 0;
      roundStartHigh = high;
    },
  };
}
