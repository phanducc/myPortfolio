// Khủng long nhảy — runner màn hình ngang 2:1 đen trắng có cúi né chim bay, tự viết cho myPortfolio.

import { createCanvasStage, createLoop, isControlBlocked } from './kit.js';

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

  const state = {
    y: GROUND_Y,
    vy: 0,
    ducking: false,
    speed: BASE_SPEED,
    dist: 0,
    score: 0,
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

  function pushHud() {
    stage.setPromptVisible(!state.started && !state.over);
    onHudUpdate({
      score: state.score,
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
    }
    pushHud();
  }

  function spawnHazard() {
    // Sau 140 điểm bắt đầu xuất hiện chim bay ở hai tầm cao (phải nhảy hoặc cúi)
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
    if (!state.started || state.paused || state.over) return;

    state.time += dt;
    state.speed = Math.min(MAX_SPEED, BASE_SPEED + state.time * 11);
    state.dist += state.speed * dt;
    state.hillsOffset = (state.hillsOffset + state.speed * 0.22 * dt) % 160;

    const nextScore = Math.floor(state.dist / 16);
    const scoreChanged = nextScore !== state.score;
    state.score = nextScore;

    // Nhảy và rơi nhanh khi giữ mũi tên xuống trên không
    const gMul = state.ducking && state.y < GROUND_Y ? 2.1 : 1;
    state.vy += GRAVITY * gMul * dt;
    state.y += state.vy * dt;
    if (state.y >= GROUND_Y) {
      state.y = GROUND_Y;
      state.vy = 0;
    }

    // Sỏi mặt đất
    for (const p of state.pebbles) {
      p.x -= state.speed * dt;
      if (p.x + p.w < 0) {
        p.x = W + Math.random() * 40;
        p.y = GROUND_Y + 8 + Math.random() * 26;
      }
    }

    // Sinh chướng ngại vật
    state.nextSpawnIn -= dt;
    if (state.nextSpawnIn <= 0) {
      spawnHazard();
      const baseGap = Math.max(0.75, 1.55 - (state.speed - BASE_SPEED) / 520);
      state.nextSpawnIn = baseGap + Math.random() * 0.65;
    }

    // Hộp va chạm của nhân vật (thu gọn nhẹ 5px mỗi cạnh cho cảm giác công bằng)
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

    if (scoreChanged) pushHud();
    if (hit) {
      state.over = true;
      pushHud();
      onGameOver(state.score, { won: false });
    }
  }

  function drawRunner() {
    const isCrouch = state.ducking && state.y >= GROUND_Y - 1;
    const stride = Math.floor(state.time * 12) % 2;
    const air = state.y < GROUND_Y - 1;

    ctx.fillStyle = '#ffffff';
    if (isCrouch) {
      const top = state.y - DUCK_H;
      ctx.fillRect(RUNNER_X, top + 6, 32, 14); // thân cúi ngang
      ctx.fillRect(RUNNER_X + 28, top + 2, 20, 14); // đầu vươn trước
      ctx.fillStyle = '#000000';
      ctx.fillRect(RUNNER_X + 40, top + 5, 4, 4); // mắt
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(RUNNER_X + (stride ? 6 : 12), state.y - 8, 6, 8);
      ctx.fillRect(RUNNER_X + (stride ? 22 : 16), state.y - 8, 6, 8);
      return;
    }

    const top = state.y - STAND_H;
    // Đuôi + thân + đầu hình khối sắc nét
    ctx.fillRect(RUNNER_X, top + 20, 8, 12);
    ctx.fillRect(RUNNER_X + 6, top + 16, 20, 22);
    ctx.fillRect(RUNNER_X + 14, top, 22, 18);
    ctx.fillRect(RUNNER_X + 24, top + 22, 9, 5); // tay nhỏ
    // Mắt
    ctx.fillStyle = '#000000';
    ctx.fillRect(RUNNER_X + 27, top + 4, 4, 4);

    // Chân chạy luân phiên
    ctx.fillStyle = '#ffffff';
    const legA = air ? 10 : stride === 0 ? 12 : 7;
    const legB = air ? 10 : stride === 1 ? 12 : 7;
    ctx.fillRect(RUNNER_X + 9, state.y - legA, 6, legA);
    ctx.fillRect(RUNNER_X + 19, state.y - legB, 6, legB);
  }

  function draw() {
    ctx.fillStyle = '#060606';
    ctx.fillRect(0, 0, W, H);

    // Trăng lưỡi liềm tối giản
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(W - 76, 52, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#060606';
    ctx.beginPath();
    ctx.arc(W - 70, 48, 12, 0, Math.PI * 2);
    ctx.fill();

    // Dãy đồi đường nét mảnh ở nền xa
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

    // Đường mặt đất và sỏi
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

    // Chướng ngại vật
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
        // Chim bay hình học vỗ cánh
        const wingUp = Math.sin(h.flap) >= 0;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(h.x + 8, h.y + 8, 22, 8);
        ctx.fillRect(h.x, h.y + 10, 10, 5); // mỏ hướng trái
        ctx.beginPath();
        ctx.moveTo(h.x + 14, h.y + 10);
        ctx.lineTo(h.x + 22, wingUp ? h.y - 4 : h.y + 24);
        ctx.lineTo(h.x + 28, h.y + 10);
        ctx.closePath();
        ctx.fill();
      }
    }

    drawRunner();
  }

  const loop = createLoop((dt) => {
    step(dt);
    draw();
  });
  stage.setOnResize(draw);

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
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
    state.speed = BASE_SPEED;
    state.dist = 0;
    state.score = 0;
    state.time = 0;
    state.nextSpawnIn = 1.05;
    state.hazards = [];
    state.hillsOffset = 0;
    state.started = false;
    state.paused = false;
    state.over = false;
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
      canvas.focus({ preventScroll: true });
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
