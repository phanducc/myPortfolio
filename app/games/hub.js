// Bộ điều phối trang /games/: hiển thị bảng chọn 8 trò chơi, bật cửa sổ popup khi chọn game, quản lý vòng đời module, HUD và kỷ lục localStorage.

import { CATALOG, findGameByHash, isBetterMetric } from './catalog.js';
import {
  isSoundEnabled,
  toggleSound,
  isHapticEnabled,
  toggleHaptic,
  unlockAudio,
  playScore,
  playRecord,
  playStage,
  playOver,
  playClick,
  playPause,
} from './sound.js';

const STORAGE_PREFIX = 'pd_game_best_';
const DEFAULT_TITLE = 'Trò chơi | Phan Đức';
const GLOBAL_SHORTCUTS = Object.freeze([
  { keys: 'M', desc: 'Bật / tắt âm thanh' },
  { keys: 'F', desc: 'Toàn màn hình' },
  { keys: '?', desc: 'Hiện / ẩn bảng phím tắt' },
  { keys: 'Esc', desc: 'Tạm dừng / Đóng cửa sổ' },
]);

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
    bg: pick('--bg-color', '#050507'),
    ink: pick('--ink', '#f7f4f9'),
    ink2: pick('--ink-2', 'rgba(247, 244, 249, 0.72)'),
    ink3: pick('--ink-3', 'rgba(247, 244, 249, 0.56)'),
    stroke: pick('--stroke', 'rgba(255, 255, 255, 0.16)'),
    stroke2: pick('--stroke-2', 'rgba(255, 255, 255, 0.32)'),
  };
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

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
const btnPause = document.getElementById('btn-pause');
const btnRestart = document.getElementById('btn-restart');
const btnClose = document.getElementById('btn-close-game');
const overlayEl = document.getElementById('game-overlay');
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
let cssFullscreen = false;
let pausedByShortcuts = false;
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

function focusArena() {
  panelEl.focus({ preventScroll: true });
}

function getFocusableInModal() {
  const scope = isShortcutsOpen()
    ? shortcutsOverlayEl
    : (overlayEl && !overlayEl.hidden ? overlayEl : panelEl);
  if (!scope) return [];
  const nodes = scope.querySelectorAll(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  return Array.from(nodes).filter((el) => el.offsetParent !== null && !el.closest('[hidden]'));
}

function refreshLauncherRecords() {
  if (!gridEl) return;
  for (const meta of CATALOG) {
    const slot = gridEl.querySelector(`[data-best-for="${meta.id}"]`);
    if (!slot) continue;
    const valEl = slot.querySelector('.game-card-best-val');
    const best = readBest(meta.id);
    if (best > 0) {
      if (valEl) valEl.textContent = meta.formatMetric(best);
      slot.classList.add('has-record');
    } else {
      if (valEl) valEl.textContent = 'Chưa chơi';
      slot.classList.remove('has-record');
    }
  }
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
  panelEl.scrollTop = 0;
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
  panelEl.scrollTop = 0;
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
  panelEl.scrollTop = 0;
  overlayEl.hidden = false;
  overlayActionBtn.focus({ preventScroll: true });
}

function isShortcutsOpen() {
  return Boolean(shortcutsOverlayEl && !shortcutsOverlayEl.hidden);
}

function syncUtilButtons() {
  if (btnSound) {
    const soundOn = isSoundEnabled();
    btnSound.setAttribute('aria-pressed', String(soundOn));
    btnSound.setAttribute('aria-label', soundOn ? 'Tắt âm thanh' : 'Bật âm thanh');
    const ico = btnSound.querySelector('.ico');
    if (ico) ico.className = `ico mi ${soundOn ? 'mi-volume-up' : 'mi-volume-off'}`;
  }
  if (btnHaptic) {
    const hapticOn = isHapticEnabled();
    btnHaptic.setAttribute('aria-pressed', String(hapticOn));
    btnHaptic.setAttribute('aria-label', hapticOn ? 'Tắt phản hồi rung' : 'Bật phản hồi rung');
  }
  if (btnFullscreen) {
    const fsOn = document.fullscreenElement === panelEl || cssFullscreen;
    backdropEl.classList.toggle('is-fullscreen', fsOn);
    panelEl.classList.toggle('is-fullscreen', fsOn);
    btnFullscreen.setAttribute('aria-pressed', String(fsOn));
    btnFullscreen.setAttribute('aria-label', fsOn ? 'Thoát toàn màn hình' : 'Toàn màn hình');
    const ico = btnFullscreen.querySelector('.ico');
    if (ico) ico.className = `ico mi ${fsOn ? 'mi-fullscreen-exit' : 'mi-fullscreen'}`;
  }
  if (btnShortcuts) {
    const open = isShortcutsOpen();
    btnShortcuts.setAttribute('aria-expanded', String(open));
    btnShortcuts.setAttribute('aria-pressed', String(open));
  }
}

function renderShortcuts(meta) {
  if (!shortcutsListEl) return;
  shortcutsListEl.textContent = '';
  const items = [...(meta && Array.isArray(meta.shortcuts) ? meta.shortcuts : []), ...GLOBAL_SHORTCUTS];
  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'game-shortcut-row';
    const desc = document.createElement('span');
    desc.textContent = item.desc;
    const key = document.createElement('kbd');
    key.className = 'game-shortcut-key';
    key.textContent = item.keys;
    li.append(desc, key);
    shortcutsListEl.appendChild(li);
  }
}

