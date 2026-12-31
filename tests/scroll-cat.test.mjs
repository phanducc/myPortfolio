import assert from 'node:assert/strict';
import test from 'node:test';
import { computeStageSlideMetrics, STAGE_EXIT_START, STAGE_PULL_END } from '../app/lib/scroll-cat.js';

const DESKTOP_BOX = { left: 32, top: 180, width: 640, height: 360 };
const MOBILE_BOX = { left: 16, top: 150, width: 358, height: 201 };

test('computeStageSlideMetrics handles pull-in from left (slide 0) and right (slide 1)', () => {
  const s0 = computeStageSlideMetrics({
    stageWidth: 1280,
    stageHeight: 720,
    slideCount: 6,
    at: 0.2,
    visualBox: DESKTOP_BOX,
    isMobile: false,
    pullSpeed: 1.2,
  });
  assert.equal(s0.activeIndex, 0);
  assert.equal(s0.dir, 1);
  assert.equal(s0.isHolding, true);
  assert.ok(s0.visualTranslateX < 0, 'slide 0 phải trượt từ bên trái vào (translateX âm)');
  assert.match(s0.pathD, /^M\s.+L\s.+L\s.+Q\s.+/);
  assert.ok(s0.catX > s0.anchorX, 'mèo đứng phía trước mép dẫn hướng bên phải');
  assert.ok(s0.stringOpacity > 0.9);

  const s1 = computeStageSlideMetrics({
    stageWidth: 1280,
    stageHeight: 720,
    slideCount: 6,
    at: 1.2,
    visualBox: { left: 608, top: 180, width: 640, height: 360 },
    isMobile: false,
    pullSpeed: 1.1,
  });
  assert.equal(s1.activeIndex, 1);
  assert.equal(s1.dir, -1);
  assert.equal(s1.isHolding, true);
  assert.ok(s1.visualTranslateX > 0, 'slide 1 phải trượt từ bên phải vào (translateX dương)');
  assert.match(s1.pathD, /^M\s.+L\s.+L\s.+Q\s.+/);
  assert.ok(s1.catX < s1.anchorX, 'mèo đứng phía trước mép dẫn hướng bên trái');
});

test('computeStageSlideMetrics settles cleanly in read/rest phase', () => {
  const mid = (STAGE_PULL_END + STAGE_EXIT_START) / 2;
  const rest = computeStageSlideMetrics({
    stageWidth: 1280,
    stageHeight: 720,
    slideCount: 6,
    at: mid,
    visualBox: DESKTOP_BOX,
    isMobile: false,
    pullSpeed: 0,
  });
  assert.equal(rest.visualTranslateX, 0);
  assert.equal(rest.visualOpacity, 1);
  assert.equal(rest.copyOpacity, 1);
  assert.equal(rest.copyTranslateY, 0);
});

test('computeStageSlideMetrics fades out non-last slides on exit while keeping last slide visible', () => {
  const nonLast = computeStageSlideMetrics({
    stageWidth: 1280,
    stageHeight: 720,
    slideCount: 6,
    at: 2.88,
    visualBox: DESKTOP_BOX,
    isMobile: false,
    pullSpeed: 0.4,
  });
  assert.equal(nonLast.activeIndex, 2);
  assert.equal(nonLast.isLast, false);
  assert.ok(nonLast.visualOpacity < 1 && nonLast.visualOpacity > 0);
  assert.ok(nonLast.visualTranslateY < 0);

  const last = computeStageSlideMetrics({
    stageWidth: 1280,
    stageHeight: 720,
    slideCount: 6,
    at: 5.75,
    visualBox: { left: 608, top: 180, width: 640, height: 360 },
    isMobile: false,
    pullSpeed: 0,
  });
  assert.equal(last.activeIndex, 5);
  assert.equal(last.isLast, true);
  assert.equal(last.visualOpacity, 1);
  assert.equal(last.visualTranslateX, 0);
});

test('computeStageSlideMetrics clamps coordinates safely on 390px mobile without NaN', () => {
  for (const at of [-0.8, 0.15, 0.56, 0.9, 1.25, 5.7]) {
    const m = computeStageSlideMetrics({
      stageWidth: 390,
      stageHeight: 844,
      slideCount: 6,
      at,
      visualBox: MOBILE_BOX,
      isMobile: true,
      pullSpeed: 0.8,
    });
    for (const key of [
      'anchorX',
      'anchorY',
      'catX',
      'catY',
      'yarnX',
      'yarnY',
      'visualOpacity',
      'copyOpacity',
    ]) {
      assert.ok(Number.isFinite(m[key]), `${key} phải hữu hạn ở at=${at}`);
    }
    assert.ok(m.anchorX >= 6 && m.anchorX <= 384);
    assert.ok(m.catX >= 27 && m.catX <= 363);
    assert.ok(m.yarnX >= 15 && m.yarnX <= 375);
    assert.ok(m.catY >= 0 && m.catY <= 844);
    assert.match(m.pathD, /^M\s.+L\s.+L\s.+Q\s.+/);
  }
});
