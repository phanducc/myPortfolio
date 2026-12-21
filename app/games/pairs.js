// Lật thẻ nhiều màn nối tiếp (Màn 1 → Màn 2 → ...), ẩn thanh chọn màn bên dưới, kèm hiệu ứng chia bài, lật 3D, sáng cặp đúng và combo.

import { prefersReducedMotion, shuffle } from './kit.js';

const ICON_POOL = [
  { cls: 'mi-memory', label: 'Vi mạch' },
  { cls: 'mi-code', label: 'Mã nguồn' },
  { cls: 'mi-cloud', label: 'Đám mây' },
  { cls: 'mi-lock', label: 'Ổ khoá' },
  { cls: 'mi-diamond', label: 'Kim cương' },
  { cls: 'mi-calculate', label: 'Máy tính' },
  { cls: 'mi-insights', label: 'Biểu đồ' },
  { cls: 'mi-games', label: 'Tay cầm' },
  { cls: 'mi-flag', label: 'Lá cờ' },
  { cls: 'mi-trophy', label: 'Chiếc cúp' },
  { cls: 'mi-mail', label: 'Lá thư' },
  { cls: 'mi-movie', label: 'Phim ảnh' },
  { cls: 'mi-savings', label: 'Tiết kiệm' },
  { cls: 'mi-balance', label: 'Cán cân' },
  { cls: 'mi-target', label: 'Mục tiêu' },
  { cls: 'mi-calendar', label: 'Lịch tháng' },
  { cls: 'mi-board', label: 'Bo mạch' },
  { cls: 'mi-pie', label: 'Biểu đồ tròn' },
];

const STAGES = [
  { stage: 1, grid: '3x4', pairs: 6, mistakes: 10, peekMs: 700 },
  { stage: 2, grid: '4x4', pairs: 8, mistakes: 12, peekMs: 640 },
  { stage: 3, grid: '4x5', pairs: 10, mistakes: 14, peekMs: 580 },
  { stage: 4, grid: '4x6', pairs: 12, mistakes: 15, peekMs: 520 },
  { stage: 5, grid: '5x6', pairs: 15, mistakes: 16, peekMs: 460 },
  { stage: 6, grid: '6x6', pairs: 18, mistakes: 18, peekMs: 420 },
];

function getStageSpec(stageNum) {
  if (stageNum <= STAGES.length) return STAGES[stageNum - 1];
  const extra = stageNum - STAGES.length;
  return {
    stage: stageNum,
    grid: '6x6',
    pairs: 18,
    mistakes: Math.max(12, 18 - extra),
    peekMs: Math.max(320, 420 - extra * 25),
  };
}

function dealDeck(pairCount) {
  const chosen = shuffle(ICON_POOL.map((_, i) => i)).slice(0, pairCount);
  const deck = [];
  for (const id of chosen) deck.push(id, id);
  return shuffle(deck);
}

