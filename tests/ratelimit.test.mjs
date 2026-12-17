import assert from 'node:assert/strict';
import test from 'node:test';
import { checkRateLimit } from '../functions/_lib/ratelimit.js';

test('checkRateLimit sử dụng env.SJC_RATE_LIMITER binding khi có sẵn', async () => {
  const seenKeys = [];
  const envOk = {
    SJC_RATE_LIMITER: {
      async limit({ key }) {
        seenKeys.push(key);
        return { success: true };
      },
    },
  };
  const req = new Request('https://phanduc.eu.org/api/sjc/current', {
    headers: { 'cf-connecting-ip': '203.0.113.7' },
  });

  const okRes = await checkRateLimit(req, { env: envOk, bucket: 'sjc', limit: 30, windowSec: 60 });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.limit, 30);
  assert.equal(okRes.remaining, null);
  assert.equal(okRes.resetSec, 60);
  assert.deepEqual(seenKeys, ['sjc:203_0_113_7']);

  const envBlocked = {
    SJC_RATE_LIMITER: {
      async limit() {
        return { success: false };
      },
    },
  };
  const blockedRes = await checkRateLimit(req, { env: envBlocked, bucket: 'sjc', limit: 30, windowSec: 60 });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.remaining, 0);
});

test('checkRateLimit fallback bộ nhớ đếm chính xác hạn mức và bỏ qua x-forwarded-for khi trustProxy=false', async () => {
  const reqA = new Request('https://phanduc.eu.org/api/sjc/current', {
    headers: { 'x-forwarded-for': '198.51.100.1' },
  });
  const reqB = new Request('https://phanduc.eu.org/api/sjc/current', {
    headers: { 'x-forwarded-for': '198.51.100.2' },
  });

  // trustProxy = true: phân biệt IP theo XFF
  const r1 = await checkRateLimit(reqA, { bucket: 'unit-xff-1', limit: 2, windowSec: 60, trustProxy: true });
  const r2 = await checkRateLimit(reqA, { bucket: 'unit-xff-1', limit: 2, windowSec: 60, trustProxy: true });
  const r3 = await checkRateLimit(reqA, { bucket: 'unit-xff-1', limit: 2, windowSec: 60, trustProxy: true });
  const rB = await checkRateLimit(reqB, { bucket: 'unit-xff-1', limit: 2, windowSec: 60, trustProxy: true });

  assert.deepEqual({ ok: r1.ok, remaining: r1.remaining }, { ok: true, remaining: 1 });
  assert.deepEqual({ ok: r2.ok, remaining: r2.remaining }, { ok: true, remaining: 0 });
  assert.deepEqual({ ok: r3.ok, remaining: r3.remaining }, { ok: false, remaining: 0 });
  assert.ok(r3.resetSec >= 1 && r3.resetSec <= 60);
  assert.deepEqual({ ok: rB.ok, remaining: rB.remaining }, { ok: true, remaining: 1 });

  // trustProxy = false: bỏ qua XFF, gom về 'anonymous'
  const u1 = await checkRateLimit(reqA, {
    bucket: 'unit-no-proxy',
    limit: 1,
    windowSec: 60,
    trustProxy: false,
  });
  const u2 = await checkRateLimit(reqB, {
    bucket: 'unit-no-proxy',
    limit: 1,
    windowSec: 60,
    trustProxy: false,
  });
  assert.equal(u1.ok, true);
  assert.equal(u2.ok, false);
});
