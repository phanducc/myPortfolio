// Chim bay — phiên bản tối giản đen trắng với vệt bay, hạt vỗ cánh, chữ +1 và rung va chạm mượt mà.

import { blurActiveControl, createCanvasStage, createFx, createLoop, isControlBlocked } from './kit.js';

const W = 480;
const H = 480;
const GROUND_Y = 432;
const BIRD_X = 128;
const BIRD_R = 16;
const GRAVITY = 1320;
const FLAP_VEL = -405;
const MAX_FALL = 560;
const COLUMN_W = 62;
const COLUMN_GAP = 136;
const COLUMN_STEP = 250;
const SCROLL_SPEED = 175;

function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
  const nearX = Math.max(rx, Math.min(cx, rx + rw));
  const nearY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearX;
  const dy = cy - nearY;
  return dx * dx + dy * dy < r * r;
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const stage = createCanvasStage(stageEl, {
    logicalW: W,
    logicalH: H,
    ariaLabel: 'Sân chơi Chim bay',
    promptText: 'Chạm hoặc nhấn Space để cất cánh',
  });
  const { canvas, ctx } = stage;
  const fx = createFx();

  const state = {
    birdY: 215,
    birdVy: 0,
    wingTimer: 0,
    idleTime: 0,
    groundOffset: 0,
    columns: [],
    trail: [],
    score: 0,
    started: false,
    paused: false,
    over: false,
  };

  function pushHud() {
    stage.setPromptVisible(!state.started && !state.over);
    onHudUpdate({
      score: state.score,
      stats: [],
      isPlaying: state.started && !state.over && !state.paused,
      isPaused: state.paused,
      isGameOver: state.over,
    });
  }

  function spawnColumn(xPos) {
    const minTop = 58;
    const maxTop = GROUND_Y - COLUMN_GAP - 58;
    const gapTop = minTop + Math.random() * (maxTop - minTop);
    state.columns.push({ x: xPos, gapTop, scored: false });
  }

  function flap() {
    if (state.over || state.paused) return;
    if (!state.started) {
      state.started = true;
      loop.resetClock();
      spawnColumn(W + 60);
    }
    state.birdVy = FLAP_VEL;
    state.wingTimer = 0.22;
    for (let i = 0; i < 4; i++) {
      fx.puff(BIRD_X - 10, state.birdY + 6, {
        vx: -75 - i * 16,
        vy: 36 + i * 10,
        life: 0.28,
        size: 3.4,
        alpha: 0.55,
      });
    }
    pushHud();
  }

  function endRound() {
    state.over = true;
    fx.burst(BIRD_X, state.birdY, { count: 16, speed: 170, life: 0.45, size: 4, gravity: 320, square: true });
    fx.shake(6, 0.22);
    fx.flash(0.32);
    pushHud();
    onGameOver(state.score, { won: false });
  }

  function step(dt) {
    fx.update(dt);
    if (state.paused) return;

    if (!state.started && !state.over) {
      state.idleTime += dt;
      state.groundOffset = (state.groundOffset + SCROLL_SPEED * 0.45 * dt) % 24;
      state.birdY = 215 + Math.sin(state.idleTime * 3.4) * 7;
      return;
    }
    if (state.over) return;

    state.groundOffset = (state.groundOffset + SCROLL_SPEED * dt) % 24;
    if (state.wingTimer > 0) state.wingTimer = Math.max(0, state.wingTimer - dt);

    state.birdVy = Math.min(MAX_FALL, state.birdVy + GRAVITY * dt);
    state.birdY += state.birdVy * dt;

    // Vệt quỹ đạo mờ phía sau chim
    state.trail.push({ x: BIRD_X, y: state.birdY });
    if (state.trail.length > 9) state.trail.shift();
    for (let i = 0; i < state.trail.length; i++) {
      state.trail[i].x -= SCROLL_SPEED * dt;
    }

    if (state.birdY - BIRD_R <= 0 || state.birdY + BIRD_R >= GROUND_Y) {
      endRound();
      return;
    }

    const last = state.columns[state.columns.length - 1];
    if (!last || last.x <= W - COLUMN_STEP) {
      spawnColumn(W + 24);
    }

    const hitR = BIRD_R - 3;
    let scoredNow = false;
    let crashed = false;
    const kept = [];

    for (const col of state.columns) {
      col.x -= SCROLL_SPEED * dt;
      if (col.x + COLUMN_W < -10) continue;

      if (!col.scored && col.x + COLUMN_W / 2 < BIRD_X) {
        col.scored = true;
        state.score += 1;
        scoredNow = true;
        fx.popup(BIRD_X + 12, state.birdY - 26, '+1', { size: 17, life: 0.65, dy: -38 });
        fx.burst(BIRD_X, state.birdY, {
          count: 6,
          speed: 75,
          life: 0.3,
          size: 2.6,
          square: false,
          alpha: 0.65,
        });
      }

      const bottomY = col.gapTop + COLUMN_GAP;
      if (
        circleHitsRect(BIRD_X, state.birdY, hitR, col.x, 0, COLUMN_W, col.gapTop) ||
        circleHitsRect(BIRD_X, state.birdY, hitR, col.x, bottomY, COLUMN_W, GROUND_Y - bottomY)
      ) {
        crashed = true;
      }
      kept.push(col);
    }
    state.columns = kept;

    if (scoredNow) pushHud();
    if (crashed) endRound();
  }

  function drawColumn(x, y, w, h, lipAtBottom) {
    if (h <= 0) return;
    ctx.fillStyle = '#141414';
    ctx.fillRect(x, y, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let d = -h; d < w + h; d += 14) {
      ctx.beginPath();
      ctx.moveTo(x + d, y);
      ctx.lineTo(x + d - h, y + h);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, Math.max(0, h - 2));

    const lipH = 14;
    const lipY = lipAtBottom ? y + h - lipH : y;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 5, lipY, w + 10, lipH);
    ctx.fillStyle = '#000000';
    ctx.fillRect(x - 2, lipY + 4, w + 4, lipH - 8);
  }

  function draw() {
    const shook = fx.applyShake(ctx);
    ctx.fillStyle = '#060606';
    ctx.fillRect(-10, -10, W + 20, H + 20);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let i = 0; i < 14; i++) {
      const sx = ((i * 89 + 31) % (W - 20)) + 10;
      const sy = ((i * 53 + 23) % (GROUND_Y - 120)) + 20;
      ctx.fillRect(sx, sy, 2, 2);
    }

    for (const col of state.columns) {
      drawColumn(col.x, 0, COLUMN_W, col.gapTop, true);
      const bottomY = col.gapTop + COLUMN_GAP;
      drawColumn(col.x, bottomY, COLUMN_W, GROUND_Y - bottomY, false);
    }

    // Mặt đất
    ctx.fillStyle = '#0e0e0e';
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(W, GROUND_Y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    for (let gx = -state.groundOffset; gx < W + 24; gx += 24) {
      ctx.beginPath();
      ctx.moveTo(gx, GROUND_Y + 2);
      ctx.lineTo(gx - 12, GROUND_Y + 18);
      ctx.stroke();
    }

    // Vệt bay mềm phía sau chim
    for (let i = 0; i < state.trail.length; i++) {
      const pt = state.trail[i];
      const frac = (i + 1) / state.trail.length;
      ctx.fillStyle = `rgba(255, 255, 255, ${(frac * 0.22).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BIRD_R * 0.45 * frac, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chim
    const tilt = state.started
      ? Math.max(-0.45, Math.min(1.15, state.birdVy / 430))
      : Math.sin(state.idleTime * 3.4) * 0.08;
    ctx.save();
    ctx.translate(BIRD_X, state.birdY);
    ctx.rotate(tilt);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2);
    ctx.fill();

    const wingLift = state.wingTimer > 0 ? -7 : 4;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(-10, -1);
    ctx.lineTo(-2, wingLift - 4);
    ctx.lineTo(4, wingLift + 3);
    ctx.lineTo(-8, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(6, -4, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(BIRD_R - 2, -4);
    ctx.lineTo(BIRD_R + 10, 1);
    ctx.lineTo(BIRD_R - 2, 6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    fx.draw(ctx, W, H);
    if (shook) ctx.restore();
  }

  const loop = createLoop((dt) => {
    step(dt);
    draw();
  });
  stage.setOnResize(draw);

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    blurActiveControl();
    flap();
  }

  function onKeyDown(e) {
    if (isControlBlocked(e.target)) return;
    if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) flap();
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.birdY = 215;
    state.birdVy = 0;
    state.wingTimer = 0;
    state.idleTime = 0;
    state.groundOffset = 0;
    state.columns = [];
    state.trail = [];
    state.score = 0;
    state.started = false;
    state.paused = false;
    state.over = false;
    fx.clear();
    loop.resetClock();
    pushHud();
    draw();
  }

  function pause() {
    if (state.started && !state.over && !state.paused) {
      state.paused = true;
      pushHud();
    }
  }

  function resume() {
    if (state.paused) {
      state.paused = false;
      loop.resetClock();
      pushHud();
      blurActiveControl();
    }
  }

  function destroy() {
    loop.stop();
    stage.cleanup();
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  restart();
  loop.start();

  return { restart, pause, resume, destroy };
}
