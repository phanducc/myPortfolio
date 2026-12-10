/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

// Hằng số vị trí, vận tốc và hitbox giữ nguyên theo DinoGame.kt
const DINO_X = 0.12;
const DINO_W = 0.07;
const DINO_H = 0.13;
const GROUND_Y = 0.78;
const CACTUS_W = 0.06;
const BASE_SPEED = 0.35;
const MAX_SPEED = 0.80;
const GRAVITY = 2.8;
const JUMP_VEL = 1.05;

const DINO_BG = '#F5F0E8';
const DINO_GROUND = '#EADA90';
const DINO_GROUND_LINE = '#C8B060';
const DINO_CACTUS = '#3E7D40';
const DINO_BODY = '#424242';
const DINO_EYE = '#212121';
const DINO_SKY_TOP = '#5DA0CF';
const DINO_SKY_HORIZON = '#B4D6EC';
const DINO_CLOUD_COLOR = '#FFFFFF';
const DINO_GULL_COLOR = '#4A7A99';

function isBlockedTarget(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

function initialClouds() {
  return [
    { x: 0.25, y: Math.random() * 0.16 + 0.04, scale: Math.random() * 0.4 + 0.7 },
    { x: 0.68, y: Math.random() * 0.16 + 0.04, scale: Math.random() * 0.4 + 0.7 },
  ];
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Sân chơi Dino');

  const promptEl = document.createElement('div');
  promptEl.className = 'game-start-prompt';
  const promptSpan = document.createElement('span');
  promptSpan.textContent = 'Chạm hoặc nhấn Space để bắt đầu';
  promptEl.appendChild(promptSpan);

  boardBox.append(canvas, promptEl);
  stageEl.appendChild(boardBox);

  const ctx = canvas.getContext('2d');
  let width = 320;
  let height = 320;
  let rafId = 0;
  let lastFrameMs = 0;
  let destroyed = false;

  const state = {
    dinoJump: 0,
    velocity: 0,
    obstacles: [],
    legPhase: 0,
    seagulls: [],
    clouds: initialClouds(),
    score: 0,
    distanceTraveled: 0,
    elapsedSec: 0,
    elapsedMs: 0,
    lastObstacleMs: 0,
    lastSeagullMs: 0,
    lastCloudMs: 0,
    isStarted: false,
    isGameOver: false,
    isPaused: false,
  };

  function emitHud() {
    promptEl.hidden = state.isStarted || state.isGameOver;
    onHudUpdate({
      score: state.score,
      stats: [],
      isStarted: state.isStarted,
      isGameOver: state.isGameOver,
      isPaused: state.isPaused,
      isPlaying: state.isStarted && !state.isGameOver && !state.isPaused,
    });
  }

  function triggerGameOver() {
    state.isGameOver = true;
    emitHud();
    onGameOver(state.score);
  }

  function tap() {
    if (state.isGameOver || state.isPaused) return;
    const wasStarted = state.isStarted;
    if (!state.isStarted) {
      state.isStarted = true;
      lastFrameMs = 0;
    }
    if (state.dinoJump === 0) {
      state.velocity = JUMP_VEL;
    }
    if (!wasStarted) emitHud();
  }

  function fastFall() {
    if (!state.isStarted || state.isGameOver || state.isPaused) return;
    if (state.dinoJump > 0 && state.velocity > -JUMP_VEL) {
      state.velocity = -JUMP_VEL;
    }
  }

  function step(dt) {
    if (!state.isStarted || state.isGameOver || state.isPaused) return;

    state.elapsedSec += dt;
    state.elapsedMs += dt * 1000;

    const speed = Math.min(BASE_SPEED + state.elapsedSec * 0.03, MAX_SPEED);
    state.distanceTraveled += speed * dt;
    const nextScore = Math.floor(state.distanceTraveled * 100);
    const scoreChanged = nextScore !== state.score;
    state.score = nextScore;

    if (state.dinoJump === 0) {
      state.legPhase = Math.floor(state.elapsedMs / 150) % 2;
    }

    if (state.dinoJump > 0 || state.velocity > 0) {
      state.velocity -= GRAVITY * dt;
      state.dinoJump = Math.max(0, state.dinoJump + state.velocity * dt);
      if (state.dinoJump === 0) state.velocity = 0;
    }

    // Sinh xương rồng với khoảng cách giảm dần theo thời gian
    const spawnGap = Math.max(1400, Math.floor(2800 - state.elapsedSec * 30));
    if (state.elapsedMs - state.lastObstacleMs >= spawnGap) {
      state.obstacles.push({
        x: 1.02,
        height: Math.random() * 0.05 + 0.10,
      });
      state.lastObstacleMs = state.elapsedMs;
    }

    // Di chuyển xương rồng và kiểm tra va chạm
    const dinoLeft = DINO_X + DINO_W * 0.1;
    const dinoRight = DINO_X + DINO_W * 0.9;
    const dinoBottom = GROUND_Y - state.dinoJump - DINO_H * 0.1;
    let hit = false;
    const movedObs = [];

    for (let i = 0; i < state.obstacles.length; i++) {
      const obs = state.obstacles[i];
      const nx = obs.x - speed * dt;
      if (nx + CACTUS_W <= 0) continue;
      if (dinoRight > nx && dinoLeft < nx + CACTUS_W && dinoBottom > GROUND_Y - obs.height) {
        hit = true;
      }
      movedObs.push({ x: nx, height: obs.height });
    }
    state.obstacles = movedObs;

    // Mây trôi chậm
    const nextClouds = [];
    for (let i = 0; i < state.clouds.length; i++) {
      const c = state.clouds[i];
      const nx = c.x - speed * 0.15 * dt;
      if (nx + c.scale * 0.22 >= 0) {
        nextClouds.push({ x: nx, y: c.y, scale: c.scale });
      }
    }
    state.clouds = nextClouds;
    if (state.elapsedMs - state.lastCloudMs >= 7000) {
      state.clouds.push({
        x: 1.08,
        y: Math.random() * 0.20 + 0.04,
        scale: Math.random() * 0.45 + 0.65,
      });
      state.lastCloudMs = state.elapsedMs;
    }

    // Hải âu bay trên trời
    const nextGulls = [];
    for (let i = 0; i < state.seagulls.length; i++) {
      const g = state.seagulls[i];
      const nx = g.x - speed * 0.65 * dt;
      if (nx >= -0.12) {
        nextGulls.push({ x: nx, y: g.y, wingPhase: (g.wingPhase + dt * 2.5) % 1 });
      }
    }
    state.seagulls = nextGulls;
    const seagullGap = Math.max(2500, Math.floor(5000 - state.elapsedSec * 20));
    if (state.elapsedMs - state.lastSeagullMs >= seagullGap) {
      state.seagulls.push({
        x: 1.05,
        y: Math.random() * 0.28 + 0.04,
        wingPhase: 0,
      });
      state.lastSeagullMs = state.elapsedMs;
    }

    if (scoreChanged) emitHud();
    if (hit) triggerGameOver();
  }

  function fillCircle(cx, cy, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function render() {
    const w = width;
    const h = height;
    const gy = GROUND_Y * h;

    // Nền dự phòng
    ctx.fillStyle = DINO_BG;
    ctx.fillRect(0, 0, w, h);

    // Chuyển sắc bầu trời
    const grad = ctx.createLinearGradient(0, 0, 0, gy);
    grad.addColorStop(0, DINO_SKY_TOP);
    grad.addColorStop(1, DINO_SKY_HORIZON);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, gy);

    // Mặt đất + đường chân trời
    ctx.fillStyle = DINO_GROUND;
    ctx.fillRect(0, gy, w, h - gy);
    ctx.strokeStyle = DINO_GROUND_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();

    // Mây
    for (let i = 0; i < state.clouds.length; i++) {
      const cloud = state.clouds[i];
      const cx = cloud.x * w;
      const cy = cloud.y * h;
      const r = cloud.scale * w * 0.055;
      fillCircle(cx, cy, r, DINO_CLOUD_COLOR);
      fillCircle(cx - r * 0.85, cy + r * 0.15, r * 0.72, DINO_CLOUD_COLOR);
      fillCircle(cx + r * 0.85, cy + r * 0.15, r * 0.72, DINO_CLOUD_COLOR);
      fillCircle(cx - r * 0.42, cy - r * 0.22, r * 0.60, DINO_CLOUD_COLOR);
      fillCircle(cx + r * 0.55, cy - r * 0.18, r * 0.55, DINO_CLOUD_COLOR);
    }

    // Hải âu hình chữ V vỗ cánh
    ctx.strokeStyle = DINO_GULL_COLOR;
    ctx.lineWidth = Math.max(1.2, h * 0.006);
    ctx.lineCap = 'round';
    for (let i = 0; i < state.seagulls.length; i++) {
      const gull = state.seagulls[i];
      const gx = gull.x * w;
      const sy = gull.y * h;
      const span = w * 0.028;
      const p = gull.wingPhase;
      const dip = p < 0.5 ? p * 2 : 2 - p * 2;
      const tipY = sy - span * 0.55 * dip;
      ctx.beginPath();
      ctx.moveTo(gx - span, tipY);
      ctx.lineTo(gx, sy);
      ctx.lineTo(gx + span, tipY);
      ctx.stroke();
    }

    // Xương rồng
    ctx.fillStyle = DINO_CACTUS;
    for (let i = 0; i < state.obstacles.length; i++) {
      const obs = state.obstacles[i];
      const ox = obs.x * w;
      const ow = CACTUS_W * w;
      const oh = obs.height * h;
      ctx.fillRect(ox + ow * 0.35, gy - oh, ow * 0.30, oh);
      ctx.fillRect(ox, gy - oh * 0.62, ow * 0.37, oh * 0.18);
      ctx.fillRect(ox + ow * 0.63, gy - oh * 0.52, ow * 0.37, oh * 0.18);
    }

    // Khủng long (vẽ đúng từng khối chữ nhật của DinoGame.kt)
    const dx = DINO_X * w;
    const dy = (GROUND_Y - DINO_H) * h - state.dinoJump * h;
    const dw = DINO_W * w;
    const dh = DINO_H * h;
    const dinoBottom = dy + dh;

    ctx.fillStyle = DINO_BODY;
    // Đuôi
    ctx.fillRect(dx, dy + dh * 0.33, dw * 0.16, dh * 0.18);
    ctx.fillRect(dx, dy + dh * 0.49, dw * 0.10, dh * 0.14);
    // Thân
    ctx.fillRect(dx + dw * 0.05, dy + dh * 0.44, dw * 0.68, dh * 0.35);
    // Cổ
    ctx.fillRect(dx + dw * 0.38, dy + dh * 0.26, dw * 0.20, dh * 0.22);
    // Đầu
    ctx.fillRect(dx + dw * 0.34, dy, dw * 0.66, dh * 0.30);
    // Hàm trên & hàm dưới
    ctx.fillRect(dx + dw * 0.60, dy + dh * 0.28, dw * 0.40, dh * 0.11);
    ctx.fillRect(dx + dw * 0.65, dy + dh * 0.37, dw * 0.27, dh * 0.09);
    // Mắt (tròng trắng + đồng tử)
    fillCircle(dx + dw * 0.81, dy + dh * 0.10, dw * 0.105, DINO_BG);
    fillCircle(dx + dw * 0.83, dy + dh * 0.11, dw * 0.065, DINO_EYE);
    // Tay T-Rex nhỏ
    ctx.fillStyle = DINO_BODY;
    ctx.fillRect(dx + dw * 0.51, dy + dh * 0.57, dw * 0.15, dh * 0.10);
    ctx.fillRect(dx + dw * 0.60, dy + dh * 0.65, dw * 0.12, dh * 0.07);

    // Hai chân
    const legW = dw * 0.19;
    const legH = dh * 0.27;
    const footW = dw * 0.27;
    const footH = dh * 0.10;
    const backLegX = dx + dw * 0.12;
    const frontLegX = dx + dw * 0.34;
    if (state.dinoJump > 0) {
      ctx.fillRect(backLegX, dinoBottom - legH, legW, legH - footH);
      ctx.fillRect(backLegX, dinoBottom - footH, footW, footH);
      ctx.fillRect(frontLegX, dinoBottom - legH * 0.82, legW, legH * 0.82 - footH);
      ctx.fillRect(frontLegX, dinoBottom - footH, footW, footH);
    } else {
      const backRaise = state.legPhase === 1 ? dh * 0.12 : 0;
      const frontRaise = state.legPhase === 0 ? dh * 0.12 : 0;
      ctx.fillRect(backLegX, dinoBottom - legH - backRaise, legW, legH - footH);
      ctx.fillRect(backLegX, dinoBottom - footH - backRaise, footW, footH);
      ctx.fillRect(frontLegX, dinoBottom - legH - frontRaise, legW, legH - footH);
      ctx.fillRect(frontLegX, dinoBottom - footH - frontRaise, footW, footH);
    }
  }

  function loop(nowMs) {
    if (destroyed) return;
    if (state.isStarted && !state.isGameOver && !state.isPaused) {
      const dt = lastFrameMs === 0 ? 0.016 : Math.min(50, Math.max(1, nowMs - lastFrameMs)) / 1000;
      lastFrameMs = nowMs;
      step(dt);
    } else {
      lastFrameMs = 0;
    }
    render();
    rafId = requestAnimationFrame(loop);
  }

  function resizeCanvas() {
    const rect = boardBox.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    tap();
  }

  function onKeyDown(e) {
    if (isBlockedTarget(e.target)) return;
    if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) tap();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      fastFall();
    }
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(boardBox);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.dinoJump = 0;
    state.velocity = 0;
    state.obstacles = [];
    state.legPhase = 0;
    state.seagulls = [];
    state.clouds = initialClouds();
    state.score = 0;
    state.distanceTraveled = 0;
    state.elapsedSec = 0;
    state.elapsedMs = 0;
    state.lastObstacleMs = 0;
    state.lastSeagullMs = 0;
    state.lastCloudMs = 0;
    state.isStarted = false;
    state.isGameOver = false;
    state.isPaused = false;
    lastFrameMs = 0;
    emitHud();
    render();
  }

  function pause() {
    if (state.isStarted && !state.isGameOver && !state.isPaused) {
      state.isPaused = true;
      lastFrameMs = 0;
      emitHud();
    }
  }

  function resume() {
    if (state.isPaused) {
      state.isPaused = false;
      lastFrameMs = 0;
      emitHud();
      canvas.focus({ preventScroll: true });
    }
  }

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(rafId);
    ro.disconnect();
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  resizeCanvas();
  emitHud();
  rafId = requestAnimationFrame(loop);

  return { restart, pause, resume, destroy };
}
