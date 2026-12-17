import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectMonths,
  computeFlows,
  computeLotPL,
  computeLotTotals,
  computeMonthStats,
  enrichEntries,
  isValidBackupSaving,
  isValidEntry,
  isValidLot,
  isValidSaving,
  lotCost,
  luongChi,
  round3,
  savingsAt,
  sortEntries,
  sortLots,
  sortSavings,
} from '../app/lib/finance.js';
import {
  addDays,
  dayMs,
  daysInMonth,
  esc,
  fmtDay,
  formatMoneyValue,
  isDay,
  monthLabel,
  msToDay,
  parseDecimal,
  parseMoney,
  pct,
  signed,
  vnd,
} from '../app/lib/format.js';

test('định dạng số, phần trăm, HTML escape và đọc input tiền/thập phân', () => {
  assert.equal(vnd(1234567.6), '1.234.568');
  assert.equal(signed(50000), '+50.000');
  assert.equal(signed(-50000), '−50.000');
  assert.equal(signed(0), '0');

  assert.equal(pct(12.34), '+12,3%');
  assert.equal(pct(-2.56), '−2,6%');
  assert.equal(pct(0), '0,0%');

  assert.equal(esc('<script>"a"&\'b\''), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;');
  assert.equal(parseMoney('1.500.000 đ'), 1500000);
  assert.ok(Number.isNaN(parseMoney('abc')));

  assert.equal(parseDecimal('0,5'), 0.5);
  assert.equal(parseDecimal('1.25'), 1.25);
  assert.ok(Number.isNaN(parseDecimal('')));
  assert.ok(Number.isNaN(parseDecimal('1.2.3')));
});

test('xử lý ngày tháng theo lịch UTC/VN gồm năm nhuận', () => {
  assert.equal(isDay('2024-02-29'), true);
  assert.equal(isDay('2025-02-29'), false);
  assert.equal(isDay('2026-04-31'), false);
  assert.equal(isDay('2026/05/01'), false);

  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addDays('2024-02-29', 1), '2024-03-01');
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');

  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2025, 2), 28);
  assert.equal(fmtDay('2026-05-09'), '09/05/2026');
  assert.equal(monthLabel('2026-05'), 'Tháng 5/2026');
  assert.equal(msToDay(dayMs('2026-12-17')), '2026-12-17');
});

test('formatMoneyValue định dạng dấu chấm và giữ con trỏ chính xác khi sửa giữa chuỗi', () => {
  assert.deepEqual(formatMoneyValue(''), { value: '', cursor: 0 });
  assert.deepEqual(formatMoneyValue('abc', 2), { value: '', cursor: 0 });
  assert.deepEqual(formatMoneyValue('1234567', 7), { value: '1.234.567', cursor: 9 });

  // Số 0 ở đầu bị bỏ đi không làm lệch vị trí con trỏ
  assert.deepEqual(formatMoneyValue('00500', 5), { value: '500', cursor: 3 });
  assert.deepEqual(formatMoneyValue('00500', 1), { value: '500', cursor: 0 });

  // Chèn chữ số '5' sau '1.' trong '1.000.000' -> con trỏ phải đứng ngay sau '5'
  const inserted = formatMoneyValue('1.5000.000', 3);
  assert.deepEqual(inserted, { value: '15.000.000', cursor: 2 });

  // Xoá bớt một số '0' ở nhóm giữa -> con trỏ giữ đúng sau chữ số thứ 3 ('3', sau '1.23')
  const edited = formatMoneyValue('12.30.000', 4);
  assert.deepEqual(edited, { value: '1.230.000', cursor: 4 });
});

