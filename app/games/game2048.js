/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

// Hằng số bảng 4x4 và ngưỡng vuốt giữ nguyên theo Game2048.kt
const BOARD_SIZE = 4;
const SWIPE_THRESHOLD = 14;

function isBlockedTarget(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay')) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

function emptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => new Array(BOARD_SIZE).fill(0));
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

function boardsEqual(a, b) {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (a[r][c] !== b[r][c]) return false;
    }
  }
  return true;
}

/**
 * Trượt 1 hàng/cột về bên trái: gom các số khác 0, gộp cặp liền kề bằng nhau đúng 1 lần,
 * rồi đệm 0 vào bên phải. Trả về { line, score }.
 */
function slideLine(line) {
  const packed = line.filter((v) => v !== 0);
  const out = [];
  let gained = 0;
  let i = 0;
  while (i < packed.length) {
    if (i + 1 < packed.length && packed[i] === packed[i + 1]) {
      const merged = packed[i] * 2;
      out.push(merged);
      gained += merged;
      i += 2;
    } else {
      out.push(packed[i]);
      i += 1;
    }
  }
  while (out.length < BOARD_SIZE) out.push(0);
  return { line: out, gained };
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const boardEl = document.createElement('div');
  boardEl.className = 'g2048-board';
  boardEl.tabIndex = 0;
  boardEl.setAttribute('role', 'region');
  boardEl.setAttribute('aria-label', 'Bảng trò chơi 2048 4 nhân 4');

  const tileEls = [];
  for (let i = 0; i < BOARD_SIZE * BOARD_SIZE; i++) {
    const cell = document.createElement('div');
    cell.className = 'g2048-tile';
    boardEl.appendChild(cell);
    tileEls.push(cell);
  }

  const winBannerEl = document.createElement('div');
  winBannerEl.className = 'g2048-win-banner';
  winBannerEl.textContent = 'Bạn đã đạt 2048! Tiếp tục ghi điểm';
  winBannerEl.hidden = true;

  boardBox.append(boardEl, winBannerEl);
  stageEl.appendChild(boardBox);

  const state = {
    board: emptyBoard(),
    score: 0,
    hasWon: false,
    isGameOver: false,
  };

  function emitHud() {
    onHudUpdate({
      score: state.score,
      stats: [],
      isStarted: true,
      isGameOver: state.isGameOver,
      isPaused: false,
      isPlaying: !state.isGameOver,
    });
  }

  function render() {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const val = state.board[r][c];
        const cell = tileEls[r * BOARD_SIZE + c];
        if (val === 0) {
          cell.textContent = '';
          cell.removeAttribute('data-val');
          cell.removeAttribute('data-digits');
        } else {
          cell.textContent = String(val);
          cell.dataset.val = val <= 2048 ? String(val) : 'super';
          if (val >= 10000) cell.dataset.digits = '5';
          else if (val >= 1000) cell.dataset.digits = '4';
          else if (val >= 100) cell.dataset.digits = '3';
          else cell.removeAttribute('data-digits');
        }
      }
    }
    winBannerEl.hidden = !(state.hasWon && !state.isGameOver);
  }

  // Sinh ô mới: 90% ra 2, 10% ra 4 vào một ô trống ngẫu nhiên
  function spawnTile() {
    const empties = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (state.board[r][c] === 0) empties.push([r, c]);
      }
    }
    if (empties.length === 0) return;
    const [r, c] = empties[Math.floor(Math.random() * empties.length)];
    state.board[r][c] = Math.random() < 0.9 ? 2 : 4;
  }

  function checkGameOver() {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const v = state.board[r][c];
        if (v === 0) return;
        if (c + 1 < BOARD_SIZE && state.board[r][c + 1] === v) return;
        if (r + 1 < BOARD_SIZE && state.board[r + 1][c] === v) return;
      }
    }
    state.isGameOver = true;
    render();
    emitHud();
    onGameOver(state.score);
  }

  function move(direction) {
    if (state.isGameOver) return;
    const snapshot = cloneBoard(state.board);
    const next = cloneBoard(state.board);
    let totalGained = 0;

    if (direction === 'LEFT') {
      for (let r = 0; r < BOARD_SIZE; r++) {
        const { line, gained } = slideLine(next[r]);
        next[r] = line;
        totalGained += gained;
      }
    } else if (direction === 'RIGHT') {
      for (let r = 0; r < BOARD_SIZE; r++) {
        const { line, gained } = slideLine(next[r].slice().reverse());
        next[r] = line.reverse();
        totalGained += gained;
      }
    } else if (direction === 'UP') {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const col = [];
        for (let r = 0; r < BOARD_SIZE; r++) col.push(next[r][c]);
        const { line, gained } = slideLine(col);
        for (let r = 0; r < BOARD_SIZE; r++) next[r][c] = line[r];
        totalGained += gained;
      }
    } else if (direction === 'DOWN') {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const col = [];
        for (let r = BOARD_SIZE - 1; r >= 0; r--) col.push(next[r][c]);
        const { line, gained } = slideLine(col);
        const rev = line.reverse();
        for (let r = 0; r < BOARD_SIZE; r++) next[r][c] = rev[r];
        totalGained += gained;
      }
    }

    if (!boardsEqual(snapshot, next)) {
      state.board = next;
      state.score += totalGained;
      if (!state.hasWon) {
        for (let r = 0; r < BOARD_SIZE; r++) {
          for (let c = 0; c < BOARD_SIZE; c++) {
            if (next[r][c] >= 2048) state.hasWon = true;
          }
        }
      }
      spawnTile();
      render();
      emitHud();
      checkGameOver();
    }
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
    boardEl.focus({ preventScroll: true });
    pointerId = e.pointerId;
    dragX = 0;
    dragY = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    if (boardEl.setPointerCapture) {
      try { boardEl.setPointerCapture(pointerId); } catch { /* bỏ qua */ }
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
      if (dragX > SWIPE_THRESHOLD) move('RIGHT');
      else if (dragX < -SWIPE_THRESHOLD) move('LEFT');
    } else {
      if (dragY > SWIPE_THRESHOLD) move('DOWN');
      else if (dragY < -SWIPE_THRESHOLD) move('UP');
    }
  }

  function onKeyDown(e) {
    if (isBlockedTarget(e.target)) return;
    let dir = null;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dir = 'LEFT';
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dir = 'RIGHT';
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dir = 'UP';
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dir = 'DOWN';

    if (dir) {
      e.preventDefault();
      move(dir);
    }
  }

  boardEl.addEventListener('pointerdown', onPointerDown);
  boardEl.addEventListener('pointermove', onPointerMove);
  boardEl.addEventListener('pointerup', onPointerUp);
  boardEl.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.board = emptyBoard();
    state.score = 0;
    state.hasWon = false;
    state.isGameOver = false;
    spawnTile();
    spawnTile();
    render();
    emitHud();
  }

  function destroy() {
    boardEl.removeEventListener('pointerdown', onPointerDown);
    boardEl.removeEventListener('pointermove', onPointerMove);
    boardEl.removeEventListener('pointerup', onPointerUp);
    boardEl.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  restart();

  return { restart, destroy };
}
