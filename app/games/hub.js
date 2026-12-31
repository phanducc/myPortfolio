// Bộ điều phối trang /games/: hiển thị bảng chọn 8 trò chơi, bật cửa sổ popup khi chọn game, quản lý vòng đời module, HUD và kỷ lục.

import { initCommandPalette } from '../lib/cmdk.js';
import { burstStars, initShootingStars, rollNumberText } from '../lib/fx.js';
import { initMemeEasterEggs } from '../lib/memes.js';
import { initScrollCat } from '../lib/scroll-cat.js';
import { CATALOG, findGameByHash, isBetterMetric } from './catalog.js';
import { prefersReducedMotion } from './kit.js';
import { createOverlayController } from './overlays.js';
import { readBest, refreshLauncherRecords, writeBest } from './records.js';
import {
  playClick,
  playOver,
  playPause,
  playRecord,
  playScore,
  playStage,
  toggleHaptic,
  toggleSound,
  unlockAudio,
} from './sound.js';

const DEFAULT_TITLE = 'Trò chơi | Phan Đức';

const MODULES = {
  2048: () => import('./g2048.js'),
  flappy: () => import('./flappy.js'),
  snake: () => import('./snake.js'),
  dino: () => import('./dino.js'),
  blocks: () => import('./blocks.js'),
  bricks: () => import('./bricks.js'),
  miner: () => import('./miner.js'),
  pairs: () => import('./pairs.js'),
};

const gridEl = document.getElementById('games-grid');
const backdropEl = document.getElementById('game-modal-backdrop');
const panelEl = document.getElementById('game-panel');
const modalIconEl = document.getElementById('game-modal-icon');
const titleEl = document.getElementById('game-title');
const subtitleEl = document.getElementById('game-subtitle');
const metricLabelEl = document.getElementById('hud-metric-label');
const metricValEl = document.getElementById('hud-metric');
const bestTileEl = document.getElementById('hud-best-tile');
const bestValEl = document.getElementById('hud-best');
const extrasEl = document.getElementById('hud-extras');
const stageFrameEl = document.getElementById('game-stage-frame');
const stageEl = document.getElementById('game-stage');
const controlsHintEl = document.getElementById('game-controls-hint');
const btnPause = /** @type {HTMLButtonElement} */ (document.getElementById('btn-pause'));
const btnRestart = /** @type {HTMLButtonElement} */ (document.getElementById('btn-restart'));
const btnClose = /** @type {HTMLButtonElement} */ (document.getElementById('btn-close-game'));
const overlayEl = document.getElementById('game-overlay');
const overlayMemeEl = document.getElementById('game-overlay-meme');
const overlayTitleEl = document.getElementById('game-overlay-title');
const overlayScoreEl = document.getElementById('game-overlay-score');
const overlayRecordEl = document.getElementById('game-overlay-record');
const overlayActionBtn = document.getElementById('game-overlay-action');
const overlayCloseBtn = document.getElementById('game-overlay-close');
const overlayIconEl = document.getElementById('game-overlay-icon');
const overlayActionLabelEl = document.getElementById('game-overlay-action-label');
const shortcutsOverlayEl = document.getElementById('game-shortcuts-overlay');
const shortcutsListEl = document.getElementById('game-shortcuts-list');
const btnShortcutsClose = document.getElementById('btn-shortcuts-close');
const btnSound = document.getElementById('btn-sound');
const btnHaptic = document.getElementById('btn-haptic');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnShortcuts = document.getElementById('btn-shortcuts');
const liveEl = document.getElementById('game-live');
const gamesNavLink = document.querySelector('.games-top-nav a.active');

let activeMeta = null;
let activeHandle = null;
let mountToken = 0;
let lastTriggerEl = null;
let backdropPointerDown = false;
let playedRecordSfxThisRound = false;

let savedBest = 0;
let roundStartBest = 0;
let metricValue = 0;
let hasNewRecord = false;
let stageContinueCb = null;
let hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };

