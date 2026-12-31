import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBannerPullMetrics } from '../app/lib/scroll-cat.js';

test('computeBannerPullMetrics bám đúng mép thẻ khi kéo từ trái sang phải (side = 1)', () => {
  const m = computeBannerPullMetrics({
    cardRect: { left: 40, right: 640, top: 320, bottom: 580 },
    viewportWidth: 1280,
    viewportHeight: 800,
    side: 1,
    progress: 0.5,
    velocity: 10,
    isMobile: false,
  });

  assert.equal(m.dir, 1);
  assert.equal(m.anchorX, 636);
  assert.ok(m.catX > m.anchorX, 'Mèo phải đứng bên phải thẻ khi kéo sang phải');
  assert.ok(m.yarnX > m.catX, 'Cuộn len phải nằm phía bên phải tay mèo');
  assert.ok(m.tiltDeg > 0 && m.tiltDeg <= 10);
  assert.equal(m.opacity, 1);
  assert.match(m.pathD, /^M\s.+L\s.+L\s.+Q\s.+/);
});

test('computeBannerPullMetrics bám đúng mép thẻ khi kéo từ phải sang trái (side = -1)', () => {
  const m = computeBannerPullMetrics({
    cardRect: { left: 420, right: 1120, top: 300, bottom: 560 },
    viewportWidth: 1280,
    viewportHeight: 800,
    side: -1,
    progress: 0.5,
    velocity: -12,
    isMobile: false,
  });

  assert.equal(m.dir, -1);
  assert.equal(m.anchorX, 424);
  assert.ok(m.catX < m.anchorX, 'Mèo phải đứng bên trái thẻ khi kéo sang trái');
  assert.ok(m.yarnX < m.catX, 'Cuộn len phải nằm phía bên trái tay mèo');
  assert.ok(m.tiltDeg < 0 && m.tiltDeg >= -10);
});

test('dây len Bézier căng hơn khi kéo nhanh và giữ an toàn trong biên 320px', () => {
  const idle = computeBannerPullMetrics({
    cardRect: { left: 20, right: 260, top: 300, bottom: 500 },
    viewportWidth: 320,
    viewportHeight: 568,
    side: 1,
    progress: 0.5,
    velocity: 0,
    isMobile: true,
  });
  const fast = computeBannerPullMetrics({
    cardRect: { left: 20, right: 260, top: 300, bottom: 500 },
    viewportWidth: 320,
    viewportHeight: 568,
    side: 1,
    progress: 0.5,
    velocity: 24,
    isMobile: true,
  });

  assert.ok(idle.catX > 0 && idle.catX < 320);
  assert.ok(idle.yarnX >= 16 && idle.yarnX <= 304);
  const qIdle = idle.pathD.match(/Q\s+[\d.-]+\s+([\d.-]+)/);
  const qFast = fast.pathD.match(/Q\s+[\d.-]+\s+([\d.-]+)/);
  assert.ok(qIdle && qFast);
  assert.ok(Number(qIdle[1]) > Number(qFast[1]), 'Khi dừng dây len phải võng thấp hơn khi kéo nhanh');

  const fadeStart = computeBannerPullMetrics({
    cardRect: { left: 20, right: 300, top: 700, bottom: 900 },
    viewportWidth: 1280,
    viewportHeight: 800,
    side: 1,
    progress: 0.02,
  });
  const fadeEnd = computeBannerPullMetrics({
    cardRect: { left: 20, right: 300, top: 200, bottom: 400 },
    viewportWidth: 1280,
    viewportHeight: 800,
    side: 1,
    progress: 0.96,
  });
  assert.ok(fadeStart.opacity < 0.5);
  assert.ok(fadeEnd.opacity < 0.5);
});
