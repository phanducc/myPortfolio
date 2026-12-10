// Rắn săn mồi — phiên bản 16×16 tối giản đen trắng tự viết cho myPortfolio.

import { createCanvasStage, createLoop, isControlBlocked, blurActiveControl, bindSwipe, roundedRectPath } from './kit.js';

const GRID = 16;
const SIZE = 480;
const CELL = SIZE / GRID;

const VEC = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const REVERSE = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const stage = createCanvasStage(stageEl, {
    logicalW: SIZE,
    logicalH: SIZE,
    ariaLabel: 'Sân chơi Rắn săn mồi 16 nhân 16',
    promptText: 'Nhấn phím mũi tên hoặc vuốt để bắt đầu',
  });
  const { canvas, ctx } = stage;

  const state = {
    body: [],
    food: { x: 12, y: 8 },
    dir: 'RIGHT',
    queue: [],
    score: 0,
    acc: 0,
    pulse: 0,
    started: false,
    paused: false,
    over: false,
  };

  function stepIntervalSec() {
    return Math.max(0.072, 0.155 - state.score * 0.003);
  }

  function pushHud() {
    stage.setPromptVisible(!state.started && !state.over);
    onHudUpdate({
      score: state.score,
      stats: [{ label: 'Độ dài', value: state.body.length }],
      isPlaying: state.started && !state.over && !state.paused,
      isPaused: state.paused,
      isGameOver: state.over,
    });
  }

  function placeFood() {
    const taken = new Set(state.body.map((p) => `${p.x}:${p.y}`));
    const free = [];
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (!taken.has(`${x}:${y}`)) free.push({ x, y });
      }
    }
    if (free.length === 0) {
      state.over = true;
      pushHud();
      onGameOver(state.score, { won: true });
      return;
    }
    state.food = free[Math.floor(Math.random() * free.length)];
  }

  function requestDir(nextDir) {
    if (state.over || state.paused) return;
    if (!state.started) {
      state.started = true;
      state.acc = 0;
      loop.resetClock();
    }
    const base = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
    if (nextDir !== base && nextDir !== REVERSE[base] && state.queue.length < 2) {
      state.queue.push(nextDir);
    }
    pushHud();
  }

  function advance() {
    if (state.queue.length > 0) {
      state.dir = state.queue.shift();
    }
    const head = state.body[0];
    const delta = VEC[state.dir];
    const nx = head.x + delta.x;
    const ny = head.y + delta.y;

    if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) {
      state.over = true;
      pushHud();
      onGameOver(state.score, { won: false });
      return;
    }

    const willEat = nx === state.food.x && ny === state.food.y;
    const checkLen = willEat ? state.body.length : state.body.length - 1;
    for (let i = 0; i < checkLen; i++) {
      if (state.body[i].x === nx && state.body[i].y === ny) {
        state.over = true;
        pushHud();
        onGameOver(state.score, { won: false });
        return;
      }
    }

    state.body.unshift({ x: nx, y: ny });
    if (willEat) {
      state.score += 1;
      placeFood();
      pushHud();
    } else {
      state.body.pop();
    }
  }

  function draw() {
    ctx.fillStyle = '#070707';
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Lưới chấm tinh tế ở giao điểm ô
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let y = 1; y < GRID; y++) {
      for (let x = 1; x < GRID; x++) {
        ctx.fillRect(x * CELL - 0.75, y * CELL - 0.75, 1.5, 1.5);
      }
    }

    // Mồi dạng hình thoi nhịp sáng
    const fx = state.food.x * CELL + CELL / 2;
    const fy = state.food.y * CELL + CELL / 2;
    const fr = CELL * (0.28 + 0.04 * Math.sin(state.pulse * 5));
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-fr, -fr, fr * 2, fr * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-fr - 3, -fr - 3, (fr + 3) * 2, (fr + 3) * 2);
    ctx.restore();

    // Thân rắn giảm nhẹ độ sáng dần về đuôi
    const len = state.body.length;
    for (let i = len - 1; i >= 0; i--) {
      const seg = state.body[i];
      const pad = i === 0 ? 2 : 3.5;
      const ratio = len > 1 ? 1 - (i / len) * 0.45 : 1;
      ctx.fillStyle = i === 0 ? '#ffffff' : `rgba(255, 255, 255, ${ratio.toFixed(2)})`;
      roundedRectPath(ctx, seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, i === 0 ? 7 : 5);
      ctx.fill();

      // Mắt định hướng trên đầu rắn
      if (i === 0) {
        const cx = seg.x * CELL + CELL / 2;
        const cy = seg.y * CELL + CELL / 2;
        const v = VEC[state.dir];
        const px = -v.y;
        const py = v.x;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(cx + v.x * 5 + px * 5, cy + v.y * 5 + py * 5, 2.4, 0, Math.PI * 2);
        ctx.arc(cx + v.x * 5 - px * 5, cy + v.y * 5 - py * 5, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const loop = createLoop((dt) => {
    state.pulse += dt;
    if (state.started && !state.paused && !state.over) {
      state.acc += dt;
      let stepSec = stepIntervalSec();
      while (state.acc >= stepSec && !state.over) {
        state.acc -= stepSec;
        advance();
        stepSec = stepIntervalSec();
      }
    }
    draw();
  });
  stage.setOnResize(draw);

  const unbindSwipe = bindSwipe(canvas, { threshold: 26, onSwipe: requestDir });

  function onKeyDown(e) {
    if (isControlBlocked(e.target)) return;
    let next = null;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') next = 'UP';
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') next = 'DOWN';
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') next = 'LEFT';
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') next = 'RIGHT';
    if (next) {
      e.preventDefault();
      requestDir(next);
    }
  }

  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.body = [
      { x: 6, y: 8 },
      { x: 5, y: 8 },
      { x: 4, y: 8 },
    ];
    state.food = { x: 12, y: 8 };
    state.dir = 'RIGHT';
    state.queue = [];
    state.score = 0;
    state.acc = 0;
    state.started = false;
    state.paused = false;
    state.over = false;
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
    unbindSwipe();
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  restart();
  loop.start();

  return { restart, pause, resume, destroy };
}
