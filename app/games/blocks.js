/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

import { BLOCKS_COLS, BLOCKS_ROWS } from './config.js';

// Hằng số lưới, bảng điểm, wall-kick và cử chỉ giữ nguyên theo BlocksGame.kt
const CLEAR_FLASH_MS = 180;
const LINE_SCORES = [0, 100, 300, 500, 800];
const LINES_PER_LEVEL = 10;
const KICKS = [0, -1, 1, -2, 2];
const HARD_DROP_CELLS = 4;
const AXIS_LOCK_CELLS = 0.6;

const TETROMINOES = [
  { box: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]], color: '#5C6BC0' }, // I
  { box: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], color: '#26A69A' }, // O
  { box: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]], color: '#EC407A' }, // T
  { box: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]], color: '#FFB74D' }, // S
  { box: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]], color: '#9CCC65' }, // Z
  { box: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: '#B0BEC5' }, // J
  { box: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]], color: '#7E57C2' }, // L
];

const BLOCKS_BG = '#11131C';
const BLOCKS_FIELD_BG = '#1B1E2B';
const BLOCKS_GRID = 'rgba(255, 255, 255, 0.08)';
const BLOCKS_CLEAR_FLASH = 'rgba(255, 255, 255, 0.8)';

function isBlockedTarget(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay, .blocks-touch-pad')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

function emptyBoard() {
  return Array.from({ length: BLOCKS_ROWS }, () => new Array(BLOCKS_COLS).fill(0));
}

function rotatedCells(type, rotation) {
  const piece = TETROMINOES[type];
  let cells = piece.cells;
  const turns = ((rotation % 4) + 4) % 4;
  for (let t = 0; t < turns; t++) {
    cells = cells.map(([x, y]) => [piece.box - 1 - y, x]);
  }
  return cells;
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
  boardBox.className = 'game-board-box is-blocks';

  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Sân chơi Blocks');

  const promptEl = document.createElement('div');
  promptEl.className = 'game-start-prompt';
  const promptSpan = document.createElement('span');
  promptSpan.textContent = 'Chạm, vuốt hoặc dùng phím để bắt đầu';
  promptEl.appendChild(promptSpan);

  boardBox.append(canvas, promptEl);

  // Hàng nút cảm ứng bổ trợ cho điện thoại (vẫn hỗ trợ đầy đủ chạm xoay / vuốt kéo trên bảng)
  const touchPad = document.createElement('div');
  touchPad.className = 'blocks-touch-pad';
  touchPad.setAttribute('aria-label', 'Điều khiển nhanh Blocks');

  const padDefs = [
    { action: 'left', icon: 'mi-left', label: 'Trái' },
    { action: 'rotate', icon: 'mi-rotate', label: 'Xoay' },
    { action: 'down', icon: 'mi-down', label: 'Xuống' },
    { action: 'drop', icon: 'mi-drop', label: 'Thả' },
    { action: 'right', icon: 'mi-right', label: 'Phải' },
  ];
  for (const def of padDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'blocks-pad-btn';
    btn.dataset.action = def.action;
    btn.setAttribute('aria-label', def.label);
    const ico = document.createElement('span');
    ico.className = `ico mi ${def.icon}`;
    ico.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span');
    txt.textContent = def.label;
    btn.append(ico, txt);
    touchPad.appendChild(btn);
  }

  stageEl.append(boardBox, touchPad);

  const ctx = canvas.getContext('2d');
  let width = 264;
  let height = 432;
  let rafId = 0;
  let lastFrameMs = 0;
  let gravityAccMs = 0;
  let clearAccMs = 0;
  let destroyed = false;

  const state = {
    board: emptyBoard(),
    pieceType: 0,
    pieceRotation: 0,
    pieceX: 0,
    pieceY: 0,
    pieceCount: 0,
    lines: 0,
    score: 0,
    clearingRows: [],
    isStarted: false,
    isGameOver: false,
    isPaused: false,
  };

  function getLevel() {
    return 1 + Math.floor(state.lines / LINES_PER_LEVEL);
  }

  function getTickMs() {
    return Math.max(110, 550 - (getLevel() - 1) * 45);
  }

  function isClearing() {
    return state.clearingRows.length > 0;
  }

  function canPlay() {
    return state.isStarted && !state.isGameOver && !state.isPaused && !isClearing();
  }

  function emitHud() {
    promptEl.hidden = state.isStarted || state.isGameOver;
    onHudUpdate({
      score: state.score,
      stats: [
        { label: 'Cấp', value: getLevel() },
        { label: 'Hàng', value: state.lines },
      ],
      isStarted: state.isStarted,
      isGameOver: state.isGameOver,
      isPaused: state.isPaused,
      isPlaying: state.isStarted && !state.isGameOver && !state.isPaused,
    });
  }

  function collides(type, rotation, ox, oy) {
    const cells = rotatedCells(type, rotation);
    for (let i = 0; i < cells.length; i++) {
      const x = ox + cells[i][0];
      const y = oy + cells[i][1];
      if (x < 0 || x >= BLOCKS_COLS || y >= BLOCKS_ROWS) return true;
      if (y >= 0 && state.board[y][x] !== 0) return true;
    }
    return false;
  }

  function getLandingY() {
    let y = state.pieceY;
    while (!collides(state.pieceType, state.pieceRotation, state.pieceX, y + 1)) {
      y += 1;
    }
    return y;
  }

  function spawn() {
    state.pieceType = Math.floor(Math.random() * TETROMINOES.length);
    state.pieceCount += 1;
    state.pieceRotation = 0;
    state.pieceX = Math.floor((BLOCKS_COLS - TETROMINOES[state.pieceType].box) / 2);
    state.pieceY = 0;
    if (collides(state.pieceType, state.pieceRotation, state.pieceX, state.pieceY)) {
      state.isGameOver = true;
      emitHud();
      onGameOver(state.score);
    }
  }

  function start() {
    if (state.isGameOver || state.isPaused) return;
    if (!state.isStarted) {
      state.isStarted = true;
      lastFrameMs = 0;
      gravityAccMs = 0;
      emitHud();
    }
  }

  function move(dx) {
    if (!canPlay()) return;
    if (!collides(state.pieceType, state.pieceRotation, state.pieceX + dx, state.pieceY)) {
      state.pieceX += dx;
    }
  }

  function rotate() {
    if (!canPlay()) return;
    const nextRot = (state.pieceRotation + 1) % 4;
    for (let i = 0; i < KICKS.length; i++) {
      const kick = KICKS[i];
      if (!collides(state.pieceType, nextRot, state.pieceX + kick, state.pieceY)) {
        state.pieceRotation = nextRot;
        state.pieceX += kick;
        return;
      }
    }
  }

  function softDrop() {
    if (!canPlay()) return;
    if (!collides(state.pieceType, state.pieceRotation, state.pieceX, state.pieceY + 1)) {
      state.pieceY += 1;
      state.score += 1;
      emitHud();
    }
  }

  function lock() {
    const cells = rotatedCells(state.pieceType, state.pieceRotation);
    for (let i = 0; i < cells.length; i++) {
      const x = state.pieceX + cells[i][0];
      const y = state.pieceY + cells[i][1];
      if (y >= 0 && y < BLOCKS_ROWS && x >= 0 && x < BLOCKS_COLS) {
        state.board[y][x] = state.pieceType + 1;
      }
    }

    const completed = [];
    for (let r = 0; r < BLOCKS_ROWS; r++) {
      if (state.board[r].every((v) => v !== 0)) completed.push(r);
    }

    if (completed.length === 0) {
      spawn();
    } else {
      state.clearingRows = completed;
      clearAccMs = 0;
    }
  }

  function finishClear() {
    const cleared = state.clearingRows;
    if (cleared.length === 0) return;

    const clearedSet = new Set(cleared);
    const kept = state.board.filter((_, r) => !clearedSet.has(r));
    state.lines += cleared.length;
    state.score += (LINE_SCORES[cleared.length] || 0) * getLevel();
    state.clearingRows = [];

    const top = BLOCKS_ROWS - kept.length;
    const nextBoard = [];
    for (let r = 0; r < BLOCKS_ROWS; r++) {
      nextBoard.push(r < top ? new Array(BLOCKS_COLS).fill(0) : kept[r - top]);
    }
    state.board = nextBoard;
    emitHud();
    spawn();
  }

  function hardDrop() {
    if (!canPlay()) return;
    const landing = getLandingY();
    state.score += (landing - state.pieceY) * 2;
    state.pieceY = landing;
    gravityAccMs = 0;
    emitHud();
    lock();
  }

  function gravityTick() {
    if (!canPlay()) return;
    if (collides(state.pieceType, state.pieceRotation, state.pieceX, state.pieceY + 1)) {
      lock();
    } else {
      state.pieceY += 1;
    }
  }

  function drawBlock(color, x, y, cell) {
    const pad = cell * 0.08;
    ctx.fillStyle = color;
    drawRoundedRect(ctx, x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.28);

    const inset = cell * 0.3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    drawRoundedRect(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, cell * 0.1);
  }

  function render() {
    const w = width;
    const h = height;
    const cell = Math.min(w / BLOCKS_COLS, h / BLOCKS_ROWS);
    const boardW = cell * BLOCKS_COLS;
    const boardH = cell * BLOCKS_ROWS;
    const left = (w - boardW) / 2;
    const top = (h - boardH) / 2;

    ctx.fillStyle = BLOCKS_BG;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = BLOCKS_FIELD_BG;
    ctx.fillRect(left, top, boardW, boardH);

    // Lưới
    ctx.strokeStyle = BLOCKS_GRID;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let c = 0; c <= BLOCKS_COLS; c++) {
      const gx = left + c * cell;
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, top + boardH);
    }
    for (let r = 0; r <= BLOCKS_ROWS; r++) {
      const gy = top + r * cell;
      ctx.moveTo(left, gy);
      ctx.lineTo(left + boardW, gy);
    }
    ctx.stroke();

    // Các khối đã khoá
    for (let r = 0; r < BLOCKS_ROWS; r++) {
      for (let c = 0; c < BLOCKS_COLS; c++) {
        const val = state.board[r][c];
        if (val !== 0) {
          drawBlock(TETROMINOES[val - 1].color, left + c * cell, top + r * cell, cell);
        }
      }
    }

    // Khối đang rơi
    if (!isClearing()) {
      const cells = rotatedCells(state.pieceType, state.pieceRotation);
      const color = TETROMINOES[state.pieceType].color;
      for (let i = 0; i < cells.length; i++) {
        const px = state.pieceX + cells[i][0];
        const py = state.pieceY + cells[i][1];
        if (py >= 0) {
          drawBlock(color, left + px * cell, top + py * cell, cell);
        }
      }
    }

    // Chớp sáng các hàng vừa đầy
    if (state.clearingRows.length > 0) {
      ctx.fillStyle = BLOCKS_CLEAR_FLASH;
      for (let i = 0; i < state.clearingRows.length; i++) {
        const row = state.clearingRows[i];
        ctx.fillRect(left, top + row * cell, boardW, cell);
      }
    }
  }

  function loop(nowMs) {
    if (destroyed) return;
    if (state.isStarted && !state.isGameOver && !state.isPaused) {
      const dtMs = lastFrameMs === 0 ? 16 : Math.min(50, Math.max(1, nowMs - lastFrameMs));
      lastFrameMs = nowMs;

      if (isClearing()) {
        clearAccMs += dtMs;
        if (clearAccMs >= CLEAR_FLASH_MS) {
          clearAccMs = 0;
          gravityAccMs = 0;
          finishClear();
        }
      } else {
        gravityAccMs += dtMs;
        let stepMs = getTickMs();
        while (gravityAccMs >= stepMs && canPlay()) {
          gravityAccMs -= stepMs;
          gravityTick();
          stepMs = getTickMs();
        }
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

  // Cử chỉ chạm & vuốt theo đúng BlocksGame.kt (chạm xoay, vuốt khoá trục di chuyển/rơi mềm/thả thẳng)
  let pointerId = null;
  let stepSize = 24;
  let lastX = 0;
  let lastY = 0;
  let totalX = 0;
  let totalY = 0;
  let dragX = 0;
  let dragY = 0;
  let isVertical = null;
  let gesturePiece = 0;

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    pointerId = e.pointerId;
    stepSize = Math.max(1, Math.min(width / BLOCKS_COLS, height / BLOCKS_ROWS));
    lastX = e.clientX;
    lastY = e.clientY;
    totalX = 0;
    totalY = 0;
    dragX = 0;
    dragY = 0;
    isVertical = null;
    gesturePiece = state.pieceCount;
    start();
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(pointerId); } catch { /* bỏ qua */ }
    }
  }

  function onPointerMove(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    totalX += dx;
    totalY += dy;

    if (state.pieceCount !== gesturePiece) return;

    const dist = Math.hypot(totalX, totalY);
    if (isVertical === null && dist >= stepSize * AXIS_LOCK_CELLS) {
      isVertical = Math.abs(totalY) > Math.abs(totalX);
      dragX = 0;
      dragY = 0;
    }

    if (isVertical === true) {
      dragY = Math.max(0, dragY + dy);
      while (dragY >= stepSize) {
        softDrop();
        dragY -= stepSize;
      }
    } else if (isVertical === false) {
      dragX += dx;
      while (Math.abs(dragX) >= stepSize) {
        const dir = dragX > 0 ? 1 : -1;
        move(dir);
        dragX -= dir * stepSize;
      }
    }
  }

  function onPointerUp(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    pointerId = null;
    const ownPiece = state.pieceCount === gesturePiece;
    const dist = Math.hypot(totalX, totalY);
    if (dist < Math.min(12, stepSize * 0.45)) {
      rotate();
    } else if (ownPiece && isVertical === true && totalY > stepSize * HARD_DROP_CELLS) {
      hardDrop();
    }
  }

  function onPadClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    start();
    const action = btn.dataset.action;
    if (action === 'left') move(-1);
    else if (action === 'right') move(1);
    else if (action === 'rotate') rotate();
    else if (action === 'down') softDrop();
    else if (action === 'drop') hardDrop();
  }

  function onKeyDown(e) {
    if (isBlockedTarget(e.target)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      start();
      move(-1);
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      start();
      move(1);
    } else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      start();
      if (!e.repeat) rotate();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      start();
      softDrop();
    } else if (e.code === 'Space') {
      e.preventDefault();
      start();
      if (!e.repeat) hardDrop();
    }
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(boardBox);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  touchPad.addEventListener('click', onPadClick);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.board = emptyBoard();
    state.lines = 0;
    state.score = 0;
    state.pieceCount = 0;
    state.clearingRows = [];
    state.isStarted = false;
    state.isGameOver = false;
    state.isPaused = false;
    lastFrameMs = 0;
    gravityAccMs = 0;
    clearAccMs = 0;
    spawn();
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
    touchPad.removeEventListener('click', onPadClick);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  spawn();
  resizeCanvas();
  emitHud();
  rafId = requestAnimationFrame(loop);

  return { restart, pause, resume, destroy };
}