async function exitFullscreen() {
  cssFullscreen = false;
  if (document.fullscreenElement === panelEl && typeof document.exitFullscreen === 'function') {
    try {
      await document.exitFullscreen();
    } catch { /* bỏ qua */ }
  }
  syncUtilButtons();
}

async function toggleFullscreen() {
  const isFs = document.fullscreenElement === panelEl || cssFullscreen;
  if (isFs) {
    await exitFullscreen();
    playClick();
    return;
  }
  if (typeof panelEl.requestFullscreen === 'function') {
    try {
      await panelEl.requestFullscreen();
      syncUtilButtons();
      playClick();
      return;
    } catch { /* fallback sang chế độ CSS toàn màn hình */ }
  }
  cssFullscreen = true;
  syncUtilButtons();
  playClick();
}

function openShortcutsOverlay() {
  if (!shortcutsOverlayEl || isShortcutsOpen()) return;
  if (activeMeta && activeMeta.realTime && hudState.isPlaying && !hudState.isPaused) {
    pausedByShortcuts = true;
    pauseActive({ silent: true });
  } else {
    pausedByShortcuts = false;
  }
  panelEl.scrollTop = 0;
  shortcutsOverlayEl.hidden = false;
  syncUtilButtons();
  playClick();
  if (btnShortcutsClose) btnShortcutsClose.focus({ preventScroll: true });
}

function closeShortcutsOverlay({ restoreFocus = true, resumeIfAutoPaused = true } = {}) {
  if (!shortcutsOverlayEl || shortcutsOverlayEl.hidden) return;
  shortcutsOverlayEl.hidden = true;
  syncUtilButtons();
  playClick();
  const shouldResume = resumeIfAutoPaused && pausedByShortcuts;
  pausedByShortcuts = false;
  if (shouldResume && hudState.isPaused) {
    resumeActive({ silent: true });
    return;
  }
  if (restoreFocus && btnShortcuts && btnShortcuts.offsetParent !== null) {
    btnShortcuts.focus({ preventScroll: true });
  } else if (restoreFocus) {
    focusArena();
  }
}

function syncHud(update = {}) {
  if (!activeMeta) return;
  const wasNewRecord = hasNewRecord;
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

  if (bumped && !hudState.isOver && !hudState.stageClear) {
    if (!wasNewRecord && hasNewRecord && roundStartBest > 0 && !playedRecordSfxThisRound) {
      playedRecordSfxThisRound = true;
      playRecord();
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

function unmountActive() {
  if (activeMeta && activeMeta.recordMode === 'higher-is-better') {
    commitRecord(metricValue);
  }
  if (activeHandle && typeof activeHandle.destroy === 'function') {
    activeHandle.destroy();
  }
  activeHandle = null;
  stageContinueCb = null;
  pausedByShortcuts = false;
  stageEl.textContent = '';
  overlayEl.hidden = true;
  if (shortcutsOverlayEl) shortcutsOverlayEl.hidden = true;
}

function closeGame({ clearHash = true, restoreFocus = true } = {}) {
  if (!isModalOpen() && !activeMeta) return;

  ++mountToken;
  unmountActive();
  activeMeta = null;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };

  exitFullscreen();
  backdropEl.hidden = true;
  document.body.classList.remove('no-scroll');
  document.title = DEFAULT_TITLE;
  syncUtilButtons();

  if (clearHash && window.location.hash) {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      window.location.hash = '';
    }
  }

  refreshLauncherRecords();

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
    focusArena();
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
  renderShortcuts(meta);
  document.title = `${meta.title} | ${DEFAULT_TITLE}`;

  backdropEl.hidden = false;
  document.body.classList.add('no-scroll');
  panelEl.scrollTop = 0;
  syncUtilButtons();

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
  focusArena();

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
        playStage();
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
        if (won || (activeMeta.recordMode === 'higher-is-better' && hasNewRecord && roundStartBest > 0)) {
          playRecord();
        } else {
          playOver();
        }
      },
      getPalette,
    });

    if (!prefersReducedMotion()) {
      stageEl.classList.remove('is-entering');
      void stageEl.offsetWidth;
      stageEl.classList.add('is-entering');
    }

    announce(`Đã mở trò chơi ${meta.title}.`);
    focusArena();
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

