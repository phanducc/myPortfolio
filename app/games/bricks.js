// Phá gạch — chơi nối tiếp qua từng màn (Màn 1 → Màn 2 → ...), không hiện thanh chọn màn bên dưới, kèm vệt bóng và hạt vỡ mượt mà.

import { createCanvasStage, createLoop, isControlBlocked, blurActiveControl, roundedRectPath, createFx } from './kit.js';

const W = 480;
const H = 480;
const COLS = 8;
const MARGIN_X = 20;
const TOP_Y = 48;
const GAP = 6;
const BRICK_W = (W - MARGIN_X * 2 - GAP * (COLS - 1)) / COLS;
const BRICK_H = 22;

const PADDLE_H = 12;
const PADDLE_Y = 442;
const PADDLE_KEY_SPEED = 450;
const BALL_R = 7;
const MAX_LIVES = 3;

const LEVEL_DESIGNS = [
  {
    name: 'Tường khởi đầu',
    speed: 300,
    paddleW: 102,
    map: [
      '22222222',
      '11111111',
      '11111111',
      '11111111',
      '01111110',
    ],
  },
  {
    name: 'Kim tự tháp',
    speed: 330,
    paddleW: 96,
    map: [
      '00033000',
      '00222200',
      '02111120',
      '21122112',
      '11111111',
    ],
  },
  {
    name: 'Hai pháo đài',
    speed: 358,
    paddleW: 90,
    map: [
      '33300333',
      '22200222',
      '21200212',
      '11100111',
      '11111111',
      '01100110',
    ],
  },
  {
    name: 'Bàn cờ',
    speed: 384,
    paddleW: 86,
    map: [
      '30202030',
      '02030202',
      '20202020',
      '01020102',
      '10101010',
      '01010101',
    ],
  },
  {
    name: 'Kim cương',
    speed: 410,
    paddleW: 82,
    map: [
      '00033000',
      '00233200',
      '02133120',
      '21122112',
      '02111120',
      '00222200',
    ],
  },
  {
    name: 'Pháo đài thép',
    speed: 438,
    paddleW: 78,
    map: [
      '33333333',
      '22122122',
      '21222212',
      '11133111',
      '22011022',
      '33000033',
    ],
  },
];

function getLevelConfig(stageNum) {
  const idx = (stageNum - 1) % LEVEL_DESIGNS.length;
  const cycle = Math.floor((stageNum - 1) / LEVEL_DESIGNS.length);
  const base = LEVEL_DESIGNS[idx];
  return {
    name: cycle > 0 ? `${base.name} +${cycle}` : base.name,
    speed: Math.min(520, base.speed + cycle * 40),
    paddleW: Math.max(66, base.paddleW - cycle * 6),
    map: base.map,
    cycle,
  };
}

