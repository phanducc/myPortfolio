// Dò mìn nhiều màn — độ khó tăng dần từ lưới 7×7 (7 mìn) lên 12×12 (38 mìn), mở nhanh (chord) và chế độ cắm cờ mobile.

import { shuffle, blurActiveControl } from './kit.js';

const LONG_PRESS_MS = 400;

// 5 màn cốt lõi + mở rộng vô hạn ở Màn 6+ (12×12, thêm mìn mỗi màn)
const STAGES = [
  { stage: 1, side: 7,  mines: 7  },
  { stage: 2, side: 8,  mines: 10 },
  { stage: 3, side: 9,  mines: 14 },
  { stage: 4, side: 10, mines: 19 },
  { stage: 5, side: 11, mines: 26 },
];

function getStageSpec(stageNum) {
  if (stageNum <= STAGES.length) return STAGES[stageNum - 1];
  const extra = stageNum - STAGES.length;
  return {
    stage: stageNum,
    side: 12,
    mines: Math.min(38, 29 + (extra - 1) * 3),
  };
}

function getAdjacent(idx, side) {
  const row = Math.floor(idx / side);
  const col = idx % side;
  const list = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < side && c >= 0 && c < side) list.push(r * side + c);
    }
  }
  return list;
}

export function mountGame(stageEl, { onHudUpdate, onStageClear, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const wrap = document.createElement('div');
  wrap.className = 'mine-wrap';

  const gridEl = document.createElement('div');
  gridEl.className = 'mine-grid';
  gridEl.setAttribute('role', 'group');

  wrap.appendChild(gridEl);
  boardBox.appendChild(wrap);

  // Thanh nút chuyển chế độ Mở ô / Cắm cờ + chọn nhanh màn 1–5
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

  const stagePills = document.createElement('div');
  stagePills.className = 'stage-pills';
  stagePills.setAttribute('aria-label', 'Chọn nhanh màn Dò mìn');
  const pillBtns = [];
  for (const s of STAGES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stage-pill';
    btn.dataset.stage = String(s.stage);
    btn.textContent = `Màn ${s.stage}`;
    stagePills.appendChild(btn);
    pillBtns.push(btn);
  }

  stageEl.append(boardBox, subbar, stagePills);

  let buttons = [];
  const state = {
    stageNum: 1,
    side: 7,
    total: 49,
    mineCount: 7,
    mines: [],
    near: [],
    open: [],
    flag: [],
    boomIdx: -1,
    placed: false,
    flagMode: false,
    startedAt: 0,
    elapsedSec: 0,
    score: 0,
    lockedStage: false,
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
      if (state.over || state.lockedStage) {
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
    for (let i = 0; i < state.total; i++) if (state.flag[i]) n += 1;
    return n;
  }

  function countSafeOpen() {
    let n = 0;
    for (let i = 0; i < state.total; i++) if (state.open[i] && !state.mines[i]) n += 1;
    return n;
  }

  function syncPills() {
    for (const btn of pillBtns) {
      btn.setAttribute('aria-pressed', Number(btn.dataset.stage) === state.stageNum ? 'true' : 'false');
    }
  }

  function pushHud() {
    syncPills();
    onHudUpdate({
      score: state.score,
      stats: [
        { label: 'Màn', value: `${state.stageNum} (${state.side}×${state.side})` },
        { label: 'Mìn còn', value: state.mineCount - countFlags() },
        { label: 'Thời gian', value: `${state.elapsedSec}s` },
      ],
      isPlaying: state.placed && !state.over && !state.lockedStage,
      isPaused: false,
      isGameOver: state.over,
    });
  }

  function syncModeBtn() {
    modeBtn.setAttribute('aria-pressed', state.flagMode ? 'true' : 'false');
    modeIco.className = state.flagMode ? 'ico mi mi-flag' : 'ico mi mi-touch';
    modeTxt.textContent = state.flagMode ? 'Chế độ: Cắm cờ' : 'Chế độ: Mở ô';
  }

  function buildGridDOM(side, mineCount) {
    gridEl.textContent = '';
    gridEl.dataset.cols = String(side);
    gridEl.setAttribute('aria-label', `Bàn dò mìn ${side} nhân ${side} gồm ${mineCount} quả mìn`);
    buttons = [];
    const total = side * side;
    for (let i = 0; i < total; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mine-cell';
      btn.dataset.idx = String(i);
      gridEl.appendChild(btn);
      buttons.push(btn);
    }
  }

  function render() {
    for (let i = 0; i < state.total; i++) {
      const btn = buttons[i];
      const r = Math.floor(i / state.side) + 1;
      const c = (i % state.side) + 1;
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

  function loadStage(stageNum, { resetScore = false } = {}) {
    stopClock();
    clearHold();
    skipClickIdx = -1;
    const spec = getStageSpec(stageNum);
    state.stageNum = spec.stage;
    state.side = spec.side;
    state.total = spec.side * spec.side;
    state.mineCount = spec.mines;
    state.mines = new Array(state.total).fill(false);
    state.near = new Array(state.total).fill(0);
    state.open = new Array(state.total).fill(false);
    state.flag = new Array(state.total).fill(false);
    state.boomIdx = -1;
    state.placed = false;
    state.startedAt = 0;
    state.elapsedSec = 0;
    state.lockedStage = false;
    state.over = false;
    if (resetScore) state.score = 0;
    buildGridDOM(state.side, state.mineCount);
    render();
    pushHud();
  }

  function seedMines(firstIdx) {
    const blocked = new Set(getAdjacent(firstIdx, state.side));
    blocked.add(firstIdx);
    const pool = [];
    for (let i = 0; i < state.total; i++) if (!blocked.has(i)) pool.push(i);
    shuffle(pool);

    state.mines.fill(false);
    const count = Math.min(state.mineCount, pool.length);
    for (let i = 0; i < count; i++) state.mines[pool[i]] = true;

    for (let i = 0; i < state.total; i++) {
      if (state.mines[i]) {
        state.near[i] = 0;
        continue;
      }
      state.near[i] = getAdjacent(i, state.side).reduce((sum, nb) => sum + (state.mines[nb] ? 1 : 0), 0);
    }
    state.placed = true;
    startClock();
  }

  function handleLose() {
    state.over = true;
    stopClock();
    for (let i = 0; i < state.total; i++) {
      if (state.mines[i]) state.open[i] = true;
    }
    render();
    pushHud();
    onGameOver(state.score, { won: false });
  }

  function handleStageCleared() {
    state.lockedStage = true;
    stopClock();
    const sec = state.startedAt ? Math.max(1, Math.round((Date.now() - state.startedAt) / 1000)) : 1;
    state.elapsedSec = sec;
    const speedBonus = Math.max(0, 60 - sec) * state.stageNum;
    state.score += 100 * state.stageNum + speedBonus;
    for (let i = 0; i < state.total; i++) {
      if (state.mines[i]) state.flag[i] = true;
    }
    render();
    pushHud();

    const nextSpec = getStageSpec(state.stageNum + 1);
    onStageClear({
      stage: state.stageNum,
      nextStage: nextSpec.stage,
      score: state.score,
      summary: `Hoàn thành trong ${sec}s · Màn ${nextSpec.stage}: lưới ${nextSpec.side}×${nextSpec.side} (${nextSpec.mines} mìn)`,
      onContinue: () => loadStage(nextSpec.stage, { resetScore: false }),
    });
  }

  function openFlood(startIdx) {
    const queue = [startIdx];
    let head = 0;
    let newlyOpened = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (state.open[cur] || state.flag[cur]) continue;
      state.open[cur] = true;
      if (state.mines[cur]) {
        state.boomIdx = cur;
        handleLose();
        return;
      }
      newlyOpened += 1;
      if (state.near[cur] === 0) {
        for (const nb of getAdjacent(cur, state.side)) {
          if (!state.open[nb] && !state.flag[nb]) queue.push(nb);
        }
      }
    }

    state.score += newlyOpened * (5 * state.stageNum);
    if (countSafeOpen() === state.total - state.mineCount) {
      handleStageCleared();
      return;
    }
    render();
    pushHud();
  }

  function chord(idx) {
    if (!state.open[idx] || state.near[idx] <= 0) return;
    const adj = getAdjacent(idx, state.side);
    const flaggedCount = adj.filter((nb) => state.flag[nb]).length;
    if (flaggedCount !== state.near[idx]) return;
    for (const nb of adj) {
      if (!state.open[nb] && !state.flag[nb] && !state.over && !state.lockedStage) {
        openFlood(nb);
      }
    }
  }

  function reveal(idx) {
    if (state.over || state.lockedStage || state.flag[idx]) return;
    if (state.open[idx]) {
      chord(idx);
      return;
    }
    if (!state.placed) seedMines(idx);
    openFlood(idx);
  }

  function toggleFlag(idx) {
    if (state.over || state.lockedStage || state.open[idx]) return;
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

  function onPillClick(e) {
    const btn = e.target.closest('[data-stage]');
    if (!btn) return;
    const picked = Number.parseInt(btn.dataset.stage, 10);
    if (picked >= 1) {
      blurActiveControl();
      loadStage(picked, { resetScore: true });
    }
  }

  gridEl.addEventListener('click', onClick);
  gridEl.addEventListener('contextmenu', onContextMenu);
  gridEl.addEventListener('pointerdown', onPointerDown);
  gridEl.addEventListener('pointermove', onPointerMove);
  gridEl.addEventListener('pointerup', clearHold);
  gridEl.addEventListener('pointercancel', clearHold);
  modeBtn.addEventListener('click', onToggleMode);
  stagePills.addEventListener('click', onPillClick);

  function restart() {
    loadStage(1, { resetScore: true });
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
    stagePills.removeEventListener('click', onPillClick);
    stageEl.textContent = '';
  }

  syncModeBtn();
  restart();

  return { restart, destroy };
}
