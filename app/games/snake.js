/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

import { MORPHE_PALETTE } from './config.js';

// Hằng số lưới và nhịp tick theo SnakeGame.kt
const SNAKE_GRID = 20;
const SWIPE_THRESHOLD = 30;

const SNAKE_BG = '#0B1A2E';
const SNAKE_GRID_LINE = 'rgba(255, 255, 255, 0.055)';
const SNAKE_HEAD = MORPHE_PALETTE.brandTeal;
const SNAKE_BODY = MORPHE_PALETTE.brandBlue;
const SNAKE_FOOD = '#5CE8E7';

const OPPOSITE = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

function isBlockedTarget(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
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
  canvas.setAttribute('aria-label', 'Sân chơi Snake');

  const promptEl = document.createElement('div');
  promptEl.className = 'game-start-prompt';
  const promptSpan = document.createElement('span');
  promptSpan.textContent = 'Vuốt hoặc nhấn phím mũi tên để bắt đầu';
  promptEl.appendChild(promptSpan);

  boardBox.append(canvas, promptEl);
  stageEl.appendChild(boardBox);

  const ctx = canvas.getContext('2d');
  let width = 320;
  let height = 320;
  let rafId = 0;
  let lastFrameMs = 0;
  let accMs = 0;
  let destroyed = false;

  const state = {
    snake: [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ],
    food: { x: 15, y: 10 },
    direction: 'RIGHT',
    dirQueue: [],
    score: 0,
    isStarted: false,
    isGameOver: false,
    isPaused: false,
  };

  function getTickMs() {
    return Math.max(80, 180 - state.score * 5);
  }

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

  function queueDirection(dir) {
    if (state.isGameOver || state.isPaused) return;
    const wasStarted = state.isStarted;
    if (!state.isStarted) {
      state.isStarted = true;
      lastFrameMs = 0;
      accMs = 0;
    }

    const lastPlanned = state.dirQueue.length > 0
      ? state.dirQueue[state.dirQueue.length - 1]
      : state.direction;

    if (dir !== OPPOSITE[lastPlanned] && dir !== lastPlanned && state.dirQueue.length < 2) {
      state.dirQueue.push(dir);
    }

    if (!wasStarted) emitHud();
  }

  function spawnFood() {
    const occupied = new Set(state.snake.map((s) => `${s.x},${s.y}`));
    const empty = [];
    for (let x = 0; x < SNAKE_GRID; x++) {
      for (let y = 0; y < SNAKE_GRID; y++) {
        if (!occupied.has(`${x},${y}`)) empty.push({ x, y });
      }
    }
    if (empty.length > 0) {
      state.food = empty[Math.floor(Math.random() * empty.length)];
    }
  }

  function tick() {
    if (!state.isStarted || state.isGameOver || state.isPaused) return;

    if (state.dirQueue.length > 0) {
      state.direction = state.dirQueue.shift();
    }

    const head = state.snake[0];
    let nx = head.x;
    let ny = head.y;
    if (state.direction === 'UP') ny -= 1;
    else if (state.direction === 'DOWN') ny += 1;
    else if (state.direction === 'LEFT') nx -= 1;
    else if (state.direction === 'RIGHT') nx += 1;

    const hitSelf = state.snake.some((seg) => seg.x === nx && seg.y === ny);
    if (nx < 0 || nx >= SNAKE_GRID || ny < 0 || ny >= SNAKE_GRID || hitSelf) {
      state.isGameOver = true;
      emitHud();
      onGameOver(state.score);
      return;
    }

    const ateFood = nx === state.food.x && ny === state.food.y;
    const nextSnake = [{ x: nx, y: ny }, ...state.snake];
    if (!ateFood) nextSnake.pop();
    state.snake = nextSnake;

    if (ateFood) {
      state.score += 1;
      spawnFood();
      emitHud();
    }
  }

  function render() {
    const w = width;
    const h = height;
    const cellW = w / SNAKE_GRID;
    const cellH = h / SNAKE_GRID;
    const pad = cellW * 0.1;
    const corner = cellW * 0.3;

    ctx.fillStyle = SNAKE_BG;
    ctx.fillRect(0, 0, w, h);

    // Lưới nền
    ctx.strokeStyle = SNAKE_GRID_LINE;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 0; i <= SNAKE_GRID; i++) {
      const gx = i * cellW;
      const gy = i * cellH;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
    }
    ctx.stroke();

    // Mồi
    ctx.fillStyle = SNAKE_FOOD;
    ctx.beginPath();
    ctx.arc(
      state.food.x * cellW + cellW / 2,
      state.food.y * cellH + cellH / 2,
      Math.max(2, cellW / 2 - pad),
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Thân rắn và đầu rắn
    for (let i = 0; i < state.snake.length; i++) {
      const seg = state.snake[i];
      ctx.fillStyle = i === 0 ? SNAKE_HEAD : SNAKE_BODY;
      drawRoundedRect(
        ctx,
        seg.x * cellW + pad,
        seg.y * cellH + pad,
        cellW - pad * 2,
        cellH - pad * 2,
        corner
      );
    }
  }

  function loop(nowMs) {
    if (destroyed) return;
    if (state.isStarted && !state.isGameOver && !state.isPaused) {
      const dtSec = lastFrameMs === 0 ? 0.016 : Math.min(50, Math.max(1, nowMs - lastFrameMs)) / 1000;
      lastFrameMs = nowMs;
      accMs += dtSec * 1000;
      let stepMs = getTickMs();
      while (accMs >= stepMs && state.isStarted && !state.isGameOver && !state.isPaused) {
        accMs -= stepMs;
        tick();
        stepMs = getTickMs();
      }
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

  // Điều khiển vuốt cảm ứng / kéo chuột
  let pointerId = null;
  let dragX = 0;
  let dragY = 0;
  let lastX = 0;
  let lastY = 0;

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    pointerId = e.pointerId;
    dragX = 0;
    dragY = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(pointerId); } catch { /* bỏ qua */ }
    }
  }

  function onPointerMove(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    dragX += e.clientX - lastX;
    dragY += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function onPointerUp(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    pointerId = null;
    if (Math.abs(dragX) > Math.abs(dragY)) {
      if (dragX > SWIPE_THRESHOLD) queueDirection('RIGHT');
      else if (dragX < -SWIPE_THRESHOLD) queueDirection('LEFT');
    } else {
      if (dragY > SWIPE_THRESHOLD) queueDirection('DOWN');
      else if (dragY < -SWIPE_THRESHOLD) queueDirection('UP');
    }
  }

  function onKeyDown(e) {
    if (isBlockedTarget(e.target)) return;
    let dir = null;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dir = 'UP';
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dir = 'DOWN';
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dir = 'LEFT';
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dir = 'RIGHT';

    if (dir) {
      e.preventDefault();
      queueDirection(dir);
    }
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(boardBox);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.snake = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    state.food = { x: 15, y: 10 };
    state.direction = 'RIGHT';
    state.dirQueue = [];
    state.score = 0;
    state.isStarted = false;
    state.isGameOver = false;
    state.isPaused = false;
    lastFrameMs = 0;
    accMs = 0;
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
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  resizeCanvas();
  emitHud();
  rafId = requestAnimationFrame(loop);

  return { restart, pause, resume, destroy };
}