function pauseActive({ silent = false } = {}) {
  if (!activeMeta || !activeMeta.realTime || !activeHandle) return;
  if (activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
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
    focusArena();
  }
}

function restartActive() {
  if (!activeMeta || !activeHandle) return;
  unlockAudio();
  if (activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
  roundStartBest = savedBest;
  metricValue = 0;
  hasNewRecord = false;
  playedRecordSfxThisRound = false;
  pausedByShortcuts = false;
  stageContinueCb = null;
  hudState = { isPlaying: false, isPaused: false, isOver: false, didWin: false, stageClear: false };
  overlayEl.hidden = true;
  if (shortcutsOverlayEl) shortcutsOverlayEl.hidden = true;
  syncUtilButtons();
  syncHud({ score: 0, isPlaying: false, isPaused: false, isGameOver: false, won: false });
  activeHandle.restart();
  playClick();
  focusArena();
}

gridEl.addEventListener('click', (e) => {
  const card = e.target.closest('.game-card');
  if (!card) return;
  const meta = CATALOG.find((item) => item.id === card.dataset.gameId);
  if (meta) openGame(meta, { pushHash: true, triggerEl: card });
});

panelEl.addEventListener('pointerdown', () => { unlockAudio(); });
panelEl.addEventListener('keydown', () => { unlockAudio(); });

btnPause.addEventListener('click', () => pauseActive());
btnRestart.addEventListener('click', restartActive);
btnClose.addEventListener('click', () => closeGame());
overlayCloseBtn.addEventListener('click', () => closeGame());

if (btnSound) {
  btnSound.addEventListener('click', () => {
    const on = toggleSound();
    syncUtilButtons();
    if (on) playClick();
    announce(on ? 'Đã bật âm thanh.' : 'Đã tắt âm thanh.');
  });
}
if (btnHaptic) {
  btnHaptic.addEventListener('click', () => {
    const on = toggleHaptic();
    syncUtilButtons();
    playClick();
    announce(on ? 'Đã bật phản hồi rung.' : 'Đã tắt phản hồi rung.');
  });
}
if (btnFullscreen) {
  btnFullscreen.addEventListener('click', () => { toggleFullscreen(); });
}
if (btnShortcuts) {
  btnShortcuts.addEventListener('click', () => {
    if (isShortcutsOpen()) closeShortcutsOverlay();
    else openShortcutsOverlay();
  });
}
if (btnShortcutsClose) {
  btnShortcutsClose.addEventListener('click', () => closeShortcutsOverlay());
}
document.addEventListener('fullscreenchange', syncUtilButtons);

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
    focusArena();
  } else {
    restartActive();
  }
});

window.addEventListener('keydown', (e) => {
  if (!isModalOpen()) return;

  if (e.key === 'Tab') {
    const list = getFocusableInModal();
    if (!list.length) {
      e.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || document.activeElement === panelEl || !panelEl.contains(document.activeElement)) {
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
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'Escape') {
    e.preventDefault();
    if (isShortcutsOpen()) {
      closeShortcutsOverlay();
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
    if (isShortcutsOpen()) closeShortcutsOverlay();
    else openShortcutsOverlay();
    return;
  }

  if (isShortcutsOpen()) {
    if (!['Shift', 'Alt', 'Control', 'Meta'].includes(e.key)) {
      e.preventDefault();
    }
    e.stopImmediatePropagation();
    return;
  }

  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    const on = toggleSound();
    syncUtilButtons();
    if (on) playClick();
    announce(on ? 'Đã bật âm thanh.' : 'Đã tắt âm thanh.');
    return;
  }

  if (e.key === 'f' || e.key === 'F') {
    e.preventDefault();
    toggleFullscreen();
    return;
  }

  if (e.key === 'r' || e.key === 'R') {
    e.preventDefault();
    restartActive();
    return;
  }

  if (e.key === 'p' || e.key === 'P') {
    if (!activeMeta || !activeMeta.realTime) return;
    if (isShortcutsOpen()) closeShortcutsOverlay({ restoreFocus: false, resumeIfAutoPaused: false });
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
    if (activeMeta && activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
  }
});

window.addEventListener('pagehide', () => {
  if (activeMeta && activeMeta.recordMode === 'higher-is-better') commitRecord(metricValue);
});

syncUtilButtons();
refreshLauncherRecords();

const initialMeta = findGameByHash(window.location.hash);
if (initialMeta) {
  openGame(initialMeta, { pushHash: false });
}
