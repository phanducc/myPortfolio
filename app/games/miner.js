// Dò mìn 9×9 (10 mìn) — mở an toàn lượt đầu, bấm mở nhanh (chord), bấm giờ kỷ lục thời gian ngắn nhất, tự viết cho myPortfolio.

import { shuffle } from './kit.js';

const SIDE = 9;
const TOTAL = SIDE * SIDE;
const MINES = 10;
const LONG_PRESS_MS = 400;

function getAdjacent(idx) {
  const row = Math.floor(idx / SIDE);
  const col = idx % SIDE;
  const list = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < SIDE && c >= 0 && c < SIDE) list.push(r * SIDE + c);
    }
  }
  return list;
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const wrap = document.createElement('div');
  wrap.className = 'mine-wrap';

  const gridEl = document.createElement('div');
  gridEl.className = 'mine-grid';
  gridEl.setAttribute('role', 'group');
  gridEl.setAttribute('aria-label', 'Bàn dò mìn 9 nhân 9 gồm 10 quả mìn');

  const buttons = [];
  for (let i = 0; i < TOTAL; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mine-cell';
    btn.dataset.idx = String(i);
    gridEl.appendChild(btn);
    buttons.push(btn);
  }
  wrap.appendChild(gridEl);
  boardBox.appendChild(wrap);

  // Nút chuyển chế độ Mở ô / Cắm cờ tiện cho màn hình cảm ứng
  const subbar = document.createElement('div');
  subbar.className = 'game-subbar';
  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'game-subbar-btn';
  modeBtn.setAttribute('aria-pressed', 'false');
  const modeIco = document.createElement('span');
  modeIco.className = 'ico mi mi-touch';
  modeIco.setAttribute('aria-hidden', 'true');
  const modeTxt = document.createElement('span');
  modeTxt.textContent = 'Chế độ: Mở ô';
  modeBtn.append(modeIco, modeTxt);
  subbar.appendChild(modeBtn);

  stageEl.append(boardBox, subbar);

  const state = {
    mines: new Array(TOTAL).fill(false),
    near: new Array(TOTAL).fill(0),
    open: new Array(TOTAL).fill(false),
    flag: new Array(TOTAL).fill(false),
    boomIdx: -1,
    placed: false,
    flagMode: false,
    startedAt: 0,
    elapsedSec: 0,
    over: false,
  };

  let clockId = 0;
  let holdTimer = 0;
  let holdIdx = -1;
  let holdX = 0;
  let holdY = 0;
  let skipClickIdx = -1;

  function stopClock() {
    if (clockId) {
      clearInterval(clockId);
      clockId = 0;
    }
  }

  function startClock() {
    if (clockId) return;
    state.startedAt = Date.now();
    clockId = setInterval(() => {
      if (state.over) {
        stopClock();
        return;
      }
      const nextSec = Math.max(1, Math.floor((Date.now() - state.startedAt) / 1000));
      if (nextSec !== state.elapsedSec) {
        state.elapsedSec = nextSec;
        pushHud();
      }
    }, 250);
  }

  function clearHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
    holdIdx = -1;
  }

  function countFlags() {
    let n = 0;
    for (let i = 0; i < TOTAL; i++) if (state.flag[i]) n += 1;
    return n;
  }

  function countSafeOpen() {
    let n = 0;
    for (let i = 0; i < TOTAL; i++) if (state.open[i] && !state.mines[i]) n += 1;
    return n;
  }

  function pushHud() {
    const minesLeft = MINES - countFlags();
    onHudUpdate({
      score: state.elapsedSec,
      stats: [
        { label: 'Mìn còn', value: minesLeft },
        { label: 'Ô an toàn', value: countSafeOpen(), of: TOTAL - MINES },
      ],
      isPlaying: state.placed && !state.over,
      isPaused: false,
      isGameOver: state.over,
    });
  }

  function syncModeBtn() {
    modeBtn.setAttribute('aria-pressed', state.flagMode ? 'true' : 'false');
    modeIco.className = state.flagMode ? 'ico mi mi-flag' : 'ico mi mi-touch';
    modeTxt.textContent = state.flagMode ? 'Chế độ: Cắm cờ' : 'Chế độ: Mở ô';
  }

  function render() {
    for (let i = 0; i < TOTAL; i++) {
      const btn = buttons[i];
      const r = Math.floor(i / SIDE) + 1;
      const c = (i % SIDE) + 1;
      btn.className = 'mine-cell';
      btn.removeAttribute('data-count');
      btn.textContent = '';

      if (state.open[i] && state.mines[i]) {
        btn.classList.add('is-open', i === state.boomIdx ? 'is-boom' : 'is-mine');
        const mark = document.createElement('span');
        mark.className = 'mine-bomb-mark';
        mark.setAttribute('aria-hidden', 'true');
        btn.appendChild(mark);
        btn.setAttribute('aria-label', `Ô hàng ${r} cột ${c}, có mìn`);
      } else if (state.open[i]) {
        btn.classList.add('is-open');
        const num = state.near[i];
        if (num > 0) {
          btn.dataset.count = String(num);
          btn.textContent = String(num);
          btn.setAttribute('aria-label', `Ô hàng ${r} cột ${c}, ${num} mìn lân cận`);
        } else {
          btn.setAttribute('aria-label', `Ô hàng ${r} cột ${c}, trống`);
        }
      } else if (state.flag[i]) {
        btn.classList.add('is-flagged');
        const fl = document.createElement('span');
        fl.className = 'mi mi-flag mine-cell-icon';
        fl.setAttribute('aria-hidden', 'true');
        btn.appendChild(fl);
        btn.setAttribute('aria-label', `Ô hàng ${r} cột ${c}, đã cắm cờ`);
      } else {
        btn.setAttribute('aria-label', `Ô hàng ${r} cột ${c}, chưa mở`);
      }
    }
  }

  function seedMines(firstIdx) {
    const blocked = new Set(getAdjacent(firstIdx));
    blocked.add(firstIdx);
    const pool = [];
    for (let i = 0; i < TOTAL; i++) if (!blocked.has(i)) pool.push(i);
    shuffle(pool);

    state.mines.fill(false);
    for (let i = 0; i < MINES; i++) state.mines[pool[i]] = true;

    for (let i = 0; i < TOTAL; i++) {
      if (state.mines[i]) {
        state.near[i] = 0;
        continue;
      }
      state.near[i] = getAdjacent(i).reduce((sum, nb) => sum + (state.mines[nb] ? 1 : 0), 0);
    }
    state.placed = true;
    startClock();
  }

  function finish(won) {
    state.over = true;
    stopClock();
    if (state.startedAt) {
      state.elapsedSec = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));
    }
    if (!won) {
      for (let i = 0; i < TOTAL; i++) {
        if (state.mines[i]) state.open[i] = true;
      }
    } else {
      for (let i = 0; i < TOTAL; i++) {
        if (state.mines[i]) state.flag[i] = true;
      }
    }
    render();
    pushHud();
    onGameOver(state.elapsedSec, { won });
  }

  function openFlood(startIdx) {
    const queue = [startIdx];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (state.open[cur] || state.flag[cur]) continue;
      state.open[cur] = true;
      if (state.mines[cur]) {
        state.boomIdx = cur;
        finish(false);
        return;
      }
      if (state.near[cur] === 0) {
        for (const nb of getAdjacent(cur)) {
          if (!state.open[nb] && !state.flag[nb]) queue.push(nb);
        }
      }
    }

    if (countSafeOpen() === TOTAL - MINES) {
      finish(true);
      return;
    }
    render();
    pushHud();
  }

  // Mở nhanh (chord) khi bấm vào ô số đã cắm đủ số cờ tương ứng xung quanh
  function chord(idx) {
    if (!state.open[idx] || state.near[idx] <= 0) return;
    const adj = getAdjacent(idx);
    const flaggedCount = adj.filter((nb) => state.flag[nb]).length;
    if (flaggedCount !== state.near[idx]) return;
    for (const nb of adj) {
      if (!state.open[nb] && !state.flag[nb] && !state.over) {
        openFlood(nb);
      }
    }
  }

  function reveal(idx) {
    if (state.over || state.flag[idx]) return;
    if (state.open[idx]) {
      chord(idx);
      return;
    }
    if (!state.placed) seedMines(idx);
    openFlood(idx);
  }

  function toggleFlag(idx) {
    if (state.over || state.open[idx]) return;
    state.flag[idx] = !state.flag[idx];
    render();
    pushHud();
  }

  function onClick(e) {
    const cell = e.target.closest('.mine-cell');
    if (!cell) return;
    const idx = Number.parseInt(cell.dataset.idx, 10);
    if (skipClickIdx === idx) {
      skipClickIdx = -1;
      return;
    }
    if (state.flagMode && !state.open[idx]) toggleFlag(idx);
    else reveal(idx);
  }

  function onContextMenu(e) {
    const cell = e.target.closest('.mine-cell');
    if (!cell) return;
    e.preventDefault();
    toggleFlag(Number.parseInt(cell.dataset.idx, 10));
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const cell = e.target.closest('.mine-cell');
    if (!cell) return;
    const idx = Number.parseInt(cell.dataset.idx, 10);
    if (state.open[idx]) return;
    clearHold();
    holdIdx = idx;
    holdX = e.clientX;
    holdY = e.clientY;
    holdTimer = setTimeout(() => {
      holdTimer = 0;
      const target = holdIdx;
      holdIdx = -1;
      if (target >= 0) {
        skipClickIdx = target;
        toggleFlag(target);
      }
    }, LONG_PRESS_MS);
  }

  function onPointerMove(e) {
    if (!holdTimer) return;
    if (Math.hypot(e.clientX - holdX, e.clientY - holdY) > 10) clearHold();
  }

  function onToggleMode() {
    state.flagMode = !state.flagMode;
    syncModeBtn();
  }

  gridEl.addEventListener('click', onClick);
  gridEl.addEventListener('contextmenu', onContextMenu);
  gridEl.addEventListener('pointerdown', onPointerDown);
  gridEl.addEventListener('pointermove', onPointerMove);
  gridEl.addEventListener('pointerup', clearHold);
  gridEl.addEventListener('pointercancel', clearHold);
  modeBtn.addEventListener('click', onToggleMode);

  function restart() {
    stopClock();
    clearHold();
    skipClickIdx = -1;
    state.mines.fill(false);
    state.near.fill(0);
    state.open.fill(false);
    state.flag.fill(false);
    state.boomIdx = -1;
    state.placed = false;
    state.startedAt = 0;
    state.elapsedSec = 0;
    state.over = false;
    render();
    pushHud();
  }

  function destroy() {
    stopClock();
    clearHold();
    gridEl.removeEventListener('click', onClick);
    gridEl.removeEventListener('contextmenu', onContextMenu);
    gridEl.removeEventListener('pointerdown', onPointerDown);
    gridEl.removeEventListener('pointermove', onPointerMove);
    gridEl.removeEventListener('pointerup', clearHold);
    gridEl.removeEventListener('pointercancel', clearHold);
    modeBtn.removeEventListener('click', onToggleMode);
    stageEl.textContent = '';
  }

  syncModeBtn();
  restart();

  return { restart, destroy };
}
