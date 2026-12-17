// Khủng long nhảy — runner 2:1 đen trắng có cúi né chim bay, bụi chạy, bật nhảy co giãn và mốc điểm nổi.

import { blurActiveControl, createCanvasStage, createFx, createLoop, isControlBlocked } from './kit.js';

const W = 640;
const H = 320;
const GROUND_Y = 264;
const RUNNER_X = 78;
const STAND_W = 36;
const STAND_H = 50;
const DUCK_W = 48;
const DUCK_H = 28;
const GRAVITY = 2150;
const JUMP_SPEED = -730;
const BASE_SPEED = 290;
const MAX_SPEED = 590;

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const stage = createCanvasStage(stageEl, {
    logicalW: W,
    logicalH: H,
    boxClass: 'is-wide',
    ariaLabel: 'Sân chơi Khủng long sa mạc',
    promptText: 'Chạm hoặc nhấn Space để chạy',
  });
  const { canvas, ctx } = stage;
  const fx = createFx();

  const state = {
    y: GROUND_Y,
    vy: 0,
    ducking: false,
    squash: 0,
    dustAcc: 0,
    speed: BASE_SPEED,
    dist: 0,
    score: 0,
    lastMilestone: 0,
    time: 0,
    nextSpawnIn: 1.1,
    hazards: [],
    pebbles: [],
    hillsOffset: 0,
    started: false,
    paused: false,
    over: false,
  };

  function seedPebbles() {
    state.pebbles = [];
    for (let i = 0; i < 18; i++) {
      state.pebbles.push({
        x: Math.random() * W,
        y: GROUND_Y + 8 + Math.random() * 26,
        w: 3 + Math.random() * 9,
      });
    }
  }

  function pushHud(silentScore = false) {
    stage.setPromptVisible(!state.started && !state.over);
    onHudUpdate({
      score: state.score,
      silentScore,
      stats: [{ label: 'Tốc độ', value: `${(state.speed / BASE_SPEED).toFixed(1)}x` }],
      isPlaying: state.started && !state.over && !state.paused,
      isPaused: state.paused,
      isGameOver: state.over,
    });
  }

  function jump() {
    if (state.over || state.paused) return;
    if (!state.started) {
      state.started = true;
      loop.resetClock();
    }
    if (state.y >= GROUND_Y - 0.5) {
      state.vy = JUMP_SPEED;
      state.ducking = false;
      state.squash = 0.22; // kéo giãn lên khi bật nhảy
      for (let i = 0; i < 5; i++) {
        fx.puff(RUNNER_X + 16, GROUND_Y - 2, {
          vx: -70 - i * 18,
          vy: -18 - Math.random() * 24,
          life: 0.28,
          size: 3.6,
          alpha: 0.5,
        });
      }
    }
    pushHud();
  }

  function spawnHazard() {
    const canSpawnBird = state.score >= 140 && Math.random() < 0.34;
    if (canSpawnBird) {
      const highFlight = Math.random() < 0.55;
      const flyY = highFlight ? GROUND_Y - 56 : GROUND_Y - 30;
      state.hazards.push({
        kind: 'bird',
        x: W + 30,
        y: flyY,
        w: 38,
        h: 22,
        flap: 0,
      });
    } else {
      const cluster = Math.random() < 0.35 ? 2 : 1;
      const h = cluster === 2 ? 40 : 36 + Math.random() * 18;
      const w = cluster === 2 ? 36 : 20;
      state.hazards.push({
        kind: 'cactus',
        x: W + 30,
        y: GROUND_Y - h,
        w,
        h,
        cluster,
      });
    }
  }

  function step(dt) {
    fx.update(dt);
    if (!state.started || state.paused || state.over) return;

    state.time += dt;
    state.speed = Math.min(MAX_SPEED, BASE_SPEED + state.time * 11);
    state.dist += state.speed * dt;
    state.hillsOffset = (state.hillsOffset + state.speed * 0.22 * dt) % 160;
    state.squash += (0 - state.squash) * Math.min(1, dt * 14);

    const nextScore = Math.floor(state.dist / 16);
    const scoreChanged = nextScore !== state.score;
    state.score = nextScore;

    // Đánh dấu mỗi mốc 100 điểm
    const milestone = Math.floor(state.score / 100) * 100;
    const hitMilestone = milestone >= 100 && milestone > state.lastMilestone;
    if (hitMilestone) {
      state.lastMilestone = milestone;
      fx.popup(RUNNER_X + 24, state.y - 68, `${milestone}!`, { size: 18, life: 0.85, dy: -36 });
      fx.flash(0.14);
    }

    const wasAir = state.y < GROUND_Y - 0.5;
    const gMul = state.ducking && wasAir ? 2.1 : 1;
    state.vy += GRAVITY * gMul * dt;
    state.y += state.vy * dt;
    if (state.y >= GROUND_Y) {
      state.y = GROUND_Y;
      state.vy = 0;
      if (wasAir) {
        state.squash = -0.2; // nén nhẹ khi tiếp đất
        for (let i = 0; i < 4; i++) {
          fx.puff(RUNNER_X + 18, GROUND_Y - 1, {
            vx: -90 - i * 16,
            vy: -12,
            life: 0.24,
            size: 3.2,
            alpha: 0.45,
          });
        }
      }
    }

    // Hạt bụi nhỏ phía sau chân khi đang chạy trên mặt đất
    if (state.y >= GROUND_Y - 0.5) {
      state.dustAcc += dt;
      if (state.dustAcc >= 0.12) {
        state.dustAcc = 0;
        fx.puff(RUNNER_X + 10, GROUND_Y - 2, {
          vx: -state.speed * 0.45,
          vy: -14,
          life: 0.24,
          size: 2.5,
          alpha: 0.35,
        });
      }
    }

    for (const p of state.pebbles) {
      p.x -= state.speed * dt;
      if (p.x + p.w < 0) {
        p.x = W + Math.random() * 40;
        p.y = GROUND_Y + 8 + Math.random() * 26;
      }
    }

    state.nextSpawnIn -= dt;
    if (state.nextSpawnIn <= 0) {
      spawnHazard();
      const baseGap = Math.max(0.75, 1.55 - (state.speed - BASE_SPEED) / 520);
      state.nextSpawnIn = baseGap + Math.random() * 0.65;
    }

    const isCrouch = state.ducking && state.y >= GROUND_Y - 1;
    const rw = isCrouch ? DUCK_W : STAND_W;
    const rh = isCrouch ? DUCK_H : STAND_H;
    const rx1 = RUNNER_X + 5;
    const ry1 = state.y - rh + 5;
    const rx2 = RUNNER_X + rw - 5;
    const ry2 = state.y - 4;

    let hit = false;
    const kept = [];
    for (const h of state.hazards) {
      h.x -= (h.kind === 'bird' ? state.speed * 1.12 : state.speed) * dt;
      if (h.kind === 'bird') h.flap += dt * 9;
      if (h.x + h.w < -20) continue;

      if (rx2 > h.x + 3 && rx1 < h.x + h.w - 3 && ry2 > h.y + 3 && ry1 < h.y + h.h - 3) {
        hit = true;
      }
      kept.push(h);
    }
    state.hazards = kept;

    if (scoreChanged) pushHud(!hitMilestone);
    if (hit) {
      state.over = true;
      fx.burst(RUNNER_X + rw / 2, state.y - rh / 2, {
        count: 14,
        speed: 170,
        life: 0.42,
        size: 4,
        gravity: 320,
      });
      fx.shake(6, 0.22);
      fx.flash(0.28);
      pushHud();
      onGameOver(state.score, { won: false });
    }
  }

  function drawRunner() {
    const isCrouch = state.ducking && state.y >= GROUND_Y - 1;
    const stride = Math.floor(state.time * 12) % 2;
    const air = state.y < GROUND_Y - 1;
    const sx = 1 - state.squash * 0.45;
    const sy = 1 + state.squash * 0.55;

    ctx.save();
    ctx.translate(RUNNER_X + (isCrouch ? DUCK_W : STAND_W) / 2, state.y);
    ctx.scale(sx, sy);
    ctx.translate(-(RUNNER_X + (isCrouch ? DUCK_W : STAND_W) / 2), -state.y);

    ctx.fillStyle = '#ffffff';
    if (isCrouch) {
      const top = state.y - DUCK_H;
      ctx.fillRect(RUNNER_X, top + 6, 32, 14);
      ctx.fillRect(RUNNER_X + 28, top + 2, 20, 14);
      ctx.fillStyle = '#000000';
      ctx.fillRect(RUNNER_X + 40, top + 5, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(RUNNER_X + (stride ? 6 : 12), state.y - 8, 6, 8);
      ctx.fillRect(RUNNER_X + (stride ? 22 : 16), state.y - 8, 6, 8);
      ctx.restore();
      return;
    }

    const top = state.y - STAND_H;
    ctx.fillRect(RUNNER_X, top + 20, 8, 12);
    ctx.fillRect(RUNNER_X + 6, top + 16, 20, 22);
    ctx.fillRect(RUNNER_X + 14, top, 22, 18);
    ctx.fillRect(RUNNER_X + 24, top + 22, 9, 5);
    ctx.fillStyle = '#000000';
    ctx.fillRect(RUNNER_X + 27, top + 4, 4, 4);

    ctx.fillStyle = '#ffffff';
    const legA = air ? 10 : stride === 0 ? 12 : 7;
    const legB = air ? 10 : stride === 1 ? 12 : 7;
    ctx.fillRect(RUNNER_X + 9, state.y - legA, 6, legA);
    ctx.fillRect(RUNNER_X + 19, state.y - legB, 6, legB);
    ctx.restore();
  }

  function draw() {
    const shook = fx.applyShake(ctx);
    ctx.fillStyle = '#060606';
    ctx.fillRect(-10, -10, W + 20, H + 20);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(W - 76, 52, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#060606';
    ctx.beginPath();
    ctx.arc(W - 70, 48, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = -state.hillsOffset; x <= W + 160; x += 160) {
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x + 60, GROUND_Y - 42);
      ctx.lineTo(x + 115, GROUND_Y - 18);
      ctx.lineTo(x + 160, GROUND_Y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(W, GROUND_Y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    for (const p of state.pebbles) {
      ctx.fillRect(p.x, p.y, p.w, 2);
    }

    for (const h of state.hazards) {
      if (h.kind === 'cactus') {
        ctx.fillStyle = '#ffffff';
        if (h.cluster === 2) {
          ctx.fillRect(h.x + 5, h.y + 4, 8, h.h - 4);
          ctx.fillRect(h.x, h.y + 14, 6, 6);
          ctx.fillRect(h.x + 21, h.y, 9, h.h);
          ctx.fillRect(h.x + 29, h.y + 12, 7, 6);
        } else {
          ctx.fillRect(h.x + 6, h.y, 8, h.h);
          ctx.fillRect(h.x, h.y + h.h * 0.35, 7, 6);
          ctx.fillRect(h.x, h.y + h.h * 0.2, 4, h.h * 0.2);
          ctx.fillRect(h.x + 13, h.y + h.h * 0.45, 7, 6);
          ctx.fillRect(h.x + 16, h.y + h.h * 0.28, 4, h.h * 0.22);
        }
      } else {
        const wingUp = Math.sin(h.flap) >= 0;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.x + 8, h.y + 8, 22, 8);
        ctx.fillRect(h.x, h.y + 10, 10, 5);
        ctx.beginPath();
        ctx.moveTo(h.x + 14, h.y + 10);
        ctx.lineTo(h.x + 22, wingUp ? h.y - 4 : h.y + 24);
        ctx.lineTo(h.x + 28, h.y + 10);
        ctx.closePath();
        ctx.fill();
      }
    }

    drawRunner();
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
    jump();
  }

  function onKeyDown(e) {
    if (isControlBlocked(e.target)) return;
    if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) jump();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      state.ducking = true;
    }
  }

  function onKeyUp(e) {
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      state.ducking = false;
    }
  }

  function onBlur() {
    state.ducking = false;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function restart() {
    state.y = GROUND_Y;
    state.vy = 0;
    state.ducking = false;
    state.squash = 0;
    state.dustAcc = 0;
    state.speed = BASE_SPEED;
    state.dist = 0;
    state.score = 0;
    state.lastMilestone = 0;
    state.time = 0;
    state.nextSpawnIn = 1.05;
    state.hazards = [];
    state.hillsOffset = 0;
    state.started = false;
    state.paused = false;
    state.over = false;
    fx.clear();
    seedPebbles();
    loop.resetClock();
    pushHud();
    draw();
  }

  function pause() {
    if (state.started && !state.over && !state.paused) {
      state.paused = true;
      state.ducking = false;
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
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    stageEl.textContent = '';
  }

  restart();
  loop.start();

  return { restart, pause, resume, destroy };
}
