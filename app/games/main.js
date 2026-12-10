/*!
 * Ported from Morphe Manager (https://github.com/MorpheApp/morphe-manager)
 * Original source licensed under GNU General Public License v3.0 (GPL-3.0).
 * Adapted to Vanilla JavaScript / Web for myPortfolio.
 */

import {
  GAMES,
  getGameFromHash,
  createScoreTracker,
} from './config.js';

const STORAGE_PREFIX = 'pd_game_best_';

const LOADERS = {
  '2048': () => import('./game2048.js'),
  flappy: () => import('./flappy.js'),
  snake: () => import('./snake.js'),
  dino: () => import('./dino.js'),
  blocks: () => import('./blocks.js'),
  bricks: () => import('./bricks.js'),
  miner: () => import('./miner.js'),
  pairs: () => import('./pairs.js'),
};

function readBest(gameId) {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + gameId);
    if (raw === null) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeBest(gameId, value) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + gameId, String(Math.round(value)));
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage (chế độ ẩn danh / hết dung lượng)
  }
}

function getPalette() {
  const styles = getComputedStyle(document.documentElement);
  const read = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
  return {
    bg: read('--bg-color', '#000000'),
    surface: read('--surface', '#000000'),
    text: read('--text-color', '#ffffff'),
    ink: read('--ink', '#ffffff'),
    ink2: read('--ink-2', 'rgba(255, 255, 255, 0.66)'),
    ink3: read('--ink-3', 'rgba(255, 255, 255, 0.5)'),
    stroke: read('--stroke', 'rgba(255, 255, 255, 0.16)'),
    stroke2: read('--stroke-2', 'rgba(255, 255, 255, 0.32)'),
    accent: read('--game-accent', '#ffffff'),
  };
}

const tablistEl = document.getElementById('game-tablist');
const panelEl = document.getElementById('game-panel');
const titleEl = document.getElementById('game-title');
const subtitleEl = document.getElementById('game-subtitle');
const hudScoreEl = document.getElementById('hud-score');
const hudBestEl = document.getElementById('hud-best');
const hudBestTileEl = document.getElementById('hud-best-tile');
const hudExtrasEl = document.getElementById('hud-extras');
const stageFrameEl = document.getElementById('game-stage-frame');
const stageEl = document.getElementById('game-stage');
const controlsHintEl = document.getElementById('game-controls-hint');
const btnPause = document.getElementById('btn-pause');
const btnRestart = document.getElementById('btn-restart');
const overlayEl = document.getElementById('game-overlay');
const overlayTitleEl = document.getElementById('game-overlay-title');
const overlayScoreEl = document.getElementById('game-overlay-score');
const overlayRecordEl = document.getElementById('game-overlay-record');
const overlayActionBtn = document.getElementById('game-overlay-action');
const overlayIconEl = document.getElementById('game-overlay-icon');
const overlayActionLabelEl = document.getElementById('game-overlay-action-label');
const liveEl = document.getElementById('game-live');

const tabButtons = Array.from(tablistEl.querySelectorAll('[role="tab"]'));

let currentConfig = null;
let currentGame = null;
let currentTracker = null;
let currentState = { isPlaying: false, isPaused: false, isGameOver: false, isStarted: false };
let mountSeq = 0;

function announce(message) {
  if (!liveEl) return;
  liveEl.textContent = '';
  requestAnimationFrame(() => {
    liveEl.textContent = message;
  });
}

function renderStats(stats) {
  hudExtrasEl.textContent = '';
  if (!Array.isArray(stats) || stats.length === 0) return;
  for (const stat of stats) {
    const tile = document.createElement('div');
    tile.className = 'hud-tile';

    const label = document.createElement('span');
    label.className = 'hud-label';
    label.textContent = stat.label;

    const val = document.createElement('span');
    val.className = 'hud-value';
    val.textContent = stat.of !== undefined && stat.of !== null
      ? `${stat.value}/${stat.of}`
      : String(stat.value);

    tile.append(label, val);
    hudExtrasEl.appendChild(tile);
  }
}

function hideOverlay() {
  overlayEl.hidden = true;
}