function isModalOpen() {
  return Boolean(backdropEl && !backdropEl.hidden);
}

function announce(text) {
  if (!liveEl) return;
  liveEl.textContent = '';
  requestAnimationFrame(() => {
    liveEl.textContent = text;
  });
}

function commitRecord(value) {
  if (!activeMeta) return;
  if (isBetterMetric(value, savedBest)) {
    savedBest = value;
    writeBest(activeMeta.id, savedBest);
  }
  if (isBetterMetric(value, roundStartBest)) {
    hasNewRecord = true;
  }
}

function pauseActive({ silent = false } = {}) {
  if (!activeMeta || !activeMeta.realTime || !activeHandle) return;
  commitRecord(metricValue);
  if (hudState.isPlaying && typeof activeHandle.pause === 'function') {
    activeHandle.pause();
    if (!silent) playPause();
  }
}

function resumeActive({ silent = false } = {}) {
  if (!activeHandle || typeof activeHandle.resume !== 'function') return;
  if (hudState.isPaused) {
    activeHandle.resume();
    if (!silent) playPause();
    overlays.focusArena();
  }
}

const overlays = createOverlayController({
  backdropEl,
  panelEl,
  overlayEl,
  overlayMemeEl,
  overlayTitleEl,
  overlayScoreEl,
  overlayRecordEl,
  overlayActionBtn,
  overlayIconEl,
  overlayActionLabelEl,
  shortcutsOverlayEl,
  shortcutsListEl,
  btnShortcutsClose,
  btnSound,
  btnHaptic,
  btnFullscreen,
  btnShortcuts,
  announce,
  getContext: () => ({ activeMeta, metricValue, savedBest, hasNewRecord, hudState }),
  pauseActive,
  resumeActive,
});

function renderExtras(stats) {
  extrasEl.textContent = '';
  if (!Array.isArray(stats) || stats.length === 0) return;
  for (const item of stats) {
    const tile = document.createElement('div');
    tile.className = 'hud-tile';
    const lb = document.createElement('span');
    lb.className = 'hud-label';
    lb.textContent = item.label;
    const val = document.createElement('span');
    val.className = 'hud-value';
    val.textContent =
      item.of !== undefined && item.of !== null ? `${item.value}/${item.of}` : String(item.value);
    tile.append(lb, val);
    extrasEl.appendChild(tile);
  }
}

function displayBest() {
  if (!activeMeta) return '—';
  const liveBest = Math.max(savedBest, metricValue);
  return liveBest > 0 ? activeMeta.formatMetric(liveBest) : '0';
}

function syncHud(update = {}) {
  if (!activeMeta) return;
  const wasNewRecord = hasNewRecord;
  const prevFormatted = activeMeta.formatMetric(metricValue);
  let bumped = false;
  if (typeof update.score === 'number') {
    if (update.score > metricValue && update.score > 0) bumped = true;
    metricValue = update.score;
    if (isBetterMetric(metricValue, roundStartBest)) {
      hasNewRecord = true;
    }
  }
  if (typeof update.isPlaying === 'boolean') hudState.isPlaying = update.isPlaying;
  if (typeof update.isPaused === 'boolean') hudState.isPaused = update.isPaused;
  if (typeof update.isGameOver === 'boolean') hudState.isOver = update.isGameOver;
  if (typeof update.won === 'boolean') hudState.didWin = update.won;

  const nextFormatted = activeMeta.formatMetric(metricValue);
  if (bumped && !prefersReducedMotion()) {
    rollNumberText(metricValEl, nextFormatted, prevFormatted);
    metricValEl.classList.remove('is-bumped');
    void metricValEl.offsetWidth;
    metricValEl.classList.add('is-bumped');
  } else {
    rollNumberText(metricValEl, nextFormatted);
  }
  bestValEl.textContent = displayBest();
  bestTileEl.classList.toggle('is-record', hasNewRecord);
  bestTileEl.classList.toggle('glow-border', hasNewRecord);

  if (bumped && !hudState.isOver && !hudState.stageClear) {
    if (!wasNewRecord && hasNewRecord && roundStartBest > 0 && !playedRecordSfxThisRound) {
      playedRecordSfxThisRound = true;
      playRecord();
      const rect = bestTileEl.getBoundingClientRect();
      burstStars({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, count: 24 });
    } else if (!update.silentScore) {
      playScore();
    }
  }

  if (Array.isArray(update.stats)) {
    renderExtras(update.stats);
  }

  if (activeMeta.realTime) {
    btnPause.hidden = false;
    btnPause.disabled = !hudState.isPlaying;
  } else {
    btnPause.hidden = true;
    btnPause.disabled = true;
  }

  if (hudState.stageClear) return;

  if (hudState.isOver) {
    overlays.showEndOverlay(hudState.didWin);
  } else if (hudState.isPaused) {
    overlays.showPauseOverlay();
  } else {
    overlayEl.hidden = true;
  }
}

