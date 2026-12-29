// Logic thuần tính toán Điện tử cho trang /lab/ (không phụ thuộc DOM để Node test import trực tiếp).

const E12_BASE = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];

/** @typedef {'black'|'brown'|'red'|'orange'|'yellow'|'green'|'blue'|'violet'|'grey'|'white'|'gold'|'silver'} BandColorKey */

export const RESISTOR_COLORS = Object.freeze({
  black: { key: 'black', label: 'Đen', short: 'Đen', hex: '#1c1b22', digit: 0, mult: 1, tol: null },
  brown: { key: 'brown', label: 'Nâu', short: 'Nâu', hex: '#7b4b2a', digit: 1, mult: 10, tol: 1 },
  red: { key: 'red', label: 'Đỏ', short: 'Đỏ', hex: '#e04f5f', digit: 2, mult: 100, tol: 2 },
  orange: { key: 'orange', label: 'Cam', short: 'Cam', hex: '#f08a3c', digit: 3, mult: 1000, tol: null },
  yellow: { key: 'yellow', label: 'Vàng', short: 'Vàng', hex: '#f4d35e', digit: 4, mult: 10000, tol: null },
  green: { key: 'green', label: 'Lục', short: 'Lục', hex: '#49b675', digit: 5, mult: 100000, tol: 0.5 },
  blue: { key: 'blue', label: 'Lam', short: 'Lam', hex: '#4f8df5', digit: 6, mult: 1000000, tol: 0.25 },
  violet: { key: 'violet', label: 'Tím', short: 'Tím', hex: '#9b6bf2', digit: 7, mult: 10000000, tol: 0.1 },
  grey: { key: 'grey', label: 'Xám', short: 'Xám', hex: '#8e95a2', digit: 8, mult: 100000000, tol: 0.05 },
  white: {
    key: 'white',
    label: 'Trắng',
    short: 'Trắng',
    hex: '#f4f5f7',
    digit: 9,
    mult: 1000000000,
    tol: null,
  },
  gold: { key: 'gold', label: 'Vàng kim', short: 'V.kim', hex: '#d4af37', digit: null, mult: 0.1, tol: 5 },
  silver: { key: 'silver', label: 'Bạc', short: 'Bạc', hex: '#b8c0cc', digit: null, mult: 0.01, tol: 10 },
});

const viFmt = (value, maxFrac = 2) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: maxFrac }).format(value);

/**
 * Định dạng trị số điện trở sang đơn vị Ω / kΩ / MΩ / GΩ.
 * @param {number} ohms
 * @returns {string}
 */
export function formatOhms(ohms) {
  if (!Number.isFinite(ohms) || ohms < 0) return '—';
  if (ohms >= 1e9) return `${viFmt(ohms / 1e9, 2)} GΩ`;
  if (ohms >= 1e6) return `${viFmt(ohms / 1e6, 2)} MΩ`;
  if (ohms >= 1e3) return `${viFmt(ohms / 1e3, 2)} kΩ`;
  if (ohms >= 10) return `${viFmt(ohms, 1)} Ω`;
  return `${viFmt(ohms, 2)} Ω`;
}

/**
 * Tìm giá trị chuẩn E12 gần nhất (hoặc lớn hơn gần nhất nếu mode = 'ceil').
 * @param {number} ohms
 * @param {'nearest'|'ceil'} [mode]
 * @returns {number}
 */
