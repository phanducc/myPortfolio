// Bộ điều phối trang /games/: quản lý vòng đời module, hash URL, tự cuộn tới sân chơi, HUD và kỷ lục localStorage.

import { CATALOG, resolveGameFromHash, isBetterMetric } from './catalog.js';

const STORAGE_PREFIX = 'pd_game_best_';

const MODULES = {
  '2048': () => import('./g2048.js'),
  flappy: () => import('./flappy.js'),
  snake: () => import('./snake.js'),
  dino: () => import('./dino.js'),
  blocks: () => import('./blocks.js'),
  bricks: () => import('./bricks.js'),
  miner: () => import('./miner.js'),
  pairs: () => import('./pairs.js'),
};

function readBest(id) {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + id);
    if (raw === null) return 0;
    const num = Number.parseInt(raw, 10);
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function writeBest(id, value) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + id, String(Math.round(value)));
  } catch {
    // Bỏ qua khi trình duyệt không cho phép ghi localStorage
  }
}

function getPalette() {
  const cs = getComputedStyle(document.documentElement);
  const pick = (k, fb) => cs.getPropertyValue(k).trim() || fb;
  return {
    bg: pick('--bg-color', '#000000'),
    ink: pick('--ink', '#ffffff'),
    ink2: pick('--ink-2', 'rgba(255, 255, 255, 0.66)'),
    ink3: pick('--ink-3', 'rgba(255, 255, 255, 0.5)'),
    stroke: pick('--stroke', 'rgba(255, 255, 255, 0.16)'),
    stroke2: pick('--stroke-2', 'rgba(255, 255, 255, 0.32)'),
  };
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

const tablistEl = document.getElementById('game-tablist');
const panelEl = document.getElementById('game-panel');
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

let activeMeta = null;
let activeHandle = null;
let mountToken = 0;

let savedBest = 0;
let roundStartBest = 0;
let metricValue = 0;
let hasNewRecord = false;
let stageContinueCb = null;
let hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };

function announce(text) {
  if (!liveEl) return;
  liveEl.textContent = '';
  requestAnimationFrame(() => {
    liveEl.textContent = text;
  });
}

function focusArena() {
  panelEl.focus({ preventScroll: true });
}

function scrollToArena() {
  requestAnimationFrame(() => {
    const header = document.querySelector('.app-header');
    const offset = (header ? header.getBoundingClientRect().height : 64) + 10;
    const top = Math.max(0, Math.round(panelEl.getBoundingClientRect().top + window.scrollY - offset));
    window.scrollTo({
      top,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  });
}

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
    val.textContent = item.of !== undefined && item.of !== null
      ? `${item.value}/${item.of}`
      : String(item.value);
    tile.append(lb, val);
    extrasEl.appendChild(tile);
  }
}

function commitRecord(value, { onlyOnWin = false, won = false } = {}) {
  if (!activeMeta) return;
  if (onlyOnWin && !won) return;
  if (isBetterMetric(value, savedBest, activeMeta.recordMode)) {
    savedBest = value;
    writeBest(activeMeta.id, savedBest);
  }
  if (isBetterMetric(value, roundStartBest, activeMeta.recordMode)) {
    hasNewRecord = true;
  }
}

