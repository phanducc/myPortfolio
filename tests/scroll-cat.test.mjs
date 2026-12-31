import assert from 'node:assert/strict';
import test from 'node:test';
import { computeScrollCatMetrics } from '../app/lib/scroll-cat.js';

test('computeScrollCatMetrics kẹp tỷ lệ cuộn 0..1 và giữ vị trí trong biên an toàn', () => {
  const top = computeScrollCatMetrics({ scrollY: -50, maxScroll: 1000, viewportWidth: 1280 });
  assert.equal(top.ratio, 0);
  assert.ok(top.catX > 0 && top.catX < 1280);
  assert.ok(top.yarnX >= 16 && top.yarnX <= 1264);

  const bot = computeScrollCatMetrics({ scrollY: 1600, maxScroll: 1000, viewportWidth: 1280 });
  assert.equal(bot.ratio, 1);
  assert.ok(bot.catX > top.catX);
  assert.ok(bot.catX < 1280);

  const mob = computeScrollCatMetrics({
    scrollY: 1000,
    maxScroll: 1000,
    viewportWidth: 320,
    isMobile: true,
  });
  assert.equal(mob.scale, 0.8);
  assert.ok(mob.catX > 0 && mob.catX < 320);
  assert.ok(mob.yarnX >= 16 && mob.yarnX <= 304);
});

test('dây len Bézier căng hơn khi kéo nhanh và chùng xuống khi dừng', () => {
  const idle = computeScrollCatMetrics({
    scrollY: 500,
    maxScroll: 1000,
    viewportWidth: 1280,
    velocity: 0,
  });
  const fast = computeScrollCatMetrics({
    scrollY: 500,
    maxScroll: 1000,
    viewportWidth: 1280,
    velocity: 30,
  });

  assert.equal(idle.tension, 0);
  assert.equal(fast.tension, 1);
  assert.equal(idle.tiltDeg, 0);
  assert.ok(fast.tiltDeg > 0 && fast.tiltDeg <= 11);

  const matchIdle = idle.pathD.match(/Q\s+[\d.-]+\s+([\d.-]+)/);
  const matchFast = fast.pathD.match(/Q\s+[\d.-]+\s+([\d.-]+)/);
  assert.ok(matchIdle && matchFast, 'pathD phải chứa điểm điều khiển Q hợp lệ');
  assert.ok(
    Number(matchIdle[1]) > Number(matchFast[1]),
    'Điểm điều khiển khi dừng phải võng thấp hơn khi kéo căng',
  );
});

test('hướng quay và góc nghiêng đảo dấu khi cuộn ngược lên', () => {
  const up = computeScrollCatMetrics({
    scrollY: 400,
    maxScroll: 1000,
    viewportWidth: 1280,
    velocity: -18,
  });
  assert.equal(up.dir, -1);
  assert.ok(up.tiltDeg < 0 && up.tiltDeg >= -11);
  assert.ok(up.yarnX > up.catX, 'Khi cuộn ngược lên, cuộn len đi phía bên phải con mèo');
});