export function nearestE12(ohms, mode = 'nearest') {
  if (!Number.isFinite(ohms) || ohms <= 0) return 0;
  const exp = Math.floor(Math.log10(ohms)) - 1;
  /** @type {number[]} */
  const candidates = [];
  for (let e = exp - 1; e <= exp + 2; e++) {
    const scale = 10 ** e;
    for (const base of E12_BASE) {
      candidates.push(Number((base * scale).toPrecision(4)));
    }
  }
  candidates.sort((a, b) => a - b);

  if (mode === 'ceil') {
    for (const c of candidates) {
      if (c >= ohms * 0.9999) return c;
    }
    return candidates[candidates.length - 1];
  }

  let best = candidates[0];
  let bestDiff = Math.abs(best - ohms);
  for (const c of candidates) {
    const diff = Math.abs(c - ohms);
    if (diff < bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best;
}

/**
 * Tính trị số điện trở theo mã màu 4 hoặc 5 vạch.
 * @param {{
 *   bands: 4 | 5,
 *   d1: BandColorKey,
 *   d2: BandColorKey,
 *   d3?: BandColorKey,
 *   mult: BandColorKey,
 *   tol: BandColorKey,
 * }} input
 */
export function calcResistor({ bands, d1, d2, d3 = 'black', mult, tol }) {
  const c1 = RESISTOR_COLORS[d1];
  const c2 = RESISTOR_COLORS[d2];
  const c3 = RESISTOR_COLORS[d3];
  const cm = RESISTOR_COLORS[mult];
  const ct = RESISTOR_COLORS[tol];

  if (!c1 || c1.digit === null || !c2 || c2.digit === null || !cm || !ct || ct.tol === null) {
    return null;
  }
  if (bands === 5 && (!c3 || c3.digit === null)) {
    return null;
  }

  const sig = bands === 5 ? c1.digit * 100 + c2.digit * 10 + c3.digit : c1.digit * 10 + c2.digit;
  const ohms = Number((sig * cm.mult).toPrecision(8));
  const tolPct = ct.tol;
  const minOhms = ohms * (1 - tolPct / 100);
  const maxOhms = ohms * (1 + tolPct / 100);
  const e12 = nearestE12(ohms, 'nearest');

  return {
    ohms,
    formatted: formatOhms(ohms),
    tolPct,
    tolLabel: `±${viFmt(tolPct, 2)}%`,
    minOhms,
    maxOhms,
    minFormatted: formatOhms(minOhms),
    maxFormatted: formatOhms(maxOhms),
    nearestE12: e12,
    nearestE12Formatted: formatOhms(e12),
  };
}

/**
 * Tính điện trở hạn dòng cho LED (hỗ trợ nhiều LED nối tiếp).
 * @param {{ vcc: number, vf: number, ifMa: number, count?: number }} input
 */
export function calcLedResistor({ vcc, vf, ifMa, count = 1 }) {
  const n = Math.max(1, Math.round(Number(count) || 1));
  if (!Number.isFinite(vcc) || vcc <= 0) {
    return { ok: false, error: 'Nguồn điện áp (Vcc) phải lớn hơn 0 V.' };
  }
  if (!Number.isFinite(vf) || vf <= 0) {
    return { ok: false, error: 'Điện áp rơi trên LED (Vf) phải lớn hơn 0 V.' };
  }
  if (!Number.isFinite(ifMa) || ifMa <= 0) {
    return { ok: false, error: 'Dòng điện LED (If) phải lớn hơn 0 mA.' };
  }

  const totalVf = vf * n;
  const vDrop = vcc - totalVf;
  if (vDrop <= 0) {
    return {
      ok: false,
      error: `Nguồn ${viFmt(vcc, 2)} V không đủ cấp cho ${n} LED nối tiếp (cần lớn hơn ${viFmt(totalVf, 2)} V).`,
    };
  }

  const iAmps = ifMa / 1000;
  const exactOhms = vDrop / iAmps;
  const e12Ohms = nearestE12(exactOhms, 'ceil');
  const actualIfMa = (vDrop / e12Ohms) * 1000;
  const powerW = vDrop * (actualIfMa / 1000);

  let recommendedWattage = '1/4 W (0,25 W)';
  let warning = '';
  if (powerW > 0.5) {
    recommendedWattage = '1 W trở lên';
    warning = 'Công suất tiêu tán khá cao — cân nhắc điện trở công suất hoặc giảm số dòng.';
  } else if (powerW > 0.25) {
    recommendedWattage = '1/2 W (0,5 W)';
    warning = 'Vượt quá mức 1/4 W tiêu chuẩn — nên chọn điện trở 1/2 W cho an toàn.';
  } else if (powerW > 0.15) {
    warning = 'Gần ngưỡng an toàn của điện trở 1/4 W — ưu tiên loại 1/2 W nếu chạy liên tục.';
  }

  return {
    ok: true,
    error: '',
    count: n,
    vDrop,
    exactOhms,
    exactFormatted: formatOhms(exactOhms),
    e12Ohms,
    e12Formatted: formatOhms(e12Ohms),
    actualIfMa,
    actualIfFormatted: `${viFmt(actualIfMa, 1)} mA`,
    powerW,
    powerMwFormatted: `${viFmt(powerW * 1000, 1)} mW`,
    recommendedWattage,
    warning,
  };
}

/**
 * Tính điện áp ngõ ra của cầu chia áp không tải: Vout = Vin * R2 / (R1 + R2).
 * @param {{ vin: number, r1Ohms: number, r2Ohms: number }} input
 */
export function calcVoltageDivider({ vin, r1Ohms, r2Ohms }) {
  if (!Number.isFinite(vin) || vin <= 0) {
    return { ok: false, error: 'Điện áp vào (Vin) phải lớn hơn 0 V.' };
  }
  if (!Number.isFinite(r1Ohms) || r1Ohms <= 0 || !Number.isFinite(r2Ohms) || r2Ohms <= 0) {
    return { ok: false, error: 'Cả R1 và R2 phải lớn hơn 0 Ω.' };
  }

  const totalR = r1Ohms + r2Ohms;
  const ratio = r2Ohms / totalR;
  const vout = vin * ratio;
  const currentA = vin / totalR;
  const p1W = currentA * currentA * r1Ohms;
  const p2W = currentA * currentA * r2Ohms;

  return {
    ok: true,
    error: '',
    vout,
    voutFormatted: `${viFmt(vout, 3)} V`,
    ratio,
    ratioFormatted: `${viFmt(ratio * 100, 1)}%`,
    currentMa: currentA * 1000,
    currentFormatted:
      currentA >= 0.001 ? `${viFmt(currentA * 1000, 2)} mA` : `${viFmt(currentA * 1e6, 1)} µA`,
    p1W,
    p2W,
    pTotalMwFormatted: `${viFmt((p1W + p2W) * 1000, 2)} mW`,
  };
}
