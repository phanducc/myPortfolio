/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

// Hằng số lưới 9x9, số mìn tăng dần và điểm thưởng giữ nguyên theo MinerGame.kt
const MINE_GRID = 9;
const TOTAL_CELLS = MINE_GRID * MINE_GRID;
const MINE_COUNT_START = 10;
const MINE_COUNT_MAX = 18;
const MINE_CELL_POINTS = 5;
const MINE_FIELD_BONUS = 50;
const LONG_PRESS_MS = 420;

function neighbors(index) {
  const row = Math.floor(index / MINE_GRID);
  const col = index % MINE_GRID;
  const list = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < MINE_GRID && c >= 0 && c < MINE_GRID) {
        list.push(r * MINE_GRID + c);
      }
    }
  }
  return list;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function emptyField() {
  return {
    mines: new Array(TOTAL_CELLS).fill(false),
    counts: new Array(TOTAL_CELLS).fill(0),
    revealed: new Array(TOTAL_CELLS).fill(false),
    flagged: new Array(TOTAL_CELLS).fill(false),
    seeded: false,
  };
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const wrapEl = document.createElement('div');
  wrapEl.className = 'miner-wrap';

  const gridEl = document.createElement('div');
  gridEl.className = 'miner-grid';
  gridEl.setAttribute('role', 'group');
  gridEl.setAttribute('aria-label', 'Bàn dò mìn 9 nhân 9');

  const cellEls = [];
  for (let i = 0; i < TOTAL_CELLS; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'miner-cell';
    btn.dataset.index = String(i);
    gridEl.appendChild(btn);
    cellEls.push(btn);
  }

  wrapEl.appendChild(gridEl);
  boardBox.appendChild(wrapEl);

  // Thanh chuyển chế độ Mở ô / Cắm cờ tiện cho điện thoại
  const toolbar = document.createElement('div');
  toolbar.className = 'miner-toolbar';

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'miner-mode-btn';
  modeBtn.setAttribute('aria-pressed', 'false');

  const modeIcon = document.createElement('span');
  modeIcon.className = 'ico mi mi-touch';
  modeIcon.setAttribute('aria-hidden', 'true');

  const modeLabel = document.createElement('span');
  modeLabel.textContent = 'Chế độ: Mở ô';

  modeBtn.append(modeIcon, modeLabel);
  toolbar.appendChild(modeBtn);

  stageEl.append(boardBox, toolbar);

  const state = {
    field: emptyField(),
    mineCount: MINE_COUNT_START,
    score: 0,
    flagMode: false,
    isStarted: false,
    isGameOver: false,
  };

  let longPressTimer = 0;
  let longPressIndex = -1;
  let longPressStartX = 0;
  let longPressStartY = 0;
  let suppressNextClickIndex = -1;

  function clearLongPress() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = 0;
    }
    longPressIndex = -1;
  }

  function flagsPlaced() {
    let count = 0;
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (state.field.flagged[i]) count += 1;
    }
    return count;
  }

  function emitHud() {
    onHudUpdate({
      score: state.score,
      stats: [{ label: 'Cờ', value: flagsPlaced(), of: state.mineCount }],
      isStarted: state.isStarted,
      isGameOver: state.isGameOver,
      isPaused: false,
      isPlaying: state.isStarted && !state.isGameOver,
    });
  }

  function updateModeButton() {
    modeBtn.setAttribute('aria-pressed', state.flagMode ? 'true' : 'false');
    modeIcon.className = state.flagMode ? 'ico mi mi-flag' : 'ico mi mi-touch';
    modeLabel.textContent = state.flagMode ? 'Chế độ: Cắm cờ' : 'Chế độ: Mở ô';
  }

  function render() {
    const f = state.field;
    for (let i = 0; i < TOTAL_CELLS; i++) {
      const btn = cellEls[i];
      const row = Math.floor(i / MINE_GRID) + 1;
      const col = (i % MINE_GRID) + 1;
      const revealed = f.revealed[i];
      const flagged = f.flagged[i];
      const mine = f.mines[i];
      const count = f.counts[i];

      btn.className = 'miner-cell';
      btn.removeAttribute('data-count');
      btn.textContent = '';

      if (revealed && mine) {
        btn.classList.add('is-revealed', 'is-mine');
        const dot = document.createElement('span');
        dot.className = 'miner-cell-dot';
        dot.setAttribute('aria-hidden', 'true');
        btn.appendChild(dot);
        btn.setAttribute('aria-label', `Ô hàng ${row} cột ${col}, có mìn`);
      } else if (revealed) {
        btn.classList.add('is-revealed');
        if (count > 0) {
          btn.dataset.count = String(count);
          btn.textContent = String(count);
          btn.setAttribute('aria-label', `Ô hàng ${row} cột ${col}, ${count} mìn xung quanh`);
        } else {
          btn.setAttribute('aria-label', `Ô hàng ${row} cột ${col}, trống`);
        }
      } else if (flagged) {
        btn.classList.add('is-flagged');
        const flag = document.createElement('span');
        flag.className = 'mi mi-flag';
        flag.setAttribute('aria-hidden', 'true');
        btn.appendChild(flag);
        btn.setAttribute('aria-label', `Ô hàng ${row} cột ${col}, đã cắm cờ`);
      } else {
        btn.setAttribute('aria-label', `Ô hàng ${row} cột ${col}, chưa mở`);
      }
    }
  }

  // Rải mìn sau lượt mở đầu tiên: ô vừa bấm cùng 8 ô lân cận luôn an toàn
  function seed(around) {
    const safe = new Set(neighbors(around));
    safe.add(around);

    const candidates = [];
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (!safe.has(i)) candidates.push(i);
    }
    shuffleInPlace(candidates);

    const mines = new Array(TOTAL_CELLS).fill(false);
    const limit = Math.min(state.mineCount, candidates.length);
    for (let i = 0; i < limit; i++) {
      mines[candidates[i]] = true;
    }

    const counts = new Array(TOTAL_CELLS).fill(0);
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (mines[i]) continue;
      let near = 0;
      const nb = neighbors(i);
      for (let j = 0; j < nb.length; j++) {
        if (mines[nb[j]]) near += 1;
      }
      counts[i] = near;
    }

    state.field.mines = mines;
    state.field.counts = counts;
    state.field.seeded = true;
  }

  function floodFill(startIndex) {
    const f = state.field;
    let opened = 0;
    const queue = [startIndex];
    let head = 0;

    while (head < queue.length) {
      const cell = queue[head++];
      if (f.revealed[cell] || f.flagged[cell] || f.mines[cell]) continue;
      f.revealed[cell] = true;
      opened += 1;
      if (f.counts[cell] === 0) {
        const nb = neighbors(cell);
        for (let i = 0; i < nb.length; i++) {
          if (!f.revealed[nb[i]]) queue.push(nb[i]);
        }
      }
    }
    return opened;
  }

  function isCleared() {
    const f = state.field;
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (!f.mines[i] && !f.revealed[i]) return false;
    }
    return true;
  }

  function clearField() {
    state.score += MINE_FIELD_BONUS;
    state.mineCount = Math.min(MINE_COUNT_MAX, state.mineCount + 1);
    state.field = emptyField();
  }

  function reveal(index) {
    const f = state.field;
    if (state.isGameOver || f.revealed[index] || f.flagged[index]) return;
    state.isStarted = true;

    if (!f.seeded) seed(index);

    if (f.mines[index]) {
      for (let i = 0; i < TOTAL_CELLS; i++) {
        if (f.mines[i]) f.revealed[i] = true;
      }
      state.isGameOver = true;
      render();
      emitHud();
      onGameOver(state.score);
      return;
    }

    const opened = floodFill(index);
    state.score += opened * MINE_CELL_POINTS;
    if (isCleared()) clearField();

    render();
    emitHud();
  }

  function toggleFlag(index) {
    const f = state.field;
    if (state.isGameOver || f.revealed[index]) return;
    state.isStarted = true;
    f.flagged[index] = !f.flagged[index];
    render();
    emitHud();
  }

  function onGridClick(e) {
    const cell = e.target.closest('.miner-cell');
    if (!cell) return;
    const index = Number.parseInt(cell.dataset.index, 10);
    if (suppressNextClickIndex === index) {
      suppressNextClickIndex = -1;
      return;
    }
    if (state.flagMode) toggleFlag(index);
    else reveal(index);
  }

  function onContextMenu(e) {
    const cell = e.target.closest('.miner-cell');
    if (!cell) return;
    e.preventDefault();
    const index = Number.parseInt(cell.dataset.index, 10);
    toggleFlag(index);
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const cell = e.target.closest('.miner-cell');
    if (!cell) return;
    const index = Number.parseInt(cell.dataset.index, 10);
    clearLongPress();
    longPressIndex = index;
    longPressStartX = e.clientX;
    longPressStartY = e.clientY;
    longPressTimer = setTimeout(() => {
      longPressTimer = 0;
      const targetIndex = longPressIndex;
      longPressIndex = -1;
      if (targetIndex >= 0) {
        suppressNextClickIndex = targetIndex;
        toggleFlag(targetIndex);
      }
    }, LONG_PRESS_MS);
  }

  function onPointerMove(e) {
    if (!longPressTimer) return;
    if (Math.hypot(e.clientX - longPressStartX, e.clientY - longPressStartY) > 10) {
      clearLongPress();
    }
  }

  function onPointerUp() {
    clearLongPress();
  }

  function onToggleMode() {
    state.flagMode = !state.flagMode;
    updateModeButton();
  }

  gridEl.addEventListener('click', onGridClick);
  gridEl.addEventListener('contextmenu', onContextMenu);
  gridEl.addEventListener('pointerdown', onPointerDown);
  gridEl.addEventListener('pointermove', onPointerMove);
  gridEl.addEventListener('pointerup', onPointerUp);
  gridEl.addEventListener('pointercancel', onPointerUp);
  modeBtn.addEventListener('click', onToggleMode);

  function restart() {
    clearLongPress();
    suppressNextClickIndex = -1;
    state.field = emptyField();
    state.mineCount = MINE_COUNT_START;
    state.score = 0;
    state.isStarted = false;
    state.isGameOver = false;
    render();
    emitHud();
  }

  function destroy() {
    clearLongPress();
    gridEl.removeEventListener('click', onGridClick);
    gridEl.removeEventListener('contextmenu', onContextMenu);
    gridEl.removeEventListener('pointerdown', onPointerDown);
    gridEl.removeEventListener('pointermove', onPointerMove);
    gridEl.removeEventListener('pointerup', onPointerUp);
    gridEl.removeEventListener('pointercancel', onPointerUp);
    modeBtn.removeEventListener('click', onToggleMode);
    stageEl.textContent = '';
  }

  updateModeButton();
  restart();

  return { restart, destroy };
}