export function mountGame(stageEl, { onHudUpdate, onStageClear, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const wrap = document.createElement('div');
  wrap.className = 'mem-wrap';
  wrap.setAttribute('role', 'group');

  boardBox.appendChild(wrap);
  stageEl.appendChild(boardBox);

  let cardEls = [];
  let iconEls = [];

  const state = {
    stageNum: 1,
    grid: '3x4',
    pairCount: 6,
    maxMistakes: 10,
    mistakesLeft: 10,
    peekMs: 700,
    deck: [],
    matched: [],
    first: null,
    second: null,
    matchedPairs: 0,
    combo: 0,
    score: 0,
    locked: false,
    stageCleared: false,
    over: false,
  };

  let timerId = 0;
  let toastTimerId = 0;
  let toastEl = null;

  function clearTimers() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
    if (toastTimerId) {
      clearTimeout(toastTimerId);
      toastTimerId = 0;
    }
  }

  function showComboToast(combo) {
    if (combo < 2 || prefersReducedMotion()) return;
    if (toastEl) toastEl.remove();
    toastEl = document.createElement('div');
    toastEl.className = 'mem-combo-toast';
    toastEl.textContent = `Chuỗi ×${combo} (+${(combo - 1) * 10})`;
    boardBox.appendChild(toastEl);
    if (toastTimerId) clearTimeout(toastTimerId);
    toastTimerId = window.setTimeout(() => {
      if (toastEl) {
        toastEl.remove();
        toastEl = null;
      }
    }, 700);
  }

  function pushHud() {
    onHudUpdate({
      score: state.score,
      stats: [
        { label: 'Màn', value: `${state.stageNum} (${state.pairCount} cặp)` },
        { label: 'Đã ghép', value: state.matchedPairs, of: state.pairCount },
        { label: 'Lượt sai còn', value: state.mistakesLeft, of: state.maxMistakes },
      ],
      isPlaying: !state.over && !state.stageCleared,
      isPaused: false,
      isGameOver: state.over,
    });
  }

  function buildCardsDOM(total, grid) {
    wrap.textContent = '';
    wrap.dataset.grid = grid;
    wrap.setAttribute('aria-label', `Bàn lật thẻ lưới ${grid} gồm ${total / 2} cặp biểu tượng`);
    cardEls = [];
    iconEls = [];
    const animate = !prefersReducedMotion();

    for (let i = 0; i < total; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mem-card';
      if (animate) {
        btn.classList.add('is-dealt');
        const bucket = Math.min(5, Math.floor((i * 6) / total));
        if (bucket > 0) btn.classList.add(`deal-${bucket}`);
      }
      btn.dataset.idx = String(i);

      const inner = document.createElement('span');
      inner.className = 'mem-inner';
      inner.setAttribute('aria-hidden', 'true');

      const back = document.createElement('span');
      back.className = 'mem-face mem-back';

      const front = document.createElement('span');
      front.className = 'mem-face mem-front';

      const ico = document.createElement('span');
      ico.className = 'mi mem-icon';
      front.appendChild(ico);

      inner.append(back, front);
      btn.appendChild(inner);
      wrap.appendChild(btn);
      cardEls.push(btn);
      iconEls.push(ico);
    }
  }

  function render({ justMatched = null, wrongPair = null } = {}) {
    const animate = !prefersReducedMotion();
    for (let i = 0; i < state.deck.length; i++) {
      const btn = cardEls[i];
      const ico = iconEls[i];
      const meta = ICON_POOL[state.deck[i]];
      const isMatched = state.matched[i];
      const isUp = isMatched || i === state.first || i === state.second;

      btn.classList.toggle('is-up', isUp);
      btn.classList.toggle('is-matched', isMatched);
      btn.classList.remove('is-just-matched', 'is-wrong');

      if (animate && justMatched && justMatched.includes(i)) {
        void btn.offsetWidth;
        btn.classList.add('is-just-matched');
      }
      if (animate && wrongPair && wrongPair.includes(i)) {
        void btn.offsetWidth;
        btn.classList.add('is-wrong');
      }

      ico.className = `mi mem-icon ${meta.cls}`;

      if (isMatched) btn.setAttribute('aria-label', `Thẻ ${i + 1}, ${meta.label}, đã ghép xong`);
      else if (isUp) btn.setAttribute('aria-label', `Thẻ ${i + 1}, ${meta.label}`);
      else btn.setAttribute('aria-label', `Thẻ ${i + 1}, đang úp`);
    }
  }

  function loadStage(stageNum, { resetScore = false } = {}) {
    clearTimers();
    if (toastEl) {
      toastEl.remove();
      toastEl = null;
    }
    const spec = getStageSpec(stageNum);
    state.stageNum = spec.stage;
    state.grid = spec.grid;
    state.pairCount = spec.pairs;
    state.maxMistakes = spec.mistakes;
    state.mistakesLeft = spec.mistakes;
    state.peekMs = spec.peekMs;
    state.deck = dealDeck(spec.pairs);
    state.matched = new Array(spec.pairs * 2).fill(false);
    state.first = null;
    state.second = null;
    state.matchedPairs = 0;
    state.combo = 0;
    state.locked = false;
    state.stageCleared = false;
    state.over = false;
    if (resetScore) state.score = 0;

    buildCardsDOM(state.deck.length, state.grid);
    render();
    pushHud();
  }

  function pick(idx) {
    if (state.over || state.stageCleared || state.locked || state.matched[idx] || idx === state.first) return;

    if (state.first === null) {
      state.first = idx;
      render();
      return;
    }

    state.second = idx;
    render();

    const a = state.first;
    const b = state.second;
    if (state.deck[a] === state.deck[b]) {
      state.matched[a] = true;
      state.matched[b] = true;
      state.first = null;
      state.second = null;
      state.matchedPairs += 1;
      state.combo += 1;
      state.score += 20 * state.stageNum + (state.combo - 1) * 10;
      showComboToast(state.combo);
      render({ justMatched: [a, b] });
      pushHud();

      if (state.matchedPairs === state.pairCount) {
        state.stageCleared = true;
        state.score += 100 * state.stageNum + state.mistakesLeft * 10;
        pushHud();
        const nextSpec = getStageSpec(state.stageNum + 1);
        onStageClear({
          stage: state.stageNum,
          nextStage: nextSpec.stage,
          score: state.score,
          summary: `Còn ${state.mistakesLeft} lượt sai · Màn ${nextSpec.stage}: ${nextSpec.pairs} cặp thẻ (${nextSpec.grid})`,
          onContinue: () => loadStage(nextSpec.stage, { resetScore: false }),
        });
      }
      return;
    }

    state.combo = 0;
    state.locked = true;
    render({ wrongPair: [a, b] });
    clearTimers();
    timerId = window.setTimeout(() => {
      timerId = 0;
      state.first = null;
      state.second = null;
      state.locked = false;
      state.mistakesLeft -= 1;
      if (state.mistakesLeft <= 0) {
        state.over = true;
        render();
        pushHud();
        onGameOver(state.score, { won: false });
      } else {
        render();
        pushHud();
      }
    }, state.peekMs);
  }

  function onClick(e) {
    const card = e.target.closest('.mem-card');
    if (!card) return;
    pick(Number.parseInt(card.dataset.idx, 10));
  }

  wrap.addEventListener('click', onClick);

  function restart() {
    loadStage(1, { resetScore: true });
  }

  function destroy() {
    clearTimers();
    wrap.removeEventListener('click', onClick);
    stageEl.textContent = '';
  }

  restart();

  return { restart, destroy };
}