function unmountActive() {
  if (activeMeta) commitRecord(metricValue);
  if (activeHandle && typeof activeHandle.destroy === 'function') {
    activeHandle.destroy();
  }
  activeHandle = null;
  stageContinueCb = null;
  stageEl.textContent = '';
  overlays.resetOverlays();
}

function closeGame({ clearHash = true, restoreFocus = true } = {}) {
  if (!isModalOpen() && !activeMeta) return;

  ++mountToken;
  unmountActive();
  activeMeta = null;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };

  overlays.exitFullscreen();
  backdropEl.hidden = true;
  document.body.classList.remove('no-scroll');
  document.title = DEFAULT_TITLE;
  overlays.syncUtilButtons();

  if (clearHash && window.location.hash) {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      window.location.hash = '';
    }
  }

  refreshLauncherRecords(gridEl);

  if (restoreFocus && lastTriggerEl && document.contains(lastTriggerEl)) {
    lastTriggerEl.focus({ preventScroll: true });
  }
  announce('Đã đóng cửa sổ trò chơi.');
}

async function openGame(meta, { pushHash = true, triggerEl = null } = {}) {
  if (!meta) return;
  unlockAudio();
  lastTriggerEl = triggerEl || document.getElementById(`card-${meta.id}`) || lastTriggerEl;

  if (isModalOpen() && activeMeta && activeMeta.id === meta.id && activeHandle) {
    overlays.focusArena();
    return;
  }

  const token = ++mountToken;
  unmountActive();

  activeMeta = meta;
  savedBest = readBest(meta.id);
  roundStartBest = savedBest;
  metricValue = 0;
  hasNewRecord = false;
  playedRecordSfxThisRound = false;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };

  panelEl.dataset.game = meta.id;
  panelEl.dataset.tone = meta.tone || 'accent';
  stageFrameEl.dataset.game = meta.id;
  if (modalIconEl) {
    modalIconEl.className = `mi ${meta.icon || 'mi-games'}`;
  }
  titleEl.textContent = meta.title;
  subtitleEl.textContent = meta.subtitle;
  metricLabelEl.textContent = meta.metricLabel;
  controlsHintEl.textContent = meta.controlsHint;
  overlays.renderShortcuts(meta);
  document.title = `${meta.title} | ${DEFAULT_TITLE}`;

  backdropEl.hidden = false;
  document.body.classList.add('no-scroll');
  panelEl.scrollTop = 0;
  overlays.syncUtilButtons();

  if (!prefersReducedMotion()) {
    panelEl.classList.remove('is-opening');
    void panelEl.offsetWidth;
    panelEl.classList.add('is-opening');
  }

  if (pushHash && window.location.hash.toLowerCase() !== meta.hash) {
    try {
      window.history.replaceState(null, '', meta.hash);
    } catch {
      window.location.hash = meta.hash;
    }
  }

  renderExtras([]);
  syncHud({ score: 0, stats: [], isPlaying: false, isPaused: false, isGameOver: false, won: false });
  playClick();
  overlays.focusArena();

  const loader = MODULES[meta.id];
  if (!loader) return;

  try {
    const mod = await loader();
    if (token !== mountToken) return;

    activeHandle = mod.mountGame(stageEl, {
      onHudUpdate(payload) {
        if (token !== mountToken) return;
        syncHud(payload);
      },
      onStageClear({ stage, nextStage, score, summary, onContinue }) {
        if (token !== mountToken) return;
        if (typeof score === 'number') metricValue = score;
        commitRecord(metricValue);
        hudState.stageClear = true;
        hudState.isPlaying = false;
        stageContinueCb = onContinue;
        syncHud({ score: metricValue, isPlaying: false, isPaused: false, isGameOver: false });
        playStage();
        overlays.showStageClearOverlay({ stage, nextStage, summary });
      },
      onGameOver(finalValue, opts = {}) {
        if (token !== mountToken) return;
        const won = Boolean(opts && opts.won);
        hudState.stageClear = false;
        stageContinueCb = null;
        if (typeof finalValue === 'number') metricValue = finalValue;
        commitRecord(metricValue);
        syncHud({ isGameOver: true, isPlaying: false, isPaused: false, won });
        if (won || (hasNewRecord && roundStartBest > 0)) {
          playRecord();
        } else {
          playOver();
        }
      },
    });

    if (!prefersReducedMotion()) {
      stageEl.classList.remove('is-entering');
      void stageEl.offsetWidth;
      stageEl.classList.add('is-entering');
    }

    announce(`Đã mở trò chơi ${meta.title}.`);
    overlays.focusArena();
  } catch (err) {
    if (token !== mountToken) return;
    const p = document.createElement('p');
    p.className = 'form-msg err';
    p.textContent = 'Không tải được trò chơi. Vui lòng thử tải lại trang.';
    stageEl.textContent = '';
    stageEl.appendChild(p);
    console.error(err);
  }
}