function displayBest() {
  if (!activeMeta) return '—';
  const mode = activeMeta.recordMode;
  if (mode === 'lower-is-better') {
    return savedBest > 0 ? activeMeta.formatMetric(savedBest) : '—';
  }
  const liveBest = Math.max(savedBest, metricValue);
  return liveBest > 0 ? activeMeta.formatMetric(liveBest) : '0';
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

function showStageClearOverlay({ stage, nextStage, summary }) {
  if (!activeMeta) return;
  const fmt = activeMeta.formatMetric;
  overlayTitleEl.textContent = `Hoàn thành Màn ${stage}!`;
  overlayScoreEl.textContent = `${activeMeta.metricLabel}: ${fmt(metricValue)}`;
  overlayScoreEl.hidden = false;
  if (summary) {
    overlayRecordEl.textContent = summary;
    overlayRecordEl.className = 'game-overlay-record';
    overlayRecordEl.hidden = false;
  } else {
    overlayRecordEl.hidden = true;
  }
  overlayIconEl.className = 'ico mi mi-play';
  overlayActionLabelEl.textContent = `Sang Màn ${nextStage}`;
  overlayActionBtn.dataset.mode = 'next-stage';
  overlayEl.hidden = false;
  announce(`Hoàn thành Màn ${stage}. ${overlayScoreEl.textContent}.`);
  overlayActionBtn.focus({ preventScroll: true });
}

function showEndOverlay(won) {
  if (!activeMeta) return;
  const fmt = activeMeta.formatMetric;
  overlayTitleEl.textContent = won ? 'Chiến thắng!' : 'Kết thúc';
  overlayScoreEl.textContent = `${activeMeta.metricLabel}: ${fmt(metricValue)}`;
  overlayScoreEl.hidden = false;

  if (hasNewRecord) {
    overlayRecordEl.textContent = 'Kỷ lục mới!';
    overlayRecordEl.className = 'game-overlay-record is-new';
    announce(`${overlayTitleEl.textContent} ${overlayScoreEl.textContent}. Kỷ lục mới!`);
  } else if (savedBest > 0) {
    overlayRecordEl.textContent = `Kỷ lục: ${fmt(savedBest)}`;
    overlayRecordEl.className = 'game-overlay-record';
    announce(`${overlayTitleEl.textContent} ${overlayScoreEl.textContent}. Kỷ lục ${fmt(savedBest)}.`);
  } else {
    overlayRecordEl.textContent = 'Chưa có kỷ lục';
    overlayRecordEl.className = 'game-overlay-record';
    announce(`${overlayTitleEl.textContent} ${overlayScoreEl.textContent}.`);
  }
  overlayRecordEl.hidden = false;
  overlayIconEl.className = 'ico mi mi-refresh';
  overlayActionLabelEl.textContent = 'Chơi lại';
  overlayActionBtn.dataset.mode = 'restart';
  overlayEl.hidden = false;
  overlayActionBtn.focus({ preventScroll: true });
}

function syncHud(update = {}) {
  if (!activeMeta) return;
  let bumped = false;
  if (typeof update.score === 'number') {
    if (update.score > metricValue && update.score > 0) bumped = true;
    metricValue = update.score;
    if (activeMeta.recordMode === 'higher-is-better' && isBetterMetric(metricValue, roundStartBest, 'higher-is-better')) {
      hasNewRecord = true;
    }
  }
  if (typeof update.isPlaying === 'boolean') hudState.isPlaying = update.isPlaying;
  if (typeof update.isPaused === 'boolean') hudState.isPaused = update.isPaused;
  if (typeof update.isGameOver === 'boolean') hudState.isOver = update.isGameOver;
  if (typeof update.won === 'boolean') hudState.didWin = update.won;

  metricValEl.textContent = activeMeta.formatMetric(metricValue);
  if (bumped && !prefersReducedMotion()) {
    metricValEl.classList.remove('is-bumped');
    void metricValEl.offsetWidth;
    metricValEl.classList.add('is-bumped');
  }
  bestValEl.textContent = displayBest();
  bestTileEl.classList.toggle('is-record', hasNewRecord);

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

  if (hudState.stageClear) {
    return;
  }

  if (hudState.isOver) {
    showEndOverlay(hudState.didWin);
  } else if (hudState.isPaused) {
    showPauseOverlay();
  } else {
    overlayEl.hidden = true;
  }
}

function updateTabSelection(id) {
  for (const btn of tabButtons) {
    const selected = btn.dataset.gameId === id;
    btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    btn.tabIndex = selected ? 0 : -1;
    if (selected) {
      const targetLeft = btn.offsetLeft - (tablistEl.clientWidth - btn.offsetWidth) / 2;
      tablistEl.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
  }
  panelEl.setAttribute('aria-labelledby', `tab-${id}`);
  panelEl.dataset.game = id;
  stageFrameEl.dataset.game = id;
}

function unmountActive() {
  if (activeMeta && activeMeta.recordMode === 'higher-is-better') {
    commitRecord(metricValue);
  }
  if (activeHandle && typeof activeHandle.destroy === 'function') {
    activeHandle.destroy();
  }
  activeHandle = null;
  stageContinueCb = null;
  stageEl.textContent = '';
  overlayEl.hidden = true;
}

async function openGame(meta, { pushHash = true, scrollToStage = false } = {}) {
  if (!meta) return;
  if (activeMeta && activeMeta.id === meta.id && activeHandle) {
    focusArena();
    if (scrollToStage) scrollToArena();
    return;
  }

  const token = ++mountToken;
  unmountActive();

  activeMeta = meta;
  savedBest = readBest(meta.id);
  roundStartBest = savedBest;
  metricValue = 0;
  hasNewRecord = false;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };

  updateTabSelection(meta.id);
  titleEl.textContent = meta.title;
  subtitleEl.textContent = meta.subtitle;
  metricLabelEl.textContent = meta.metricLabel;
  controlsHintEl.textContent = meta.controlsHint;
  document.title = `${meta.title} | Trò chơi | Phan Đức`;

  if (pushHash && window.location.hash.toLowerCase() !== meta.hash) {
    try {
      window.history.replaceState(null, '', meta.hash);
    } catch {
      window.location.hash = meta.hash;
    }
  }

  renderExtras([]);
  syncHud({ score: 0, stats: [], isPlaying: false, isPaused: false, isGameOver: false, won: false });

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
        if (activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
        hudState.stageClear = true;
        hudState.isPlaying = false;
        stageContinueCb = onContinue;
        syncHud({ score: metricValue, isPlaying: false, isPaused: false, isGameOver: false });
        showStageClearOverlay({ stage, nextStage, summary });
      },
      onGameOver(finalValue, opts = {}) {
        if (token !== mountToken) return;
        const won = Boolean(opts && opts.won);
        hudState.stageClear = false;
        stageContinueCb = null;
        if (typeof finalValue === 'number') metricValue = finalValue;
        const isLower = activeMeta.recordMode === 'lower-is-better';
        commitRecord(metricValue, { onlyOnWin: isLower, won });
        syncHud({ isGameOver: true, isPlaying: false, isPaused: false, won });
      },
      getPalette,
    });

    if (!prefersReducedMotion()) {
      stageEl.classList.remove('is-entering');
      void stageEl.offsetWidth;
      stageEl.classList.add('is-entering');
    }

    focusArena();
    if (scrollToStage) scrollToArena();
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