function showPauseOverlay() {
  overlayTitleEl.textContent = 'Tạm dừng';
  overlayScoreEl.hidden = true;
  overlayRecordEl.hidden = true;
  overlayIconEl.className = 'ico mi mi-play';
  overlayActionLabelEl.textContent = 'Tiếp tục';
  overlayActionBtn.dataset.mode = 'resume';
  overlayEl.hidden = false;
  overlayActionBtn.focus({ preventScroll: true });
}

function showGameOverOverlay() {
  if (!currentConfig || !currentTracker) return;
  const fmt = currentConfig.formatScore;
  overlayTitleEl.textContent = 'Kết thúc';
  overlayScoreEl.textContent = `Điểm: ${fmt(currentTracker.value)}`;
  overlayScoreEl.hidden = false;

  if (currentTracker.isNewRecord) {
    overlayRecordEl.textContent = 'Kỷ lục mới!';
    overlayRecordEl.className = 'game-overlay-record is-new';
    announce(`Kết thúc. Điểm ${fmt(currentTracker.value)}. Kỷ lục mới!`);
  } else {
    overlayRecordEl.textContent = `Kỷ lục: ${fmt(currentTracker.high)}`;
    overlayRecordEl.className = 'game-overlay-record';
    announce(`Kết thúc. Điểm ${fmt(currentTracker.value)}. Kỷ lục ${fmt(currentTracker.high)}.`);
  }
  overlayRecordEl.hidden = false;
  overlayIconEl.className = 'ico mi mi-refresh';
  overlayActionLabelEl.textContent = 'Chơi lại';
  overlayActionBtn.dataset.mode = 'restart';
  overlayEl.hidden = false;
  overlayActionBtn.focus({ preventScroll: true });
}

function syncHud(payload = {}) {
  if (!currentConfig || !currentTracker) return;
  if (typeof payload.score === 'number') {
    currentTracker.value = payload.score;
  }
  if (typeof payload.isPlaying === 'boolean') currentState.isPlaying = payload.isPlaying;
  if (typeof payload.isPaused === 'boolean') currentState.isPaused = payload.isPaused;
  if (typeof payload.isGameOver === 'boolean') currentState.isGameOver = payload.isGameOver;
  if (typeof payload.isStarted === 'boolean') currentState.isStarted = payload.isStarted;

  const fmt = currentConfig.formatScore;
  hudScoreEl.textContent = fmt(currentTracker.value);
  hudBestEl.textContent = fmt(currentTracker.best);
  hudBestTileEl.classList.toggle('is-record', currentTracker.isNewRecord);

  if (Array.isArray(payload.stats)) {
    renderStats(payload.stats);
  }

  if (currentConfig.realTime) {
    btnPause.hidden = false;
    btnPause.disabled = !currentState.isPlaying;
  } else {
    btnPause.hidden = true;
    btnPause.disabled = true;
  }

  if (currentState.isGameOver) {
    showGameOverOverlay();
  } else if (currentState.isPaused) {
    showPauseOverlay();
  } else {
    hideOverlay();
  }
}

