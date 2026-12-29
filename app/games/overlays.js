// Quản lý các lớp phủ (Tạm dừng, Qua màn, Kết thúc, Phím tắt) và trạng thái nút tiện ích của /games/.

import { MEMES } from '../lib/memes.js';
import { isHapticEnabled, isSoundEnabled, playClick } from './sound.js';

export const GLOBAL_SHORTCUTS = Object.freeze([
  { keys: 'M', desc: 'Bật / tắt âm thanh' },
  { keys: 'F', desc: 'Toàn màn hình' },
  { keys: '?', desc: 'Hiện / ẩn bảng phím tắt' },
  { keys: 'Esc', desc: 'Tạm dừng / Đóng cửa sổ' },
]);

export function createOverlayController({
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
  getContext,
  pauseActive,
  resumeActive,
}) {
  let cssFullscreen = false;
  let pausedByShortcuts = false;

  function setOverlayMeme(key) {
    if (!(overlayMemeEl instanceof HTMLImageElement)) return;
    const src = Object.hasOwn(MEMES, key) ? MEMES[key] : MEMES.slay;
    if (overlayMemeEl.getAttribute('src') !== src) overlayMemeEl.src = src;
    overlayMemeEl.hidden = false;
  }

  function isShortcutsOpen() {
    return Boolean(shortcutsOverlayEl && !shortcutsOverlayEl.hidden);
  }

  function focusArena() {
    panelEl.focus({ preventScroll: true });
  }

  function getFocusableInModal() {
    const scope = isShortcutsOpen()
      ? shortcutsOverlayEl
      : overlayEl && !overlayEl.hidden
        ? overlayEl
        : panelEl;
    if (!scope) return [];
    const nodes = scope.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    return Array.from(nodes).filter((el) => el.offsetParent !== null && !el.closest('[hidden]'));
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

  function setOverlayRecordGlow(on) {
    const card = overlayEl ? overlayEl.querySelector('.game-overlay-card') : null;
    if (!card) return;
    card.classList.toggle('is-record', Boolean(on));
    card.classList.toggle('glow-border', Boolean(on));
  }

  function showPauseOverlay() {
    setOverlayRecordGlow(false);
    setOverlayMeme('slay');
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
    const { activeMeta, metricValue } = getContext();
    if (!activeMeta) return;
    setOverlayRecordGlow(false);
    const fmt = activeMeta.formatMetric;
    setOverlayMeme('thumbUp');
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
    const { activeMeta, metricValue, savedBest, hasNewRecord } = getContext();
    if (!activeMeta) return;
    setOverlayRecordGlow(hasNewRecord);
    const fmt = activeMeta.formatMetric;
    setOverlayMeme(hasNewRecord ? 'metal' : won ? 'thumbUp' : 'judging');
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

  async function exitFullscreen() {
    cssFullscreen = false;
    if (document.fullscreenElement === panelEl && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
      } catch {
        /* bỏ qua */
      }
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
      } catch {
        /* fallback sang chế độ CSS toàn màn hình */
      }
    }
    cssFullscreen = true;
    syncUtilButtons();
    playClick();
  }

  function openShortcutsOverlay() {
    const { activeMeta, hudState } = getContext();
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
    const { hudState } = getContext();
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

  function resetOverlays() {
    pausedByShortcuts = false;
    overlayEl.hidden = true;
    if (overlayMemeEl instanceof HTMLImageElement) overlayMemeEl.hidden = true;
    if (shortcutsOverlayEl) shortcutsOverlayEl.hidden = true;
  }

  return {
    isShortcutsOpen,
    focusArena,
    getFocusableInModal,
    syncUtilButtons,
    renderShortcuts,
    showPauseOverlay,
    showStageClearOverlay,
    showEndOverlay,
    exitFullscreen,
    toggleFullscreen,
    openShortcutsOverlay,
    closeShortcutsOverlay,
    resetOverlays,
  };
}
