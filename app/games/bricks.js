/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

import { MORPHE_PALETTE } from './config.js';

// Hằng số vật lý, kích thước gạch và điểm giữ nguyên theo BricksGame.kt
const PADDLE_WIDTH = 0.22;
const PADDLE_HEIGHT = 0.022;
const PADDLE_Y = 0.93;
const BALL_RADIUS = 0.016;

const BRICK_ROWS = 5;
const BRICK_COLS = 7;
const BRICK_AREA_LEFT = 0.03;
const BRICK_AREA_TOP = 0.10;
const BRICK_ROW_HEIGHT = 0.05;
const BRICK_GAP = 0.008;
const BRICK_WIDTH = (1 - BRICK_AREA_LEFT * 2) / BRICK_COLS;

const BALL_SPEED_START = 0.62;
const BALL_SPEED_PER_WAVE = 0.05;
const BALL_SPEED_MAX = 1.05;
const PADDLE_MAX_BOUNCE_RAD = 1.05;

const BRICKS_LIVES = 3;
const BRICK_POINTS = 10;
const WAVE_BONUS = 50;
const KEY_PADDLE_SPEED = 0.92;

const BRICKS_BG = '#101828';
const BRICKS_PADDLE = MORPHE_PALETTE.brandTeal;
const BRICKS_BALL = '#F5F7FA';
const BRICK_COLORS = [
  '#EF5350',
  '#FFA726',
  '#FDD835',
  '#66BB6A',
  '#42A5F5',
];

