import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.js';

function createCtx() {
  const pending = [];
  return {
    waitUntil(p) {
      pending.push(Promise.resolve(p));
    },
    async flush() {
      await Promise.all(pending);
    },
  };
}

function createEnv({ allowRateLimit = true, throwLimiter = false } = {}) {
  return {
    SJC_RATE_LIMITER: {
      async limit() {
        if (throwLimiter) throw new Error('limiter unavailable');
        return { success: allowRateLimit };
      },
    },
    ASSETS: {
      async fetch(req) {
        return new Response(`asset:${new URL(req.url).pathname}`, { status: 200 });
      },
    },
  };
}

function mockSjcFetch() {
  return async (url, init) => {
    if (!String(url).includes('sjc.com.vn')) throw new Error(`Unexpected fetch: ${url}`);
    const method = new URLSearchParams(init.body).get('method');
    if (method === 'GetCurrentGoldPrices') {
      return new Response(
        JSON.stringify({
          success: true,
          latestDate: '17/12/2026 10:00',
          data: [
            { Id: 49, TypeName: 'Nhẫn SJC', BranchName: 'HCM', BuyValue: 84000000, SellValue: 85500000 },
            {
              Id: 188,
              TypeName: 'SJC 1L',
              BranchName: 'Miền Trung',
              BuyValue: 84200000,
              SellValue: 86200000,
            },
          ],
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        success: true,
        data: [
          {
            Id: 188,
            TypeName: 'SJC 1L',
            BranchName: 'Miền Trung',
            BuyValue: 84100000,
            SellValue: 86100000,
            GroupDate: '/Date(1795224226970)/',
          },
        ],
      }),
      { status: 200 },
    );
  };
}

test('worker trả 200, 400 (tham số sai), 404, 405 và body rỗng cho HEAD', async (t) => {
  const realFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  globalThis.fetch = mockSjcFetch();

  const ctx = createCtx();
  const env = createEnv();

  // Loại trùng ids=49,49 -> chỉ 1 item
  const okRes = await worker.fetch(new Request('https://phanduc.eu.org/api/sjc/current?ids=49,49'), env, ctx);
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('x-ratelimit-limit'), '30');
  assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff');
  const okJson = await okRes.json();
  assert.equal(okJson.items.length, 1);
  assert.equal(okJson.items[0].id, 49);

  // HEAD phải trả body rỗng
  const headRes = await worker.fetch(
    new Request('https://phanduc.eu.org/api/sjc/current?ids=49', { method: 'HEAD' }),
    env,
    ctx,
  );
  assert.equal(headRes.status, 200);
  assert.equal(await headRes.text(), '');

  // Danh sách ids chứa mã không hợp lệ -> 400 (không âm thầm lọc bỏ)
  for (const url of [
    'https://phanduc.eu.org/api/sjc/current?ids=49,999',
    'https://phanduc.eu.org/api/sjc/current?ids=',
    'https://phanduc.eu.org/api/sjc/history?id=abc',
    'https://phanduc.eu.org/api/sjc/history?id=0',
    'https://phanduc.eu.org/api/sjc/history?id=188&days=-5',
  ]) {
    const badRes = await worker.fetch(new Request(url), env, ctx);
    assert.equal(badRes.status, 400, `Mong đợi 400 cho ${url}`);
  }

  const histRes = await worker.fetch(
    new Request('https://phanduc.eu.org/api/sjc/history?id=188&days=14'),
    env,
    ctx,
  );
  assert.equal(histRes.status, 200);
  const histJson = await histRes.json();
  assert.equal(histJson.id, 188);
  assert.equal(histJson.points.length, 1);

  const postRes = await worker.fetch(
    new Request('https://phanduc.eu.org/api/sjc/current', { method: 'POST' }),
    env,
    ctx,
  );
  assert.equal(postRes.status, 405);
  assert.equal(postRes.headers.get('allow'), 'GET, HEAD');

  const notFoundRes = await worker.fetch(new Request('https://phanduc.eu.org/api/unknown'), env, ctx);
  assert.equal(notFoundRes.status, 404);

  const assetRes = await worker.fetch(new Request('https://phanduc.eu.org/games/'), env, ctx);
  assert.equal(assetRes.status, 200);
  assert.equal(await assetRes.text(), 'asset:/games/');

  await ctx.flush();
});

test('worker trả 429 khi vượt hạn mức và trả 500 JSON khi có lỗi nội bộ bất ngờ', async () => {
  const ctx = createCtx();

  const limitedRes = await worker.fetch(
    new Request('https://phanduc.eu.org/api/sjc/current'),
    createEnv({ allowRateLimit: false }),
    ctx,
  );
  assert.equal(limitedRes.status, 429);
  assert.equal(limitedRes.headers.get('x-ratelimit-remaining'), '0');
  assert.ok(Number(limitedRes.headers.get('retry-after')) >= 1);
  const limitedJson = await limitedRes.json();
  assert.ok(limitedJson.error.length > 0);

  const errRes = await worker.fetch(
    new Request('https://phanduc.eu.org/api/sjc/current'),
    createEnv({ throwLimiter: true }),
    ctx,
  );
  assert.equal(errRes.status, 500);
  const errJson = await errRes.json();
  assert.ok(errJson.error.length > 0);
});
