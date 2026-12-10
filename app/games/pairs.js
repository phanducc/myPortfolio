// Lật thẻ 4×4 — ghép đủ 8 cặp với ít lượt nhất (lower-is-better), dùng bộ biểu tượng sẵn có của myPortfolio.

import { shuffle } from './kit.js';

const PAIR_COUNT = 8;
const TOTAL_CARDS = PAIR_COUNT * 2;
const MISMATCH_DELAY_MS = 650;

const ICON_DECK = [
  { cls: 'mi-memory', label: 'Vi mạch' },
  { cls: 'mi-code', label: 'Mã nguồn' },
  { cls: 'mi-cloud', label: 'Đám mây' },
  { cls: 'mi-lock', label: 'Ổ khoá' },
  { cls: 'mi-diamond', label: 'Kim cương' },
  { cls: 'mi-calculate', label: 'Máy tính' },
  { cls: 'mi-insights', label: 'Biểu đồ' },
  { cls: 'mi-games', label: 'Tay cầm' },
];

function createDeck() {
  const deck = [];
  for (let i = 0; i < PAIR_COUNT; i++) deck.push(i, i);
  return shuffle(deck);
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const wrap = document.createElement('div');
  wrap.className = 'mem-wrap';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Bàn lật thẻ 4 nhân 4 gồm 8 cặp biểu tượng');

  const cardEls = [];
  const iconEls = [];
  for (let i = 0; i < TOTAL_CARDS; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mem-card';
    btn.dataset.idx = String(i);

    const back = document.createElement('span');
    back.className = 'mem-face mem-back';
    back.setAttribute('aria-hidden', 'true');

    const front = document.createElement('span');
    front.className = 'mem-face mem-front';
    front.setAttribute('aria-hidden', 'true');

    const ico = document.createElement('span');
    ico.className = 'mi mem-icon';
    front.appendChild(ico);

    btn.append(back, front);
    wrap.appendChild(btn);
    cardEls.push(btn);
    iconEls.push(ico);
  }

  boardBox.appendChild(wrap);
  stageEl.appendChild(boardBox);

  const state = {
    deck: [],
    matched: new Array(TOTAL_CARDS).fill(false),
    first: null,
    second: null,
    moves: 0,
    matchedPairs: 0,
    locked: false,
    over: false,
  };

  let timerId = 0;

  function clearTimer() {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
  }

  function pushHud() {
    onHudUpdate({
      score: state.moves,
      stats: [{ label: 'Đã ghép', value: state.matchedPairs, of: PAIR_COUNT }],
      isPlaying: state.moves > 0 && !state.over,
      isPaused: false,
      isGameOver: state.over,
    });
  }

  function render() {
    for (let i = 0; i < TOTAL_CARDS; i++) {
      const btn = cardEls[i];
      const ico = iconEls[i];
      const meta = ICON_DECK[state.deck[i]];
      const isMatched = state.matched[i];
      const isUp = isMatched || i === state.first || i === state.second;

      btn.classList.toggle('is-up', isUp);
      btn.classList.toggle('is-matched', isMatched);
      ico.className = `mi mem-icon ${meta.cls}`;

      if (isMatched) btn.setAttribute('aria-label', `Thẻ ${i + 1}, ${meta.label}, đã ghép xong`);
      else if (isUp) btn.setAttribute('aria-label', `Thẻ ${i + 1}, ${meta.label}`);
      else btn.setAttribute('aria-label', `Thẻ ${i + 1}, đang úp`);
    }
  }

  function pick(idx) {
    if (state.over || state.locked || state.matched[idx] || idx === state.first) return;

    if (state.first === null) {
      state.first = idx;
      render();
      return;
    }

    state.second = idx;
    state.moves += 1;
    render();
    pushHud();

    const a = state.first;
    const b = state.second;
    if (state.deck[a] === state.deck[b]) {
      state.matched[a] = true;
      state.matched[b] = true;
      state.first = null;
      state.second = null;
      state.matchedPairs += 1;
      render();
      pushHud();

      if (state.matchedPairs === PAIR_COUNT) {
        state.over = true;
        pushHud();
        onGameOver(state.moves, { won: true });
      }
      return;
    }

    state.locked = true;
    clearTimer();
    timerId = setTimeout(() => {
      timerId = 0;
      state.first = null;
      state.second = null;
      state.locked = false;
      render();
    }, MISMATCH_DELAY_MS);
  }

  function onClick(e) {
    const card = e.target.closest('.mem-card');
    if (!card) return;
    pick(Number.parseInt(card.dataset.idx, 10));
  }

  wrap.addEventListener('click', onClick);

  function restart() {
    clearTimer();
    state.deck = createDeck();
    state.matched.fill(false);
    state.first = null;
    state.second = null;
    state.moves = 0;
    state.matchedPairs = 0;
    state.locked = false;
    state.over = false;
    render();
    pushHud();
  }

  function destroy() {
    clearTimer();
    wrap.removeEventListener('click', onClick);
    stageEl.textContent = '';
  }

  restart();

  return { restart, destroy };
}
