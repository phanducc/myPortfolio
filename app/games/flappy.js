/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

// Hằng số vật lý và hitbox giữ nguyên theo FlappyGame.kt
const BIRD_X = 0.22;        // tỷ lệ theo chiều rộng canvas
const BIRD_RADIUS = 0.05;   // tỷ lệ theo chiều cao canvas
const PIPE_WIDTH = 0.15;    // tỷ lệ theo chiều rộng canvas
const PIPE_GAP = 0.30;      // khe hở theo chiều cao canvas
const PIPE_SPEED = 0.32;    // chiều rộng canvas / giây
const PIPE_SPACING = 0.64;  // khoảng cách mép trái giữa hai ống liên tiếp
const GRAVITY = 2.0;        // tỷ lệ chiều cao / giây^2
const TAP_IMPULSE = -0.65;  // tỷ lệ chiều cao / giây (hướng lên)
const HIT_SHRINK = 0.75;    // thu nhỏ bán kính va chạm cho dễ chịu

const SKY_COLOR = '#70C5CE';
const GROUND_COLOR = '#DED895';
const PIPE_FILL = '#73C02A';
const PIPE_CAP = '#5A9820';
const BIRD_BODY = '#FDD835';
const BIRD_BEAK = '#FF8F00';
const PUPIL_COLOR = '#212121';

function isBlockedTarget(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Sân chơi Flappy');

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
    birdY: 0.45,
    velocity: 0,
    pipes: [],
    score: 0,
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
    state.velocity = TAP_IMPULSE;
    if (!wasStarted) emitHud();
  }

  function step(dt) {
    if (!state.isStarted || state.isGameOver || state.isPaused) return;

    state.velocity += GRAVITY * dt;
    state.birdY += state.velocity * dt;

    if (state.birdY - BIRD_RADIUS < 0 || state.birdY + BIRD_RADIUS > 1) {
      triggerGameOver();
      return;
    }

    if (state.pipes.length === 0 || state.pipes[state.pipes.length - 1].x <= 1.05 - PIPE_SPACING) {
      state.pipes.push({
        x: 1.05,
        gapCenter: Math.random() * 0.38 + 0.26,
        passed: false,
      });
    }

    const hitR = BIRD_RADIUS * HIT_SHRINK;
    let hit = false;
    let scored = false;
    const nextPipes = [];

    for (let i = 0; i < state.pipes.length; i++) {
      const pipe = state.pipes[i];
      const nx = pipe.x - PIPE_SPEED * dt;
      if (nx + PIPE_WIDTH < 0) continue;

      let passed = pipe.passed;
      if (!passed && nx + PIPE_WIDTH < BIRD_X) {
        passed = true;
        state.score += 1;
        scored = true;
      }

      if (BIRD_X + hitR > nx && BIRD_X - hitR < nx + PIPE_WIDTH) {
        const gapTop = pipe.gapCenter - PIPE_GAP / 2;
        const gapBottom = pipe.gapCenter + PIPE_GAP / 2;
        if (state.birdY - hitR < gapTop || state.birdY + hitR > gapBottom) {
          hit = true;
        }
      }

      nextPipes.push({ x: nx, gapCenter: pipe.gapCenter, passed });
    }

    state.pipes = nextPipes;
    if (scored) emitHud();
    if (hit) triggerGameOver();
  }

  function render() {
    const w = width;
    const h = height;
    const capH = h * 0.035;
    const capExtra = w * 0.022;

    // Nền trời
    ctx.fillStyle = SKY_COLOR;
    ctx.fillRect(0, 0, w, h);

    // Mặt đất
    ctx.fillStyle = GROUND_COLOR;
    ctx.fillRect(0, h * 0.94, w, h * 0.06);

    // Các cặp ống
    for (let i = 0; i < state.pipes.length; i++) {
      const pipe = state.pipes[i];
      const pLeft = pipe.x * w;
      const pW = PIPE_WIDTH * w;
      const gapTop = (pipe.gapCenter - PIPE_GAP / 2) * h;
      const gapBottom = (pipe.gapCenter + PIPE_GAP / 2) * h;

      if (gapTop > 0) {
        ctx.fillStyle = PIPE_FILL;
        ctx.fillRect(pLeft, 0, pW, gapTop);
        ctx.fillStyle = PIPE_CAP;
        ctx.fillRect(pLeft - capExtra, gapTop - capH, pW + capExtra * 2, capH);
      }

      if (gapBottom < h) {
        ctx.fillStyle = PIPE_FILL;
        ctx.fillRect(pLeft, gapBottom, pW, h - gapBottom);
        ctx.fillStyle = PIPE_CAP;
        ctx.fillRect(pLeft - capExtra, gapBottom, pW + capExtra * 2, capH);
      }
    }

    // Chim
    const bx = BIRD_X * w;
    const by = state.birdY * h;
    const br = BIRD_RADIUS * h;
    const angleDeg = Math.max(-25, Math.min(90, state.velocity * 50));

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate((angleDeg * Math.PI) / 180);

    // Thân
    ctx.fillStyle = BIRD_BODY;
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fill();

    // Mắt
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(br * 0.3, -br * 0.15, br * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PUPIL_COLOR;
    ctx.beginPath();
    ctx.arc(br * 0.38, -br * 0.15, br * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Mỏ
    ctx.fillStyle = BIRD_BEAK;
    ctx.beginPath();
    ctx.moveTo(br * 0.85, -br * 0.18);
    ctx.lineTo(br * 1.55, 0);
    ctx.lineTo(br * 0.85, br * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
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
    }
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(boardBox);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.birdY = 0.45;
    state.velocity = 0;
    state.pipes = [];
    state.score = 0;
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