function pauseActive() {
  if (!activeMeta || !activeMeta.realTime || !activeHandle) return;
  if (activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
  if (hudState.isPlaying && typeof activeHandle.pause === 'function') {
    activeHandle.pause();
  }
}

function resumeActive() {
  if (!activeHandle || typeof activeHandle.resume !== 'function') return;
  if (hudState.isPaused) {
    activeHandle.resume();
    focusArena();
  }
}

function restartActive() {
  if (!activeMeta || !activeHandle) return;
  if (activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
  roundStartBest = savedBest;
  metricValue = 0;
  hasNewRecord = false;
  stageContinueCb = null;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };
  overlayEl.hidden = true;
  syncHud({ score: 0, isPlaying: false, isPaused: false, isGameOver: false, won: false });
  activeHandle.restart();
  focusArena();
}

tablistEl.addEventListener('click', (e) => {
  const tab = e.target.closest('[role="tab"]');
  if (!tab) return;
  const meta = CATALOG.find((item) => item.id === tab.dataset.gameId);
  if (meta) openGame(meta, { pushHash: true, scrollToStage: true });
});

tablistEl.addEventListener('keydown', (e) => {
  const idx = tabButtons.indexOf(document.activeElement);
  if (idx === -1) return;
  let target = -1;
  if (e.key === 'ArrowRight') target = (idx + 1) % tabButtons.length;
  else if (e.key === 'ArrowLeft') target = (idx - 1 + tabButtons.length) % tabButtons.length;
  else if (e.key === 'Home') target = 0;
  else if (e.key === 'End') target = tabButtons.length - 1;
  if (target !== -1) {
    e.preventDefault();
    tabButtons[target].focus();
  }
});

btnPause.addEventListener('click', pauseActive);
btnRestart.addEventListener('click', restartActive);

overlayActionBtn.addEventListener('click', () => {
  const mode = overlayActionBtn.dataset.mode;
  if (mode === 'resume') {
    resumeActive();
  } else if (mode === 'next-stage' && typeof stageContinueCb === 'function') {
    const fn = stageContinueCb;
    stageContinueCb = null;
    hudState.stageClear = false;
    overlayEl.hidden = true;
    fn();
    focusArena();
  } else {
    restartActive();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    if (!activeMeta || !activeMeta.realTime) return;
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
  openGame(resolveGameFromHash(window.location.hash), { pushHash: false, scrollToStage: true });
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseActive();
    if (activeMeta && activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
  }
});

window.addEventListener('pagehide', () => {
  if (activeMeta && activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
});

const hasInitialHash = Boolean(window.location.hash);
openGame(resolveGameFromHash(window.location.hash), { pushHash: hasInitialHash, scrollToStage: hasInitialHash });