function restartActive() {
  if (!activeMeta || !activeHandle) return;
  unlockAudio();
  commitRecord(metricValue);
  roundStartBest = savedBest;
  metricValue = 0;
  hasNewRecord = false;
  playedRecordSfxThisRound = false;
  stageContinueCb = null;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };
  overlays.resetOverlays();
  overlays.syncUtilButtons();
  syncHud({ score: 0, isPlaying: false, isPaused: false, isGameOver: false, won: false });
  activeHandle.restart();
  playClick();
  overlays.focusArena();
}

gridEl.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const card = target ? target.closest('.game-card') : null;
  if (!(card instanceof HTMLElement)) return;
  const meta = CATALOG.find((item) => item.id === card.dataset.gameId);
  if (meta) openGame(meta, { pushHash: true, triggerEl: card });
});

panelEl.addEventListener('pointerdown', () => {
  unlockAudio();
});
panelEl.addEventListener('keydown', () => {
  unlockAudio();
});

btnPause.addEventListener('click', () => pauseActive());
btnRestart.addEventListener('click', restartActive);
btnClose.addEventListener('click', () => closeGame());
overlayCloseBtn.addEventListener('click', () => closeGame());

if (btnSound) {
  btnSound.addEventListener('click', () => {
    const on = toggleSound();
    overlays.syncUtilButtons();
    if (on) playClick();
    announce(on ? 'Đã bật âm thanh.' : 'Đã tắt âm thanh.');
  });
}
if (btnHaptic) {
  btnHaptic.addEventListener('click', () => {
    const on = toggleHaptic();
    overlays.syncUtilButtons();
    playClick();
    announce(on ? 'Đã bật phản hồi rung.' : 'Đã tắt phản hồi rung.');
  });
}
if (btnFullscreen) {
  btnFullscreen.addEventListener('click', () => {
    overlays.toggleFullscreen();
  });
}
if (btnShortcuts) {
  btnShortcuts.addEventListener('click', () => {
    if (overlays.isShortcutsOpen()) overlays.closeShortcutsOverlay();
    else overlays.openShortcutsOverlay();
  });
}
if (btnShortcutsClose) {
  btnShortcutsClose.addEventListener('click', () => overlays.closeShortcutsOverlay());
}
document.addEventListener('fullscreenchange', overlays.syncUtilButtons);

