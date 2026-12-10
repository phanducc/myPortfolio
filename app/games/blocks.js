// Xếp khối 10×20 — 7-bag công bằng, bóng dự đoán (ghost), xem khối kế tiếp, đen trắng tự viết cho myPortfolio.

import { createCanvasStage, createLoop, isControlBlocked, shuffle, roundedRectPath } from './kit.js';

const COLS = 10;
const ROWS = 20;
const CELL = 26;
const W = COLS * CELL;
const H = ROWS * CELL;

// 7 khối tiêu chuẩn, mỗi khối có họa tiết hình học đen trắng riêng để dễ phân biệt
const SHAPES = [
  { id: 1, style: 'solid',   mat: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] }, // I
  { id: 2, style: 'frame',   mat: [[1,1],[1,1]] },                             // O
  { id: 3, style: 'dot',     mat: [[0,1,0],[1,1,1],[0,0,0]] },                 // T
  { id: 4, style: 'hatch',   mat: [[0,1,1],[1,1,0],[0,0,0]] },                 // S
  { id: 5, style: 'cross',   mat: [[1,1,0],[0,1,1],[0,0,0]] },                 // Z
  { id: 6, style: 'stripe',  mat: [[1,0,0],[1,1,1],[0,0,0]] },                 // J
  { id: 7, style: 'inset',   mat: [[0,0,1],[1,1,1],[0,0,0]] },                 // L
];

const LINE_REWARD = [0, 100, 300, 500, 800];
const WALL_OFFSETS = [0, -1, 1, -2, 2];

function rotateCW(mat) {
  const n = mat.length;
  const res = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      res[c][n - 1 - r] = mat[r][c];
    }
  }
  return res;
}

