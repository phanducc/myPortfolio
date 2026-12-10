// 2048 — đơn sắc tương phản cao, Hoàn tác 1 bước, hiệu ứng sinh/gộp ô và đẩy bảng mượt mà.

import { isControlBlocked, bindSwipe, prefersReducedMotion } from './kit.js';

const N = 4;

function createMatrix() {
  return Array.from({ length: N }, () => new Array(N).fill(0));
}

function copyMatrix(m) {
  return m.map((row) => row.slice());
}

function rotateMatrixCW(m) {
  const out = createMatrix();
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      out[c][N - 1 - r] = m[r][c];
    }
  }
  return out;
}

function mergeLeft(m) {
  let gained = 0;
  let changed = false;
  const out = createMatrix();
  const merged = Array.from({ length: N }, () => new Array(N).fill(false));

  for (let r = 0; r < N; r++) {
    const nonZero = m[r].filter((v) => v > 0);
    const line = [];
    for (let i = 0; i < nonZero.length; i++) {
      if (nonZero[i] === nonZero[i + 1]) {
        const doubled = nonZero[i] * 2;
        merged[r][line.length] = true;
        line.push(doubled);
        gained += doubled;
        i += 1;
      } else {
        line.push(nonZero[i]);
      }
    }
    while (line.length < N) line.push(0);
    out[r] = line;
    for (let c = 0; c < N; c++) {
      if (out[r][c] !== m[r][c]) changed = true;
    }
  }
  return { matrix: out, merged, gained, changed };
}

function rotateBoolCW(m) {
  const out = Array.from({ length: N }, () => new Array(N).fill(false));
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      out[c][N - 1 - r] = m[r][c];
    }
  }
  return out;
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const boardEl = document.createElement('div');
  boardEl.className = 'm2048-board';
  boardEl.setAttribute('role', 'region');
  boardEl.setAttribute('aria-label', 'Bảng trò chơi 2048 4 nhân 4');

  const cellEls = [];
  for (let i = 0; i < N * N; i++) {
    const el = document.createElement('div');
    el.className = 'm2048-cell';
    boardEl.appendChild(el);
    cellEls.push(el);
  }

  const winBanner = document.createElement('div');
  winBanner.className = 'm2048-banner';
  winBanner.textContent = 'Đạt 2048! Tiếp tục ghi điểm';
  winBanner.hidden = true;

  boardBox.append(boardEl, winBanner);

  const subbar = document.createElement('div');
  subbar.className = 'game-subbar';
  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'game-subbar-btn';
  undoBtn.disabled = true;
  const undoIco = document.createElement('span');
  undoIco.className = 'ico mi mi-arrow-back';
  undoIco.setAttribute('aria-hidden', 'true');
  const undoTxt = document.createElement('span');
  undoTxt.textContent = 'Hoàn tác 1 bước';
  undoBtn.append(undoIco, undoTxt);
  subbar.appendChild(undoBtn);

  stageEl.append(boardBox, subbar);

  const state = {
    grid: createMatrix(),
    score: 0,
    prev: null,
    reached2048: false,
    over: false,
  };

  function maxTile() {
    let best = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (state.grid[r][c] > best) best = state.grid[r][c];
      }
    }
    return best;
  }

  function pushHud() {
    undoBtn.disabled = !state.prev || state.over;
    onHudUpdate({
      score: state.score,
      stats: [{ label: 'Ô lớn nhất', value: maxTile() }],
      isPlaying: !state.over,
      isPaused: false,
      isGameOver: state.over,
    });
  }

  function triggerBoardNudge(dir) {
    if (prefersReducedMotion()) return;
    const cls = `nudge-${dir.toLowerCase()}`;
    boardEl.classList.remove('nudge-left', 'nudge-right', 'nudge-up', 'nudge-down');
    void boardEl.offsetWidth;
    boardEl.classList.add(cls);
  }

  function render({ spawnedIdx = -1, mergedMask = null } = {}) {
    const animate = !prefersReducedMotion();
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const idx = r * N + c;
        const val = state.grid[r][c];
        const cell = cellEls[idx];
        cell.classList.remove('is-new', 'is-merged');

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

          if (animate) {
            if (idx === spawnedIdx) {
              void cell.offsetWidth;
              cell.classList.add('is-new');
            } else if (mergedMask && mergedMask[r][c]) {
              void cell.offsetWidth;
              cell.classList.add('is-merged');
            }
          }
        }
      }
    }
    winBanner.hidden = !(state.reached2048 && !state.over);
  }

  function addRandomTile() {
    const slots = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (state.grid[r][c] === 0) slots.push([r, c]);
      }
    }
    if (slots.length === 0) return -1;
    const [r, c] = slots[Math.floor(Math.random() * slots.length)];
    state.grid[r][c] = Math.random() < 0.9 ? 2 : 4;
    return r * N + c;
  }

  function hasAnyMove() {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const v = state.grid[r][c];
        if (v === 0) return true;
        if (c + 1 < N && state.grid[r][c + 1] === v) return true;
        if (r + 1 < N && state.grid[r + 1][c] === v) return true;
      }
    }
    return false;
  }

  const TURNS = { LEFT: 0, DOWN: 1, RIGHT: 2, UP: 3 };

  function slide(dir) {
    if (state.over) return;
    const turns = TURNS[dir];
    if (turns === undefined) return;

    let work = copyMatrix(state.grid);
    for (let i = 0; i < turns; i++) work = rotateMatrixCW(work);

    const { matrix: moved, merged, gained, changed } = mergeLeft(work);
    if (!changed) return;

    let restored = moved;
    let restoredMerged = merged;
    const back = (4 - turns) % 4;
    for (let i = 0; i < back; i++) {
      restored = rotateMatrixCW(restored);
      restoredMerged = rotateBoolCW(restoredMerged);
    }

    state.prev = { grid: copyMatrix(state.grid), score: state.score };
    state.grid = restored;
    state.score += gained;
    if (maxTile() >= 2048) state.reached2048 = true;

    const spawnedIdx = addRandomTile();
    triggerBoardNudge(dir);

    if (!hasAnyMove()) {
      state.over = true;
      render({ spawnedIdx, mergedMask: restoredMerged });
      pushHud();
      onGameOver(state.score, { won: state.reached2048 });
      return;
    }

    render({ spawnedIdx, mergedMask: restoredMerged });
    pushHud();
  }

  function undo() {
    if (!state.prev || state.over) return;
    state.grid = state.prev.grid;
    state.score = state.prev.score;
    state.prev = null;
    render();
    pushHud();
  }

  const unbindSwipe = bindSwipe(boardEl, { threshold: 22, onSwipe: slide });

  function onKeyDown(e) {
    if (isControlBlocked(e.target)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      slide('LEFT');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      slide('RIGHT');
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      slide('UP');
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      slide('DOWN');
    } else if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      undo();
    }
  }

  undoBtn.addEventListener('click', undo);
  window.addEventListener('keydown', onKeyDown);

  function restart() {
    state.grid = createMatrix();
    state.score = 0;
    state.prev = null;
    state.reached2048 = false;
    state.over = false;
    addRandomTile();
    const spawnedIdx = addRandomTile();
    render({ spawnedIdx });
    pushHud();
  }

  function destroy() {
    unbindSwipe();
    undoBtn.removeEventListener('click', undo);
    window.removeEventListener('keydown', onKeyDown);
    stageEl.textContent = '';
  }

  restart();

  return { restart, destroy };
}
