/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

// Hằng số lưới 4x4, số lượt sai tối đa và điểm thưởng giữ nguyên theo PairsGame.kt
const PAIRS_GRID = 4;
const TOTAL_CARDS = PAIRS_GRID * PAIRS_GRID;
const PAIRS_COUNT = TOTAL_CARDS / 2;
const PAIRS_STRIKES = 8;
const PAIRS_MATCH_POINTS = 20;
const PAIRS_BOARD_BONUS = 50;
const PAIRS_PEEK_MS = 800;

// 8 cặp biểu tượng Material Symbols khớp đúng PairsGame.kt
const SYMBOLS = [
  { cls: 'mi-star', name: 'Ngôi sao' },
  { cls: 'mi-favorite', name: 'Trái tim' },
  { cls: 'mi-bolt', name: 'Tia sét' },
  { cls: 'mi-cloud', name: 'Đám mây' },
  { cls: 'mi-pets', name: 'Dấu chân' },
  { cls: 'mi-music-note', name: 'Nốt nhạc' },
  { cls: 'mi-anchor', name: 'Mỏ neo' },
  { cls: 'mi-umbrella', name: 'Cây dù' },
];

function deal() {
  const deck = [];
  for (let i = 0; i < PAIRS_COUNT; i++) {
    deck.push(i, i);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function mountGame(stageEl, { onHudUpdate, onGameOver }) {
  stageEl.textContent = '';

  const boardBox = document.createElement('div');
  boardBox.className = 'game-board-box';

  const wrapEl = document.createElement('div');
  wrapEl.className = 'pairs-wrap';

  // Thanh chấm hiển thị số lượt sai còn lại giống PairsGame.kt
  const strikesEl = document.createElement('div');
  strikesEl.className = 'pairs-strikes';
  strikesEl.setAttribute('aria-hidden', 'true');
  const dotEls = [];
  for (let i = 0; i < PAIRS_STRIKES; i++) {
    const dot = document.createElement('span');
    dot.className = 'pairs-dot is-left';
    strikesEl.appendChild(dot);
    dotEls.push(dot);
  }

  const gridEl = document.createElement('div');
  gridEl.className = 'pairs-grid';
  gridEl.setAttribute('role', 'group');
  gridEl.setAttribute('aria-label', 'Bàn lật thẻ ghép cặp 4 nhân 4');

  const cardEls = [];
  const symEls = [];
  for (let i = 0; i < TOTAL_CARDS; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pairs-card';
    btn.dataset.index = String(i);

    const back = document.createElement('span');
    back.className = 'pairs-face pairs-back';
    back.setAttribute('aria-hidden', 'true');

    const front = document.createElement('span');
    front.className = 'pairs-face pairs-front';
    front.setAttribute('aria-hidden', 'true');

    const sym = document.createElement('span');
    sym.className = 'mi pairs-sym';
    front.appendChild(sym);

    btn.append(back, front);
    gridEl.appendChild(btn);
    cardEls.push(btn);
    symEls.push(sym);
  }

  wrapEl.append(strikesEl, gridEl);
  boardBox.appendChild(wrapEl);
  stageEl.appendChild(boardBox);

  const state = {
    cards: deal(),
    matched: new Array(TOTAL_CARDS).fill(false),
    firstPick: null,
    secondPick: null,
    strikes: PAIRS_STRIKES,
    score: 0,
    isStarted: false,
    isGameOver: false,
  };

  let resolveTimer = 0;

  function clearResolveTimer() {
    if (resolveTimer) {
      clearTimeout(resolveTimer);
      resolveTimer = 0;
    }
  }

  function isFaceUp(index) {
    return state.matched[index] || index === state.firstPick || index === state.secondPick;
  }

  function emitHud() {
    onHudUpdate({
      score: state.score,
      stats: [{ label: 'Lượt sai còn', value: state.strikes, of: PAIRS_STRIKES }],
      isStarted: state.isStarted,
      isGameOver: state.isGameOver,
      isPaused: false,
      isPlaying: state.isStarted && !state.isGameOver,
    });
  }

  function render() {
    for (let i = 0; i < PAIRS_STRIKES; i++) {
      dotEls[i].classList.toggle('is-left', i < state.strikes);
    }

    for (let i = 0; i < TOTAL_CARDS; i++) {
      const btn = cardEls[i];
      const symEl = symEls[i];
      const symIdx = state.cards[i];
      const symInfo = SYMBOLS[symIdx];
      const up = isFaceUp(i);
      const matched = state.matched[i];

      btn.classList.toggle('is-up', up);
      btn.classList.toggle('is-matched', matched);
      symEl.className = `mi pairs-sym ${symInfo.cls}`;
      symEl.dataset.sym = String(symIdx);

      if (matched) {
        btn.setAttribute('aria-label', `Thẻ ${i + 1}, ${symInfo.name}, đã ghép`);
      } else if (up) {
        btn.setAttribute('aria-label', `Thẻ ${i + 1}, ${symInfo.name}`);
      } else {
        btn.setAttribute('aria-label', `Thẻ ${i + 1}, đang úp`);
      }
    }
  }

  function dealNextBoard() {
    state.score += PAIRS_BOARD_BONUS;
    state.cards = deal();
    state.matched = new Array(TOTAL_CARDS).fill(false);
  }

  function resolvePair() {
    resolveTimer = 0;
    const first = state.firstPick;
    const second = state.secondPick;
    if (first === null || second === null) return;

    state.firstPick = null;
    state.secondPick = null;

    if (state.cards[first] === state.cards[second]) {
      state.matched[first] = true;
      state.matched[second] = true;
      state.score += PAIRS_MATCH_POINTS;
      state.strikes = Math.min(PAIRS_STRIKES, state.strikes + 1);
      if (state.matched.every(Boolean)) {
        dealNextBoard();
      }
      render();
      emitHud();
    } else {
      state.strikes -= 1;
      if (state.strikes <= 0) {
        state.isGameOver = true;
        render();
        emitHud();
        onGameOver(state.score);
      } else {
        render();
        emitHud();
      }
    }
  }

  function flip(index) {
    if (
      state.isGameOver ||
      state.secondPick !== null ||
      state.matched[index] ||
      index === state.firstPick
    ) {
      return;
    }

    state.isStarted = true;
    if (state.firstPick === null) {
      state.firstPick = index;
      render();
      emitHud();
    } else {
      state.secondPick = index;
      render();
      emitHud();
      clearResolveTimer();
      resolveTimer = setTimeout(resolvePair, PAIRS_PEEK_MS);
    }
  }

  function onGridClick(e) {
    const card = e.target.closest('.pairs-card');
    if (!card) return;
    const index = Number.parseInt(card.dataset.index, 10);
    flip(index);
  }

  gridEl.addEventListener('click', onGridClick);

  function restart() {
    clearResolveTimer();
    state.cards = deal();
    state.matched = new Array(TOTAL_CARDS).fill(false);
    state.firstPick = null;
    state.secondPick = null;
    state.strikes = PAIRS_STRIKES;
    state.score = 0;
    state.isStarted = false;
    state.isGameOver = false;
    render();
    emitHud();
  }

  function destroy() {
    clearResolveTimer();
    gridEl.removeEventListener('click', onGridClick);
    stageEl.textContent = '';
  }

  restart();

  return { restart, destroy };
}
