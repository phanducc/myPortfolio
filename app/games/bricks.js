// Phá gạch (Breakout) — tường 8×6 có hàng giáp 2 lần chạm, đen trắng tự viết cho myPortfolio.

import { createCanvasStage, createLoop, isControlBlocked, roundedRectPath } from './kit.js';

const W = 480;
const H = 480;
const COLS = 8;
const ROWS = 6;
const MARGIN_X = 20;
const TOP_Y = 50;
const GAP = 6;
const BRICK_W = (W - MARGIN_X * 2 - GAP * (COLS - 1)) / COLS;
const BRICK_H = 22;

const PADDLE_W = 96;
const PADDLE_H = 12;
const PADDLE_Y = 442;
const PADDLE_KEY_SPEED = 430;
const BALL_R = 7;
const BASE_BALL_SPEED = 310;
const MAX_BALL_SPEED = 490;
const MAX_LIVES = 3;

function buildWall(stageNum) {
  const bricks = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // Hai hàng trên cùng có 2 giáp (tăng dần theo màn)
      const armored = r < Math.min(4, 1 + stageNum);
      bricks.push({
        x: MARGIN_X + c * (BRICK_W + GAP),
        y: TOP_Y + r * (BRICK_H + GAP),
        hp: armored ? 2 : 1,
        maxHp: armored ? 2 : 1,
        tier: r,
      });
    }
  }
  return bricks;
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const stage = createCanvasStage(stageEl, {
    logicalW: W,
    logicalH: H,
    ariaLabel: 'Sân chơi Phá gạch',
    promptText: 'Chạm hoặc nhấn Space để phóng bóng',
  });
  const { canvas, ctx } = stage;

  const keys = { left: false, right: false };

  const state = {
    paddleX: W / 2,
    ballX: W / 2,
    ballY: PADDLE_Y - BALL_R - 1,
    vx: 0,
    vy: 0,
    ballSpeed: BASE_BALL_SPEED,
    bricks: [],
    wave: 1,
    lives: MAX_LIVES,
    score: 0,
    started: false,
    launched: false,
    paused: false,
    over: false,
  };

  function pushHud() {
    stage.setPromptVisible(!state.launched && !state.over);
    onHudUpdate({
      score: state.score,
      stats: [
        { label: 'Màn', value: state.wave },
        { label: 'Mạng', value: state.lives, of: MAX_LIVES },
      ],
      isPlaying: state.started && !state.over && !state.paused,
      isPaused: state.paused,
      isGameOver: state.over,
    });
  }

  function clampPaddle(x) {
    state.paddleX = Math.max(PADDLE_W / 2 + 4, Math.min(W - PADDLE_W / 2 - 4, x));
    if (!state.launched) state.ballX = state.paddleX;
  }

  function parkBall() {
    state.launched = false;
    state.ballX = state.paddleX;
    state.ballY = PADDLE_Y - BALL_R - 1;
    state.vx = 0;
    state.vy = 0;
  }

  function launchBall() {
    if (state.over || state.paused || state.launched) return;
    state.started = true;
    state.launched = true;
    const angle = (Math.random() < 0.5 ? -1 : 1) * 0.42;
    state.vx = state.ballSpeed * Math.sin(angle);
    state.vy = -state.ballSpeed * Math.cos(angle);
    loop.resetClock();
    pushHud();
  }

  function step(dt) {
    if (state.over || state.paused) return;

    if (keys.left) clampPaddle(state.paddleX - PADDLE_KEY_SPEED * dt);
    if (keys.right) clampPaddle(state.paddleX + PADDLE_KEY_SPEED * dt);

    if (!state.launched) return;

    const prevX = state.ballX;
    const prevY = state.ballY;
    state.ballX += state.vx * dt;
    state.ballY += state.vy * dt;

    // Bật tường trái / phải / trên
    if (state.ballX - BALL_R < 0) {
      state.ballX = BALL_R;
      state.vx = Math.abs(state.vx);
    } else if (state.ballX + BALL_R > W) {
      state.ballX = W - BALL_R;
      state.vx = -Math.abs(state.vx);
    }
    if (state.ballY - BALL_R < 0) {
      state.ballY = BALL_R;
      state.vy = Math.abs(state.vy);
    }

    // Bật thanh đỡ
    if (
      state.vy > 0 &&
      state.ballY + BALL_R >= PADDLE_Y &&
      state.ballY - BALL_R <= PADDLE_Y + PADDLE_H &&
      state.ballX + BALL_R >= state.paddleX - PADDLE_W / 2 &&
      state.ballX - BALL_R <= state.paddleX + PADDLE_W / 2
    ) {
      const hitPos = Math.max(-1, Math.min(1, (state.ballX - state.paddleX) / (PADDLE_W / 2)));
      const bounceRad = hitPos * 1.1;
      state.vx = state.ballSpeed * Math.sin(bounceRad);
      state.vy = -state.ballSpeed * Math.cos(bounceRad);
      state.ballY = PADDLE_Y - BALL_R - 0.5;
    }

    // Va chạm gạch
    let remaining = 0;
    let bounced = false;
    for (const b of state.bricks) {
      if (b.hp <= 0) continue;
      if (
        !bounced &&
        state.ballX + BALL_R > b.x &&
        state.ballX - BALL_R < b.x + BRICK_W &&
        state.ballY + BALL_R > b.y &&
        state.ballY - BALL_R < b.y + BRICK_H
      ) {
        bounced = true;
        const fromLeft = prevX + BALL_R <= b.x;
        const fromRight = prevX - BALL_R >= b.x + BRICK_W;
        if (fromLeft || fromRight) state.vx = -state.vx;
        else state.vy = -state.vy;

        b.hp -= 1;
        state.score += b.hp === 0 ? 15 : 5;
        pushHud();
      }
      if (b.hp > 0) remaining += 1;
    }

    if (remaining === 0) {
      state.wave += 1;
      state.score += 100;
      state.ballSpeed = Math.min(MAX_BALL_SPEED, BASE_BALL_SPEED + (state.wave - 1) * 32);
      state.bricks = buildWall(state.wave);
      parkBall();
      pushHud();
      return;
    }

    // Rơi qua đáy
    if (state.ballY - BALL_R > H) {
      state.lives -= 1;
      if (state.lives <= 0) {
        state.over = true;
        pushHud();
        onGameOver(state.score, { won: false });
      } else {
        parkBall();
        pushHud();
      }
    }
  }

  function draw() {
    ctx.fillStyle = '#070707';
    ctx.fillRect(0, 0, W, H);

    // Gạch phân biệt theo giáp (đặc trắng / nứt / viền rỗng)
    for (const b of state.bricks) {
      if (b.hp <= 0) continue;
      roundedRectPath(ctx, b.x, b.y, BRICK_W, BRICK_H, 4);
      if (b.hp === 2) {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x + 4, b.y + 4, BRICK_W - 8, BRICK_H - 8);
      } else if (b.maxHp === 2) {
        // Gạch giáp đã nứt sau 1 lần chạm
        ctx.fillStyle = '#b8b8b8';
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(b.x + BRICK_W * 0.32, b.y + 2);
        ctx.lineTo(b.x + BRICK_W * 0.52, b.y + BRICK_H * 0.55);
        ctx.lineTo(b.x + BRICK_W * 0.65, b.y + BRICK_H - 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = b.tier % 2 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // Thanh đỡ
    ctx.fillStyle = '#ffffff';
    roundedRectPath(ctx, state.paddleX - PADDLE_W / 2, PADDLE_Y, PADDLE_W, PADDLE_H, 6);
    ctx.fill();

    // Bóng
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
    ctx.fill();
  }

  const loop = createLoop((dt) => {
    step(dt);
    draw();
  });
  stage.setOnResize(draw);

  function mapClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return state.paddleX;
    return ((clientX - rect.left) / rect.width) * W;
  }

  let pointerActive = false;
  let movedPx = 0;
  let startClientX = 0;

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    pointerActive = true;
    movedPx = 0;
    startClientX = e.clientX;
    clampPaddle(mapClientX(e.clientX));
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    }
  }

  function onPointerMove(e) {
    if (!pointerActive && e.pointerType !== 'mouse') return;
    if (state.over || state.paused) return;
    if (pointerActive) movedPx = Math.max(movedPx, Math.abs(e.clientX - startClientX));
    if (pointerActive || state.launched) {
      clampPaddle(mapClientX(e.clientX));
    }
  }

  function onPointerUp() {
    if (!pointerActive) return;
    pointerActive = false;
    if (movedPx < 10 && !state.launched) launchBall();
  }

  function onKeyDown(e) {
    if (isControlBlocked(e.target)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      keys.right = true;
    } else if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) launchBall();
    }
  }

  function onKeyUp(e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  }

  function onBlur() {
    keys.left = false;
    keys.right = false;
    pointerActive = false;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function restart() {
    state.wave = 1;
    state.lives = MAX_LIVES;
    state.score = 0;
    state.ballSpeed = BASE_BALL_SPEED;
    state.bricks = buildWall(1);
    state.paddleX = W / 2;
    state.started = false;
    state.paused = false;
    state.over = false;
    keys.left = false;
    keys.right = false;
    parkBall();
    loop.resetClock();
    pushHud();
    draw();
  }

  function pause() {
    if (state.started && !state.over && !state.paused) {
      state.paused = true;
      keys.left = false;
      keys.right = false;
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
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    stageEl.textContent = '';
  }

  restart();
  loop.start();

  return { restart, pause, resume, destroy };
}