function isBlockedTarget(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

function fullWave() {
  return new Array(BRICK_ROWS * BRICK_COLS).fill(true);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
  ctx.fill();
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Sân chơi Bricks');

  const promptEl = document.createElement('div');
  promptEl.className = 'game-start-prompt';
  const promptSpan = document.createElement('span');
  promptSpan.textContent = 'Chạm hoặc nhấn Space để phóng bóng';
  promptEl.appendChild(promptSpan);

  boardBox.append(canvas, promptEl);
  stageEl.appendChild(boardBox);

  const ctx = canvas.getContext('2d');
  let width = 320;
  let height = 320;
  let rafId = 0;
  let lastFrameMs = 0;
  let destroyed = false;

  const keys = { left: false, right: false };

  const state = {
    paddleX: 0.5,
    ballX: 0.5,
    ballY: PADDLE_Y - BALL_RADIUS,
    velocityX: 0,
    velocityY: 0,
    speed: BALL_SPEED_START,
    bricks: fullWave(),
    lives: BRICKS_LIVES,
    score: 0,
    isStarted: false,
    isLaunched: false,
    isGameOver: false,
    isPaused: false,
  };

  function emitHud() {
    promptEl.hidden = state.isLaunched || state.isGameOver;
    onHudUpdate({
      score: state.score,
      stats: [{ label: 'Mạng', value: state.lives, of: BRICKS_LIVES }],
      isStarted: state.isStarted,
      isGameOver: state.isGameOver,
      isPaused: state.isPaused,
      isPlaying: state.isStarted && !state.isGameOver && !state.isPaused,
    });
  }

  function movePaddleBy(delta) {
    if (state.isGameOver || state.isPaused) return;
    const minX = PADDLE_WIDTH / 2;
    const maxX = 1 - PADDLE_WIDTH / 2;
    state.paddleX = Math.max(minX, Math.min(maxX, state.paddleX + delta));
    if (!state.isLaunched) state.ballX = state.paddleX;
  }

  function launch() {
    if (state.isGameOver || state.isPaused || state.isLaunched) return;
    state.isStarted = true;
    state.isLaunched = true;
    state.velocityX = state.speed * 0.45;
    state.velocityY = -state.speed * 0.89;
    lastFrameMs = 0;
    emitHud();
  }

  function resetBall() {
    state.isLaunched = false;
    state.paddleX = 0.5;
    state.ballX = 0.5;
    state.ballY = PADDLE_Y - BALL_RADIUS;
    state.velocityX = 0;
    state.velocityY = 0;
  }

  function nextWave() {
    state.score += WAVE_BONUS;
    state.speed = Math.min(BALL_SPEED_MAX, state.speed + BALL_SPEED_PER_WAVE);
    state.bricks = fullWave();
    resetBall();
    emitHud();
  }

  function loseLife() {
    state.lives -= 1;
    if (state.lives <= 0) {
      state.isGameOver = true;
      emitHud();
      onGameOver(state.score);
    } else {
      resetBall();
      emitHud();
    }
  }

  function hitBrick(prevY) {
    const cellX = (state.ballX - BRICK_AREA_LEFT) / BRICK_WIDTH;
    const cellY = (state.ballY - BRICK_AREA_TOP) / BRICK_ROW_HEIGHT;
    if (cellX < 0 || cellY < 0) return;

    const col = Math.floor(cellX);
    const row = Math.floor(cellY);
    if (col >= BRICK_COLS || row >= BRICK_ROWS) return;

    const index = row * BRICK_COLS + col;
    if (!state.bricks[index]) return;

    state.bricks[index] = false;
    state.score += BRICK_POINTS;

    const rowTop = BRICK_AREA_TOP + row * BRICK_ROW_HEIGHT;
    const enteredFromSide = prevY > rowTop && prevY < rowTop + BRICK_ROW_HEIGHT;
    if (enteredFromSide) state.velocityX = -state.velocityX;
    else state.velocityY = -state.velocityY;

    if (state.bricks.every((b) => !b)) {
      nextWave();
    } else {
      emitHud();
    }
  }

  function bouncePaddle() {
    if (state.velocityY <= 0) return;
    const paddleTop = PADDLE_Y;
    if (state.ballY + BALL_RADIUS < paddleTop || state.ballY - BALL_RADIUS > paddleTop + PADDLE_HEIGHT) return;

    const halfPaddle = PADDLE_WIDTH / 2;
    const offset = (state.ballX - state.paddleX) / halfPaddle;
    if (Math.abs(offset) > 1 + BALL_RADIUS / halfPaddle) return;

    const clamped = Math.max(-1, Math.min(1, offset));
    const angle = clamped * PADDLE_MAX_BOUNCE_RAD;
    state.velocityX = state.speed * Math.sin(angle);
    state.velocityY = -state.speed * Math.cos(angle);
    state.ballY = paddleTop - BALL_RADIUS;
  }

  function step(dt) {
    if (state.isGameOver || state.isPaused) return;

    if (keys.left) movePaddleBy(-KEY_PADDLE_SPEED * dt);
    if (keys.right) movePaddleBy(KEY_PADDLE_SPEED * dt);

    if (!state.isStarted || !state.isLaunched) return;

    const prevY = state.ballY;
    state.ballX += state.velocityX * dt;
    state.ballY += state.velocityY * dt;

    if (state.ballX - BALL_RADIUS < 0) {
      state.ballX = BALL_RADIUS;
      state.velocityX = Math.abs(state.velocityX);
    } else if (state.ballX + BALL_RADIUS > 1) {
      state.ballX = 1 - BALL_RADIUS;
      state.velocityX = -Math.abs(state.velocityX);
    }

    if (state.ballY - BALL_RADIUS < 0) {
      state.ballY = BALL_RADIUS;
      state.velocityY = Math.abs(state.velocityY);
    }

    hitBrick(prevY);
    bouncePaddle();

    if (state.ballY - BALL_RADIUS > 1) {
      loseLife();
    }
  }

  function render() {
    const w = width;
    const h = height;

    ctx.fillStyle = BRICKS_BG;
    ctx.fillRect(0, 0, w, h);

    // Gạch
    for (let row = 0; row < BRICK_ROWS; row++) {
      ctx.fillStyle = BRICK_COLORS[row];
      for (let col = 0; col < BRICK_COLS; col++) {
        if (!state.bricks[row * BRICK_COLS + col]) continue;
        const left = (BRICK_AREA_LEFT + col * BRICK_WIDTH + BRICK_GAP / 2) * w;
        const top = (BRICK_AREA_TOP + row * BRICK_ROW_HEIGHT + BRICK_GAP / 2) * h;
        const bw = (BRICK_WIDTH - BRICK_GAP) * w;
        const bh = (BRICK_ROW_HEIGHT - BRICK_GAP) * h;
        drawRoundedRect(ctx, left, top, bw, bh, w * 0.008);
      }
    }

    // Thanh đỡ
    ctx.fillStyle = BRICKS_PADDLE;
    drawRoundedRect(
      ctx,
      (state.paddleX - PADDLE_WIDTH / 2) * w,
      PADDLE_Y * h,
      PADDLE_WIDTH * w,
      PADDLE_HEIGHT * h,
      (PADDLE_HEIGHT * h) / 2
    );

    // Bóng
    ctx.fillStyle = BRICKS_BALL;
    ctx.beginPath();
    ctx.arc(state.ballX * w, state.ballY * h, BALL_RADIUS * w, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(nowMs) {
    if (destroyed) return;
    if (!state.isGameOver && !state.isPaused) {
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

  // Kéo tương đối theo ngón tay/chuột như BricksGame.kt; chạm nhẹ để phóng bóng
  let pointerId = null;
  let lastX = 0;
  let totalDist = 0;

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    pointerId = e.pointerId;
    lastX = e.clientX;
    totalDist = 0;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(pointerId); } catch { /* bỏ qua */ }
    }
  }

  function onPointerMove(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    totalDist += Math.abs(dx);
    if (width > 0) movePaddleBy(dx / width);
  }

  function onPointerUp(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    pointerId = null;
    if (totalDist < 10 && !state.isLaunched) {
      launch();
    }
  }

  function onKeyDown(e) {
    if (isBlockedTarget(e.target)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      keys.right = true;
    } else if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) launch();
    }
  }

  function onKeyUp(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  }

  function onWindowBlur() {
    keys.left = false;
    keys.right = false;
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(boardBox);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);

  function restart() {
    state.bricks = fullWave();
    state.lives = BRICKS_LIVES;
    state.speed = BALL_SPEED_START;
    state.score = 0;
    state.isStarted = false;
    state.isGameOver = false;
    state.isPaused = false;
    lastFrameMs = 0;
    keys.left = false;
    keys.right = false;
    resetBall();
    emitHud();
    render();
  }

  function pause() {
    if (state.isStarted && !state.isGameOver && !state.isPaused) {
      state.isPaused = true;
      lastFrameMs = 0;
      keys.left = false;
      keys.right = false;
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
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    stageEl.textContent = '';
  }

  resizeCanvas();
  emitHud();
  rafId = requestAnimationFrame(loop);

  return { restart, pause, resume, destroy };
}