function makeEmptyGrid() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function drawStyledTile(ctx, id, x, y, size) {
  const style = SHAPES[id - 1]?.style || 'solid';
  const p = 1.5;
  const s = size - p * 2;
  roundedRectPath(ctx, x + p, y + p, s, s, 4);

  if (style === 'solid') {
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else if (style === 'frame') {
    ctx.fillStyle = '#e5e5e5';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, y + 5, size - 10, size - 10);
  } else if (style === 'dot') {
    ctx.fillStyle = '#d4d4d4';
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'hatch') {
    ctx.fillStyle = '#242424';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 4, y + size - 4);
    ctx.lineTo(x + size - 4, y + 4);
    ctx.stroke();
  } else if (style === 'cross') {
    ctx.fillStyle = '#1d1d1d';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5);
    ctx.lineTo(x + size - 5, y + size - 5);
    ctx.moveTo(x + size - 5, y + 5);
    ctx.lineTo(x + 5, y + size - 5);
    ctx.stroke();
  } else if (style === 'stripe') {
    ctx.fillStyle = '#b8b8b8';
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.fillRect(x + 4, y + size * 0.44, size - 8, 3);
  } else {
    ctx.fillStyle = '#2d2d2d';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + size * 0.32, y + size * 0.32, size * 0.36, size * 0.36);
  }
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const layout = document.createElement('div');
  layout.className = 'blocks-layout';

  // Thanh xem trước khối kế tiếp
  const nextBar = document.createElement('div');
  nextBar.className = 'blocks-next-bar';
  const nextLabel = document.createElement('span');
  nextLabel.className = 'blocks-next-label';
  nextLabel.textContent = 'Tiếp theo';
  const nextCanvas = document.createElement('canvas');
  nextCanvas.className = 'blocks-next-canvas';
  nextCanvas.width = 128;
  nextCanvas.height = 72;
  nextCanvas.setAttribute('aria-hidden', 'true');
  const nextCtx = nextCanvas.getContext('2d');
  nextBar.append(nextLabel, nextCanvas);

  layout.appendChild(nextBar);
  stageEl.appendChild(layout);

  const stage = createCanvasStage(layout, {
    logicalW: W,
    logicalH: H,
    boxClass: 'is-blocks',
    ariaLabel: 'Sân chơi Xếp khối 10 nhân 20',
    promptText: 'Nhấn phím hoặc chạm để bắt đầu',
  });
  const { canvas, ctx } = stage;

  // Hàng nút cảm ứng cho điện thoại
  const touchPad = document.createElement('div');
  touchPad.className = 'blocks-touch-pad';
  touchPad.setAttribute('aria-label', 'Điều khiển Xếp khối');

  const padButtons = [
    { act: 'left', icon: 'mi-left', text: 'Trái' },
    { act: 'rotate', icon: 'mi-rotate', text: 'Xoay' },
    { act: 'down', icon: 'mi-down', text: 'Xuống' },
    { act: 'drop', icon: 'mi-drop', text: 'Thả' },
    { act: 'right', icon: 'mi-right', text: 'Phải' },
  ];
  for (const item of padButtons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'blocks-pad-btn';
    btn.dataset.act = item.act;
    btn.setAttribute('aria-label', item.text);
    const ico = document.createElement('span');
    ico.className = `ico mi ${item.icon}`;
    ico.setAttribute('aria-hidden', 'true');
    const lb = document.createElement('span');
    lb.textContent = item.text;
    btn.append(ico, lb);
    touchPad.appendChild(btn);
  }
  layout.appendChild(touchPad);

  const state = {
    grid: makeEmptyGrid(),
    bag: [],
    current: null,
    nextId: 1,
    lines: 0,
    score: 0,
    dropAcc: 0,
    started: false,
    paused: false,
    over: false,
  };

  function getLevel() {
    return 1 + Math.floor(state.lines / 10);
  }

  function dropIntervalSec() {
    return Math.max(0.1, 0.72 * Math.pow(0.86, getLevel() - 1));
  }

  function pullFromBag() {
    if (state.bag.length === 0) {
      state.bag = shuffle([1, 2, 3, 4, 5, 6, 7]);
    }
    return state.bag.pop();
  }

  function pushHud() {
    stage.setPromptVisible(!state.started && !state.over);
    onHudUpdate({
      score: state.score,
      stats: [
        { label: 'Cấp', value: getLevel() },
        { label: 'Hàng', value: state.lines },
      ],
      isPlaying: state.started && !state.over && !state.paused,
      isPaused: state.paused,
      isGameOver: state.over,
    });
  }

  function hits(mat, ox, oy) {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const x = ox + c;
        const y = oy + r;
        if (x < 0 || x >= COLS || y >= ROWS) return true;
        if (y >= 0 && state.grid[y][x] !== 0) return true;
      }
    }
    return false;
  }

  function drawNextPreview() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    const shape = SHAPES[state.nextId - 1];
    if (!shape) return;
    const mat = shape.mat;
    let minR = 9, maxR = -1, minC = 9, maxC = -1;
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (mat[r][c]) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
      }
    }
    const pieceW = maxC - minC + 1;
    const pieceH = maxR - minR + 1;
    const cell = 24;
    const offX = (nextCanvas.width - pieceW * cell) / 2;
    const offY = (nextCanvas.height - pieceH * cell) / 2;
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (mat[r][c]) {
          drawStyledTile(nextCtx, shape.id, offX + (c - minC) * cell, offY + (r - minR) * cell, cell);
        }
      }
    }
  }

  function spawnPiece() {
    const id = state.nextId;
    state.nextId = pullFromBag();
    const shape = SHAPES[id - 1];
    const mat = shape.mat.map((row) => row.slice());
    const x = Math.floor((COLS - mat.length) / 2);
    const y = id === 1 ? -1 : 0;
    state.current = { id, mat, x, y };
    drawNextPreview();

    if (hits(mat, x, y)) {
      state.over = true;
      pushHud();
      onGameOver(state.score, { won: false });
    }
  }

  function ensureStarted() {
    if (state.over || state.paused) return false;
    if (!state.started) {
      state.started = true;
      state.dropAcc = 0;
      loop.resetClock();
      pushHud();
    }
    return true;
  }

  function moveX(dx) {
    if (!ensureStarted() || !state.current) return;
    if (!hits(state.current.mat, state.current.x + dx, state.current.y)) {
      state.current.x += dx;
    }
  }

  function rotatePiece() {
    if (!ensureStarted() || !state.current) return;
    const rotated = rotateCW(state.current.mat);
    for (const dx of WALL_OFFSETS) {
      if (!hits(rotated, state.current.x + dx, state.current.y)) {
        state.current.mat = rotated;
        state.current.x += dx;
        return;
      }
    }
  }

  function lockPiece() {
    const p = state.current;
    if (!p) return;
    for (let r = 0; r < p.mat.length; r++) {
      for (let c = 0; c < p.mat[r].length; c++) {
        if (!p.mat[r][c]) continue;
        const gx = p.x + c;
        const gy = p.y + r;
        if (gy >= 0 && gy < ROWS && gx >= 0 && gx < COLS) {
          state.grid[gy][gx] = p.id;
        }
      }
    }

    const kept = [];
    let cleared = 0;
    for (let r = 0; r < ROWS; r++) {
      if (state.grid[r].every((v) => v !== 0)) cleared += 1;
      else kept.push(state.grid[r]);
    }
    if (cleared > 0) {
      while (kept.length < ROWS) kept.unshift(new Array(COLS).fill(0));
      state.grid = kept;
      state.lines += cleared;
      state.score += (LINE_REWARD[cleared] || 0) * getLevel();
    }

    spawnPiece();
    pushHud();
  }

  function softDrop() {
    if (!ensureStarted() || !state.current) return;
    if (!hits(state.current.mat, state.current.x, state.current.y + 1)) {
      state.current.y += 1;
      state.score += 1;
      state.dropAcc = 0;
      pushHud();
    } else {
      lockPiece();
    }
  }

  function hardDrop() {
    if (!ensureStarted() || !state.current) return;
    let dist = 0;
    while (!hits(state.current.mat, state.current.x, state.current.y + 1)) {
      state.current.y += 1;
      dist += 1;
    }
    state.score += dist * 2;
    state.dropAcc = 0;
    lockPiece();
  }

  function ghostY() {
    const p = state.current;
    if (!p) return 0;
    let y = p.y;
    while (!hits(p.mat, p.x, y + 1)) y += 1;
    return y;
  }

  function draw() {
    ctx.fillStyle = '#070707';
    ctx.fillRect(0, 0, W, H);

    // Đường lưới mảnh
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      ctx.moveTo(c * CELL, 0);
      ctx.lineTo(c * CELL, H);
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.moveTo(0, r * CELL);
      ctx.lineTo(W, r * CELL);
    }
    ctx.stroke();

    // Khối đã khoá
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const id = state.grid[r][c];
        if (id) drawStyledTile(ctx, id, c * CELL, r * CELL, CELL);
      }
    }

    // Bóng dự đoán vị trí chạm đáy (ghost piece)
    const p = state.current;
    if (p && !state.over) {
      const gy = ghostY();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      for (let r = 0; r < p.mat.length; r++) {
        for (let c = 0; c < p.mat[r].length; c++) {
          if (!p.mat[r][c]) continue;
          const y = gy + r;
          if (y >= 0) {
            ctx.strokeRect((p.x + c) * CELL + 2.5, y * CELL + 2.5, CELL - 5, CELL - 5);
          }
        }
      }
      ctx.setLineDash([]);

      // Khối đang rơi
      for (let r = 0; r < p.mat.length; r++) {
        for (let c = 0; c < p.mat[r].length; c++) {
          if (!p.mat[r][c]) continue;
          const y = p.y + r;
          if (y >= 0) drawStyledTile(ctx, p.id, (p.x + c) * CELL, y * CELL, CELL);
        }
      }
    }
  }

  const loop = createLoop((dt) => {
    if (state.started && !state.paused && !state.over && state.current) {
      state.dropAcc += dt;
      const stepSec = dropIntervalSec();
      if (state.dropAcc >= stepSec) {
        state.dropAcc -= stepSec;
        if (!hits(state.current.mat, state.current.x, state.current.y + 1)) {
          state.current.y += 1;
        } else {
          lockPiece();
        }
      }
    }
    draw();
  });
  stage.setOnResize(draw);

  // Điều khiển chạm & vuốt trực tiếp trên bảng
  let activePtr = null;
  let startX = 0;
  let startY = 0;
  let lastMoveX = 0;
  let movedHoriz = false;

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    activePtr = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    lastMoveX = e.clientX;
    movedHoriz = false;
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(activePtr); } catch { /* bỏ qua */ }
    }
  }

  function onPointerMove(e) {
    if (activePtr === null || e.pointerId !== activePtr) return;
    const rect = canvas.getBoundingClientRect();
    const cellPx = Math.max(18, rect.width / COLS);
    const dx = e.clientX - lastMoveX;
    if (Math.abs(dx) >= cellPx) {
      const steps = Math.trunc(dx / cellPx);
      for (let i = 0; i < Math.abs(steps); i++) moveX(steps > 0 ? 1 : -1);
      lastMoveX += steps * cellPx;
      movedHoriz = true;
    }
  }

  function onPointerUp(e) {
    if (activePtr === null || e.pointerId !== activePtr) return;
    activePtr = null;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!movedHoriz && Math.hypot(dx, dy) < 12) {
      rotatePiece();
    } else if (!movedHoriz && dy > 70 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      hardDrop();
    }
  }

  function onPadClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'left') moveX(-1);
    else if (act === 'right') moveX(1);
    else if (act === 'rotate') rotatePiece();
    else if (act === 'down') softDrop();
    else if (act === 'drop') hardDrop();
  }

  function onKeyDown(e) {
    if (isControlBlocked(e.target)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      moveX(-1);
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      moveX(1);
    } else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) rotatePiece();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      softDrop();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) hardDrop();
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  touchPad.addEventListener('click', onPadClick);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.grid = makeEmptyGrid();
    state.bag = [];
    state.nextId = pullFromBag();
    state.lines = 0;
    state.score = 0;
    state.dropAcc = 0;
    state.started = false;
    state.paused = false;
    state.over = false;
    spawnPiece();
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
    touchPad.removeEventListener('click', onPadClick);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  restart();
  loop.start();

  return { restart, pause, resume, destroy };
}