function updateTabsUI(gameId) {
  for (const btn of tabButtons) {
    const selected = btn.dataset.gameId === gameId;
    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    btn.tabIndex = selected ? 0 : -1;
    if (selected) {
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  panelEl.setAttribute('aria-labelledby', `tab-${gameId}`);
  panelEl.dataset.game = gameId;
  stageFrameEl.dataset.game = gameId;
}

function unmountCurrentGame() {
  if (currentTracker) {
    currentTracker.commit();
  }
  if (currentGame && typeof currentGame.destroy === 'function') {
    currentGame.destroy();
  }
  currentGame = null;
  stageEl.textContent = '';
  hideOverlay();
}

async function selectGame(gameConfig, { updateHash = true } = {}) {
  if (!gameConfig) return;
  if (currentConfig && currentConfig.id === gameConfig.id && currentGame) return;

  const seq = ++mountSeq;
  unmountCurrentGame();

  currentConfig = gameConfig;
  currentState = { isPlaying: false, isPaused: false, isGameOver: false, isStarted: false };
  currentTracker = createScoreTracker(gameConfig, readBest(gameConfig.id), (best) => {
    writeBest(gameConfig.id, best);
  });

  updateTabsUI(gameConfig.id);
  titleEl.textContent = gameConfig.title;
  subtitleEl.textContent = gameConfig.subtitle;
  controlsHintEl.textContent = gameConfig.controlsHint;
  document.title = `${gameConfig.title} | Trò chơi | Phan Đức`;

  if (updateHash && window.location.hash.toLowerCase() !== gameConfig.hash) {
    try {
      window.history.replaceState(null, '', gameConfig.hash);
    } catch {
      window.location.hash = gameConfig.hash;
    }
  }

  renderStats([]);
  syncHud({ score: 0, stats: [], isPlaying: false, isPaused: false, isGameOver: false, isStarted: false });

  const loader = LOADERS[gameConfig.id];
  if (!loader) return;

  try {
    const mod = await loader();
    if (seq !== mountSeq) return;

    currentGame = mod.mountGame(stageEl, {
      onHudUpdate(update) {
        if (seq !== mountSeq) return;
        syncHud(update);
      },
      onGameOver(finalScore) {
        if (seq !== mountSeq || !currentTracker) return;
        if (typeof finalScore === 'number') {
          currentTracker.value = finalScore;
        }
        currentTracker.commit();
        currentState.isGameOver = true;
        currentState.isPlaying = false;
        currentState.isPaused = false;
        syncHud({ isGameOver: true, isPlaying: false, isPaused: false });
      },
      getPalette,
    });
  } catch (err) {
    if (seq !== mountSeq) return;
    const msg = document.createElement('p');
    msg.className = 'form-msg err';
    msg.textContent = 'Không tải được trò chơi. Vui lòng thử tải lại trang.';
    stageEl.textContent = '';
    stageEl.appendChild(msg);
    console.error(err);
  }
}

function pauseActiveGame() {
  if (!currentConfig || !currentConfig.realTime || !currentGame) return;
  if (currentTracker) currentTracker.commit();
  if (currentState.isPlaying && typeof currentGame.pause === 'function') {
    currentGame.pause();
  }
}

function resumeActiveGame() {
  if (!currentGame || typeof currentGame.resume !== 'function') return;
  if (currentState.isPaused) {
    currentGame.resume();
  }
}

function restartActiveGame() {
  if (!currentGame || !currentTracker) return;
  currentTracker.reset();
  currentState = { isPlaying: false, isPaused: false, isGameOver: false, isStarted: false };
  hideOverlay();
  syncHud({ score: 0, isPlaying: false, isPaused: false, isGameOver: false, isStarted: false });
  currentGame.restart();
}

// Sự kiện click chọn tab và điều hướng bàn phím chuẩn WAI-ARIA Tabs (selection by activation)
tablistEl.addEventListener('click', (e) => {
  const tab = e.target.closest('[role="tab"]');
  if (!tab) return;
  const game = GAMES.find((g) => g.id === tab.dataset.gameId);
  if (game) selectGame(game, { updateHash: true });
});

tablistEl.addEventListener('keydown', (e) => {
  const currentIdx = tabButtons.indexOf(document.activeElement);
  if (currentIdx === -1) return;

  let nextIdx = -1;
  if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabButtons.length;
  else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + tabButtons.length) % tabButtons.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = tabButtons.length - 1;

  if (nextIdx !== -1) {
    e.preventDefault();
    tabButtons[nextIdx].focus();
  }
});

btnPause.addEventListener('click', () => {
  pauseActiveGame();
});

btnRestart.addEventListener('click', () => {
  restartActiveGame();
});

overlayActionBtn.addEventListener('click', () => {
  if (overlayActionBtn.dataset.mode === 'resume') {
    resumeActiveGame();
  } else {
    restartActiveGame();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (!currentConfig || !currentConfig.realTime) return;
    if (currentState.isPlaying) {
      e.preventDefault();
      pauseActiveGame();
    } else if (currentState.isPaused) {
      e.preventDefault();
      resumeActiveGame();
    }
  }
});

window.addEventListener('hashchange', () => {
  const target = getGameFromHash(window.location.hash);
  selectGame(target, { updateHash: false });
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseActiveGame();
    if (currentTracker) currentTracker.commit();
  }
});

window.addEventListener('pagehide', () => {
  if (currentTracker) currentTracker.commit();
});

// Khởi chạy game theo URL hash (mặc định là 2048)
const initialGame = getGameFromHash(window.location.hash);
selectGame(initialGame, { updateHash: Boolean(window.location.hash) });
