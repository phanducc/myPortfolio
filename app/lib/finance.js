// Logic nghiệp vụ thuần túy cho /chitieu và /taisanvang (không phụ thuộc DOM, dùng được trực tiếp trong unit test).

import { addDays, isDay, num } from './format.js';

/* ===================== Chi tiêu & Tiết kiệm ===================== */

export function isValidEntry(r) {
  return Boolean(
    r && isDay(r.date) && Number.isFinite(r.cash) && Number.isFinite(r.bank) && r.cash >= 0 && r.bank >= 0,
  );
}

export function isValidSaving(s) {
  return Boolean(s && isDay(s.date) && Number.isFinite(s.value) && s.value >= 0);
}

export function isValidBackupSaving(x) {
  return Boolean(x && isDay(x.date) && Number.isFinite(x.savings) && x.savings >= 0 && x.cash === undefined);
}

export function sortEntries(list) {
  return list.filter(isValidEntry).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function sortSavings(list) {
  return list.filter(isValidSaving).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Số dư tiết kiệm tại một ngày: lấy mốc gần nhất có ngày áp dụng <= ngày đó; trước mốc đầu tiên là 0. */
export function savingsAt(sortedSavings, date) {
  let v = 0;
  for (let i = 0; i < sortedSavings.length; i++) {
    if (sortedSavings[i].date <= date) v = sortedSavings[i].value;
    else break;
  }
  return v;
}

/** Thêm tổng tài sản (đã gồm tiết kiệm từ ngày áp dụng) và chênh lệch so với lần nhập liền trước. */
export function enrichEntries(sortedEntries, sortedSavings) {
  return sortedEntries.map((r, i) => {
    const sav = savingsAt(sortedSavings, r.date);
    const total = r.cash + r.bank + sav;
    const prev = i > 0 ? sortedEntries[i - 1] : null;
    const prevTotal = prev ? prev.cash + prev.bank + savingsAt(sortedSavings, prev.date) : null;
    return {
      date: r.date,
      cash: r.cash,
      bank: r.bank,
      sav,
      total,
      diff: prevTotal !== null ? total - prevTotal : null,
      prevDate: prev ? prev.date : null,
      gap: prev ? prev.date !== addDays(r.date, -1) : false,
    };
  });
}

/** Thu = phần tăng, chi = phần giảm của tổng tiền so với lần nhập trước; gộp theo ngày và theo tháng. */
export function computeFlows(enrichedList) {
  const byDay = {};
  const byMonth = {};
  for (const r of enrichedList) {
    if (r.diff === null) continue;
    const thu = Math.max(r.diff, 0);
    const chi = Math.max(-r.diff, 0);
    const m = r.date.slice(0, 7);
    byDay[r.date] = { thu, chi };
    if (!byMonth[m]) byMonth[m] = { thu: 0, chi: 0 };
    const o = byMonth[m];
    o.thu += thu;
    o.chi += chi;
  }
  return { byDay, byMonth };
}

/* ===================== Tài sản vàng ===================== */

export const round3 = (n) => Math.round(n * 1000) / 1000;

export function isValidLot(l) {
  return Boolean(
    l &&
      typeof l.id === 'string' &&
      isDay(l.date) &&
      Number.isFinite(l.chi) &&
      l.chi > 0 &&
      Number.isFinite(l.price) &&
      l.price > 0,
  );
}

export function sortLots(list) {
  return list
    .filter(isValidLot)
    .sort((a, b) =>
      a.date === b.date ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.date < b.date ? -1 : 1,
    );
}

export const lotCost = (l) => Math.round(l.chi * l.price);

export function computeLotTotals(list) {
  let chi = 0;
  let spent = 0;
  for (const l of list) {
    chi += l.chi;
    spent += lotCost(l);
  }
  chi = round3(chi);
  return { chi, cost: spent, avg: chi > 0 ? spent / chi : 0 };
}

export function collectMonths(items) {
  const months = new Set();
  for (const it of items) months.add(it.date.slice(0, 7));
  return Array.from(months).sort().reverse();
}

export function computeMonthStats(list) {
  const byMonth = {};
  for (const l of list) {
    const m = l.date.slice(0, 7);
    if (!byMonth[m]) byMonth[m] = { chi: 0, cost: 0, count: 0 };
    const o = byMonth[m];
    o.chi = round3(o.chi + l.chi);
    o.cost += lotCost(l);
    o.count++;
  }
  return byMonth;
}

/** 12,5 chỉ -> "1 lượng 2,5 chỉ" */
export function luongChi(chi) {
  const l = Math.floor(chi / 10);
  const c = round3(chi - l * 10);
  if (!l) return '';
  return `${l} lượng${c ? ` ${num(c, 3)} chỉ` : ''}`;
}

/** Tính giá trị hiện tại và lãi/lỗ cho một lần mua vàng (tránh chia cho 0). */
export function computeLotPL(lot, buyPricePerChi) {
  const cost = lotCost(lot);
  const value = Math.round(lot.chi * buyPricePerChi);
  const pl = value - cost;
  const pct = cost > 0 ? (pl / cost) * 100 : 0;
  return { cost, value, pl, pct };
}