test('nghiệp vụ /chitieu: lọc bản ghi, tính tiết kiệm tại ngày và dòng thu/chi', () => {
  assert.equal(isValidEntry({ date: '2026-05-01', cash: 100, bank: 200 }), true);
  assert.equal(isValidEntry({ date: '2026-02-29', cash: 100, bank: 200 }), false);
  assert.equal(isValidSaving({ date: '2026-05-01', value: 0 }), true);
  assert.equal(isValidBackupSaving({ date: '2026-05-01', savings: 1000 }), true);
  assert.equal(isValidBackupSaving({ date: '2026-05-01', savings: 1000, cash: 0 }), false);

  const entries = sortEntries([
    { date: '2026-05-03', cash: 100, bank: 400 },
    { date: '2026-05-01', cash: 200, bank: 300 },
    { date: '2026-05-02', cash: 250, bank: 350 },
    { date: 'bad', cash: 1, bank: 1 },
  ]);
  const savings = sortSavings([
    { date: '2026-05-10', value: 1000 },
    { date: '2026-05-02', value: 500 },
  ]);

  assert.equal(savingsAt(savings, '2026-05-01'), 0);
  assert.equal(savingsAt(savings, '2026-05-02'), 500);
  assert.equal(savingsAt(savings, '2026-05-03'), 500);

  const enriched = enrichEntries(entries, savings);
  assert.equal(enriched.length, 3);
  assert.deepEqual(
    enriched.map((r) => [r.date, r.total, r.diff, r.gap]),
    [
      ['2026-05-01', 500, null, false],
      ['2026-05-02', 1100, 600, false],
      ['2026-05-03', 1000, -100, false],
    ],
  );

  // Kiểm tra gap = true khi bỏ qua ngày
  const gapped = enrichEntries(
    [
      { date: '2026-05-01', cash: 100, bank: 0 },
      { date: '2026-05-04', cash: 200, bank: 0 },
    ],
    [],
  );
  assert.equal(gapped[1].gap, true);

  const flows = computeFlows(enriched);
  assert.deepEqual(flows.byDay['2026-05-02'], { thu: 600, chi: 0 });
  assert.deepEqual(flows.byDay['2026-05-03'], { thu: 0, chi: 100 });
  assert.deepEqual(flows.byMonth['2026-05'], { thu: 600, chi: 100 });
});

test('nghiệp vụ /taisanvang: tổng chỉ vàng, luongChi, lãi lỗ và thống kê tháng', () => {
  assert.equal(round3(0.1 + 0.2), 0.3);
  assert.equal(isValidLot({ id: 'a', date: '2026-05-01', chi: 1.5, price: 8500000 }), true);
  assert.equal(isValidLot({ id: 'b', date: '2026-05-01', chi: 0, price: 8500000 }), false);

  const lots = sortLots([
    { id: '2', date: '2026-05-10', chi: 1.2, price: 9000000 },
    { id: '1', date: '2026-04-15', chi: 0.8, price: 8000000 },
  ]);
  assert.equal(lotCost(lots[0]), 6400000);
  assert.deepEqual(computeLotTotals([]), { chi: 0, cost: 0, avg: 0 });

  const totals = computeLotTotals(lots);
  assert.equal(totals.chi, 2);
  assert.equal(totals.cost, 17200000);
  assert.equal(totals.avg, 8600000);

  assert.deepEqual(collectMonths(lots), ['2026-05', '2026-04']);
  const byMonth = computeMonthStats(lots);
  assert.deepEqual(byMonth['2026-04'], { chi: 0.8, cost: 6400000, count: 1 });
  assert.deepEqual(byMonth['2026-05'], { chi: 1.2, cost: 10800000, count: 1 });

  assert.equal(luongChi(5), '');
  assert.equal(luongChi(10), '1 lượng');
  assert.equal(luongChi(12.5), '1 lượng 2,5 chỉ');

  const profit = computeLotPL({ chi: 1.5, price: 8000000 }, 9000000);
  assert.deepEqual(profit, { cost: 12000000, value: 13500000, pl: 1500000, pct: 12.5 });
  assert.deepEqual(computeLotPL({ chi: 1, price: 0 }, 1000), { cost: 0, value: 1000, pl: 1000, pct: 0 });
});
