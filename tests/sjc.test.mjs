import assert from 'node:assert/strict';
import test from 'node:test';
import { cached, getCurrent, getHistory, parseNetDate, snapDays, vnDate } from '../functions/_lib/sjc.js';

test('snapDays chọn mức nhỏ nhất >= số ngày yêu cầu và giới hạn tối đa 90', () => {
  assert.equal(snapDays(1), 7);
  assert.equal(snapDays(7), 7);
  assert.equal(snapDays(8), 30);
  assert.equal(snapDays(30), 30);
  assert.equal(snapDays(31), 90);
  assert.equal(snapDays(90), 90);
  assert.equal(snapDays(365), 90);
});

test('parseNetDate xử lý đúng chuỗi hợp lệ, số âm và dữ liệu lỗi', () => {
  assert.equal(parseNetDate('/Date(1795224226970)/'), 1795224226970);
  assert.equal(parseNetDate('/Date(-12345)/'), -12345);
  assert.ok(Number.isNaN(parseNetDate(null)));
  assert.ok(Number.isNaN(parseNetDate('')));
  assert.ok(Number.isNaN(parseNetDate('invalid-date')));
});

test('vnDate định dạng ngày dd/MM/yyyy theo múi giờ Việt Nam', () => {
  // 2026-01-01 20:00 UTC -> 03:00 ngày 02/01/2026 ở Asia/Ho_Chi_Minh
  const d = new Date(Date.UTC(2026, 0, 1, 20, 0, 0));
  assert.equal(vnDate(d), '02/01/2026');
});

test('getCurrent lọc bỏ dòng lỗi/thiếu số và làm tròn giá nguyên', async (t) => {
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        latestDate: '17/12/2026 09:00',
        data: [
          { Id: 49, TypeName: 'Nhẫn SJC', BranchName: 'HCM', BuyValue: 84000000.4, SellValue: 85500000.6 },
          { Id: null, TypeName: 'Lỗi ID', BranchName: 'HCM', BuyValue: 1, SellValue: 2 },
          { Id: 188, TypeName: 'SJC 1L', BranchName: 'Miền Trung', BuyValue: '', SellValue: 86000000 },
          { Id: 188, TypeName: 'SJC 1L', BranchName: 'Miền Trung', BuyValue: 84200000, SellValue: 86200000 },
        ],
      }),
      { status: 200 },
    );

  const res = await getCurrent();
  assert.equal(res.updatedAt, '17/12/2026 09:00');
  assert.equal(res.items.length, 2);
  assert.deepEqual(res.items[0], {
    id: 49,
    name: 'Nhẫn SJC',
    branch: 'HCM',
    buy: 84000000,
    sell: 85500001,
  });
  assert.equal(res.items[1].id, 188);
});

test('getHistory lọc điểm lỗi, sắp xếp tăng dần và xử lý HTTP 403 / non-JSON / success=false', async (t) => {
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: true,
        data: [
          {
            TypeName: 'SJC 1L',
            BranchName: 'Miền Trung',
            GroupDate: '/Date(2000)/',
            BuyValue: 82000000,
            SellValue: 84000000,
          },
          {
            TypeName: 'SJC 1L',
            BranchName: 'Miền Trung',
            GroupDate: 'bad',
            BuyValue: 81000000,
            SellValue: 83000000,
          },
          {
            TypeName: 'SJC 1L',
            BranchName: 'Miền Trung',
            GroupDate: '/Date(1000)/',
            BuyValue: 81500000,
            SellValue: 83500000,
          },
        ],
      }),
      { status: 200 },
    );

  const hist = await getHistory(188, 30);
  assert.equal(hist.id, 188);
  assert.deepEqual(hist.points, [
    { t: 1000, buy: 81500000, sell: 83500000 },
    { t: 2000, buy: 82000000, sell: 84000000 },
  ]);

  globalThis.fetch = async () => new Response('Forbidden', { status: 403 });
  await assert.rejects(() => getHistory(188, 7), /HTTP 403/);

  globalThis.fetch = async () =>
    new Response('<html>error</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  await assert.rejects(() => getCurrent(), /không trả về JSON/i);

  globalThis.fetch = async () => new Response(JSON.stringify({ success: false }), { status: 200 });
  await assert.rejects(() => getCurrent(), /success=false/);
});

test('cached xử lý hit, fallback stale khi upstream lỗi và ném lỗi khi chưa có stale', async () => {
  let calls = 0;
  const miss = await cached({}, 'unit-cache-ok', 60, async () => {
    calls++;
    return { price: 100 };
  });
  assert.deepEqual(miss, { value: { price: 100 }, stale: false });
  assert.equal(calls, 1);

  const hit = await cached({}, 'unit-cache-ok', 60, async () => {
    calls++;
    return { price: 200 };
  });
  assert.deepEqual(hit, { value: { price: 100 }, stale: false });
  assert.equal(calls, 1);

  await cached({}, 'unit-cache-stale', 0, async () => ({ price: 555 }));
  const stale = await cached({}, 'unit-cache-stale', 60, async () => {
    throw new Error('upstream down');
  });
  assert.deepEqual(stale, { value: { price: 555 }, stale: true });

  await assert.rejects(
    () =>
      cached({}, 'unit-cache-never', 60, async () => {
        throw new Error('fatal');
      }),
    /fatal/,
  );
});