function buildWall(stageNum) {
  const cfg = getLevelConfig(stageNum);
  const bricks = [];
  for (let r = 0; r < cfg.map.length; r++) {
    const rowStr = cfg.map[r];
    for (let c = 0; c < COLS; c++) {
      const ch = rowStr[c];
      if (!ch || ch === '0') continue;
      let hp = Number.parseInt(ch, 10);
      if (cfg.cycle > 0 && hp < 3 && r < 2) hp = Math.min(3, hp + 1);
      bricks.push({
        x: MARGIN_X + c * (BRICK_W + GAP),
        y: TOP_Y + r * (BRICK_H + GAP),
        hp,
        maxHp: hp,
        tier: r,
        hitFlash: 0,
      });
    }
  }
  return { bricks, cfg };
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const stage = createCanvasStage(stageEl, {
    logicalW: W,
    logicalH: H,
    ariaLabel: 'Sân chơi Phá gạch nhiều màn',
    promptText: 'Màn 1 · Tường khởi đầu — Chạm hoặc Space để phóng bóng',
  });
  const { canvas, ctx } = stage;
  const fx = createFx();

  const keys = { left: false, right: false };

  const state = {
    paddleX: W / 2,
    paddleW: 102,
    paddleRecoil: 0,
    ballX: W / 2,
    ballY: PADDLE_Y - BALL_R - 1,
    trail: [],
    vx: 0,
    vy: 0,
    ballSpeed: 300,
    bricks: [],
    wave: 1,
    levelName: LEVEL_DESIGNS[0].name,
    lives: MAX_LIVES,
    score: 0,
    started: false,
    launched: false,
    paused: false,
    over: false,
  };

  function pushHud() {
    stage.setPromptText(`Màn ${state.wave} · ${state.levelName} — Chạm hoặc Space để phóng bóng`);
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
    const half = state.paddleW / 2;
    state.paddleX = Math.max(half + 4, Math.min(W - half - 4, x));
    if (!state.launched) state.ballX = state.paddleX;
  }

  function parkBall() {
    state.launched = false;
    state.trail = [];
    state.ballX = state.paddleX;
    state.ballY = PADDLE_Y - BALL_R - 1;
    state.vx = 0;
    state.vy = 0;
  }

  function loadStage(stageNum, { resetRun = false } = {}) {
    const { bricks, cfg } = buildWall(stageNum);
    state.wave = stageNum;
    state.levelName = cfg.name;
    state.ballSpeed = cfg.speed;
    state.paddleW = cfg.paddleW;
    state.bricks = bricks;
    if (resetRun) {
      state.lives = MAX_LIVES;
      state.score = 0;
      state.started = false;
      state.paused = false;
      state.over = false;
      fx.clear();
    } else {
      fx.flash(0.22);
      fx.popup(W / 2, H * 0.42, `MÀN ${stageNum} · ${cfg.name.toUpperCase()}`, { size: 18, life: 1.1, dy: -22 });
      fx.burst(W * 0.3, H * 0.35, { count: 10, speed: 150, life: 0.5, size: 3.5, gravity: 180 });
      fx.burst(W * 0.7, H * 0.35, { count: 10, speed: 150, life: 0.5, size: 3.5, gravity: 180 });
    }
    state.paddleX = W / 2;
    state.paddleRecoil = 0;
    keys.left = false;
    keys.right = false;
    parkBall();
    loop.resetClock();
    pushHud();
    draw();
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
    fx.update(dt);
    state.paddleRecoil += (0 - state.paddleRecoil) * Math.min(1, dt * 18);
    for (const b of state.bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
    }

    if (state.over || state.paused) return;

    if (keys.left) clampPaddle(state.paddleX - PADDLE_KEY_SPEED * dt);
    if (keys.right) clampPaddle(state.paddleX + PADDLE_KEY_SPEED * dt);

    if (!state.launched) return;

    state.trail.push({ x: state.ballX, y: state.ballY });
    if (state.trail.length > 7) state.trail.shift();

    const prevX = state.ballX;
    state.ballX += state.vx * dt;
    state.ballY += state.vy * dt;

    if (state.ballX - BALL_R < 0) {
      state.ballX = BALL_R;
      state.vx = Math.abs(state.vx);
      fx.puff(BALL_R, state.ballY, { vx: 35, vy: 0, life: 0.18, size: 2.5, alpha: 0.5 });
    } else if (state.ballX + BALL_R > W) {
      state.ballX = W - BALL_R;
      state.vx = -Math.abs(state.vx);
      fx.puff(W - BALL_R, state.ballY, { vx: -35, vy: 0, life: 0.18, size: 2.5, alpha: 0.5 });
    }
    if (state.ballY - BALL_R < 0) {
      state.ballY = BALL_R;
      state.vy = Math.abs(state.vy);
      fx.puff(state.ballX, BALL_R, { vx: 0, vy: 35, life: 0.18, size: 2.5, alpha: 0.5 });
    }

    // Bật thanh đỡ có độ nhún nhẹ
    const half = state.paddleW / 2;
    if (
      state.vy > 0 &&
      state.ballY + BALL_R >= PADDLE_Y &&
      state.ballY - BALL_R <= PADDLE_Y + PADDLE_H &&
      state.ballX + BALL_R >= state.paddleX - half &&
      state.ballX - BALL_R <= state.paddleX + half
    ) {
      const hitPos = Math.max(-1, Math.min(1, (state.ballX - state.paddleX) / half));
      const bounceRad = hitPos * 1.12;
      state.vx = state.ballSpeed * Math.sin(bounceRad);
      state.vy = -state.ballSpeed * Math.cos(bounceRad);
      state.ballY = PADDLE_Y - BALL_R - 0.5;
      state.paddleRecoil = 3.2;
      fx.burst(state.ballX, PADDLE_Y, { count: 5, speed: 80, life: 0.22, size: 2.4, square: false, alpha: 0.65 });
    }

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
        b.hitFlash = 1;
        const gained = b.hp === 0 ? 15 * b.maxHp : 5;
        state.score += gained;
        const cx = b.x + BRICK_W / 2;
        const cy = b.y + BRICK_H / 2;
        if (b.hp === 0) {
          fx.burst(cx, cy, { count: 9, speed: 145, life: 0.36, size: 3.4, gravity: 240, square: true });
          fx.popup(cx, cy - 6, `+${gained}`, { size: 13, life: 0.55, dy: -26 });
        } else {
          fx.burst(cx, cy, { count: 4, speed: 95, life: 0.24, size: 2.5, gravity: 180, square: true });
        }
        pushHud();
      }
      if (b.hp > 0) remaining += 1;
    }

    if (remaining === 0) {
      state.score += 100 * state.wave;
      if (state.wave % 2 === 0 && state.lives < MAX_LIVES) state.lives += 1;
      loadStage(state.wave + 1, { resetRun: false });
      return;
    }

    if (state.ballY - BALL_R > H) {
      state.lives -= 1;
      fx.shake(5, 0.2);
      fx.flash(0.2);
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
    const shook = fx.applyShake(ctx);
    ctx.fillStyle = '#070707';
    ctx.fillRect(-10, -10, W + 20, H + 20);

    for (const b of state.bricks) {
      if (b.hp <= 0) continue;
      roundedRectPath(ctx, b.x, b.y, BRICK_W, BRICK_H, 4);
      if (b.hp === 3) {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x + 3.5, b.y + 3.5, BRICK_W - 7, BRICK_H - 7);
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(b.x + BRICK_W / 2, b.y + BRICK_H / 2, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.hp === 2) {
        ctx.fillStyle = '#e5e5e5';
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(b.x + 4, b.y + 4, BRICK_W - 8, BRICK_H - 8);
      } else if (b.maxHp >= 2) {
        ctx.fillStyle = '#a8a8a8';
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(b.x + BRICK_W * 0.3, b.y + 2);
        ctx.lineTo(b.x + BRICK_W * 0.5, b.y + BRICK_H * 0.55);
        ctx.lineTo(b.x + BRICK_W * 0.66, b.y + BRICK_H - 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = b.tier % 2 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (b.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(b.hitFlash * 0.65).toFixed(3)})`;
        roundedRectPath(ctx, b.x, b.y, BRICK_W, BRICK_H, 4);
        ctx.fill();
      }
    }

    // Vệt quỹ đạo bóng
    for (let i = 0; i < state.trail.length; i++) {
      const pt = state.trail[i];
      const frac = (i + 1) / state.trail.length;
      ctx.fillStyle = `rgba(255, 255, 255, ${(frac * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BALL_R * (0.45 + 0.45 * frac), 0, Math.PI * 2);
      ctx.fill();
    }

    // Thanh đỡ có độ nhún
    ctx.fillStyle = '#ffffff';
    roundedRectPath(ctx, state.paddleX - state.paddleW / 2, PADDLE_Y + state.paddleRecoil, state.paddleW, PADDLE_H, 6);
    ctx.fill();

    // Bóng
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(state.ballX, state.ballY, BALL_R, 0, Math.PI * 2);
    ctx.fill();

    fx.draw(ctx, W, H);
    if (shook) ctx.restore();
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
    blurActiveControl();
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
    loadStage(1, { resetRun: true });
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
      blurActiveControl();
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