backdropEl.addEventListener('pointerdown', (e) => {
  backdropPointerDown = e.target === backdropEl;
});
backdropEl.addEventListener('click', (e) => {
  if (backdropPointerDown && e.target === backdropEl) {
    closeGame();
  }
  backdropPointerDown = false;
});

if (gamesNavLink) {
  gamesNavLink.addEventListener('click', (e) => {
    if (isModalOpen()) {
      e.preventDefault();
      closeGame();
    }
  });
}

overlayActionBtn.addEventListener('click', () => {
  const mode = overlayActionBtn.dataset.mode;
  if (mode === 'resume') {
    resumeActive();
  } else if (mode === 'next-stage' && typeof stageContinueCb === 'function') {
    const fn = stageContinueCb;
    stageContinueCb = null;
    hudState.stageClear = false;
    overlayEl.hidden = true;
    playClick();
    fn();
    overlays.focusArena();
  } else {
    restartActive();
  }
});

window.addEventListener('keydown', (e) => {
  if (!isModalOpen()) return;

  if (e.key === 'Tab') {
    const list = overlays.getFocusableInModal();
    if (!list.length) {
      e.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey) {
      if (
        document.activeElement === first ||
        document.activeElement === panelEl ||
        !panelEl.contains(document.activeElement)
      ) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !panelEl.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
    return;
  }

  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target instanceof Element ? e.target.tagName : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'Escape') {
    e.preventDefault();
    if (overlays.isShortcutsOpen()) {
      overlays.closeShortcutsOverlay();
    } else if (activeMeta && activeMeta.realTime && hudState.isPlaying) {
      pauseActive();
    } else {
      closeGame();
    }
    return;
  }

  if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (overlays.isShortcutsOpen()) overlays.closeShortcutsOverlay();
    else overlays.openShortcutsOverlay();
    return;
  }

  if (overlays.isShortcutsOpen()) {
    if (!['Shift', 'Alt', 'Control', 'Meta'].includes(e.key)) {
      e.preventDefault();
    }
    e.stopImmediatePropagation();
    return;
  }

  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    const on = toggleSound();
    overlays.syncUtilButtons();
    if (on) playClick();
    announce(on ? 'Đã bật âm thanh.' : 'Đã tắt âm thanh.');
    return;
  }

  if (e.key === 'f' || e.key === 'F') {
    e.preventDefault();
    overlays.toggleFullscreen();
    return;
  }

  if (e.key === 'r' || e.key === 'R') {
    e.preventDefault();
    restartActive();
    return;
  }

  if (e.key === 'p' || e.key === 'P') {
    if (!activeMeta || !activeMeta.realTime) return;
    if (overlays.isShortcutsOpen())
      overlays.closeShortcutsOverlay({ restoreFocus: false, resumeIfAutoPaused: false });
    if (hudState.isPlaying) {
      e.preventDefault();
      pauseActive();
    } else if (hudState.isPaused) {
      e.preventDefault();
      resumeActive();
    }
  }
});

window.addEventListener('hashchange', () => {
  const meta = findGameByHash(window.location.hash);
  if (meta) {
    openGame(meta, { pushHash: false });
  } else {
    closeGame({ clearHash: false });
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseActive({ silent: true });
    if (activeMeta) commitRecord(metricValue);
  }
});

window.addEventListener('pagehide', () => {
  if (activeMeta) commitRecord(metricValue);
});

overlays.syncUtilButtons();
refreshLauncherRecords(gridEl);
initMemeEasterEggs({ page: 'games' });
initCommandPalette();
initShootingStars();
initScrollCat();

const initialMeta = findGameByHash(window.location.hash);
if (initialMeta) {
  openGame(initialMeta, { pushHash: false });
}
