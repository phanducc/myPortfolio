// Tiện ích dùng chung cho các trò chơi trong /games/ (Canvas DPR, vòng lặp rAF, cử chỉ vuốt).

export function isControlBlocked(target) {
  if (!target || !target.closest) return false;
  if (target.closest('[role="tablist"], .game-actions, .game-overlay, .blocks-touch-pad, .game-subbar, .stage-pills')) {
    return true;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

export function blurActiveControl() {
  const active = document.activeElement;
  if (active && active !== document.body && typeof active.blur === 'function') {
    active.blur();
  }
}

export function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

export function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}

/**
 * Tạo khung Canvas tự scale theo DPR và ánh xạ về hệ toạ độ logic (logicalW × logicalH).
 */
export function createCanvasStage(stageEl, { logicalW, logicalH, boxClass = '', ariaLabel, promptText }) {
  const boardBox = document.createElement('div');
  boardBox.className = boxClass ? `game-board-box ${boxClass}` : 'game-board-box';

  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', ariaLabel);
  boardBox.appendChild(canvas);

  let promptEl = null;
  let promptSpan = null;
  if (promptText) {
    promptEl = document.createElement('div');
    promptEl.className = 'game-start-prompt';
    promptSpan = document.createElement('span');
    promptSpan.textContent = promptText;
    promptEl.appendChild(promptSpan);
    boardBox.appendChild(promptEl);
  }

  const ctx = canvas.getContext('2d');
  let onResizeDraw = null;

  function syncSize() {
    const rect = boardBox.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    ctx.setTransform(canvas.width / logicalW, 0, 0, canvas.height / logicalH, 0, 0);
    if (onResizeDraw) onResizeDraw();
  }

  const ro = new ResizeObserver(syncSize);
  ro.observe(boardBox);
  stageEl.appendChild(boardBox);
  syncSize();

  return {
    boardBox,
    canvas,
    ctx,
    syncSize,
    setOnResize(fn) {
      onResizeDraw = fn;
    },
    setPromptVisible(visible) {
      if (promptEl) promptEl.hidden = !visible;
    },
    setPromptText(text) {
      if (promptSpan) promptSpan.textContent = text;
    },
    cleanup() {
      ro.disconnect();
    },
  };
}

/**
 * Vòng lặp requestAnimationFrame giới hạn dt <= 0.05s cho tốc độ đồng nhất trên 60Hz/120Hz/144Hz.
 */
export function createLoop(onTick) {
  let rafId = 0;
  let lastMs = 0;
  let active = false;

  function frame(nowMs) {
    if (!active) return;
    const dt = lastMs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    onTick(dt);
    if (active) rafId = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (active) return;
      active = true;
      lastMs = 0;
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      active = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastMs = 0;
    },
    resetClock() {
      lastMs = 0;
    },
  };
}

/**
 * Nhận diện cử chỉ vuốt 4 hướng trên màn hình cảm ứng và chuột.
 */
export function bindSwipe(el, { threshold = 24, onSwipe }) {
  let activeId = null;
  let startX = 0;
  let startY = 0;

  function onDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    blurActiveControl();
    activeId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    if (el.setPointerCapture) {
      try { el.setPointerCapture(activeId); } catch { /* bỏ qua */ }
    }
  }

  function onUp(e) {
    if (activeId === null || e.pointerId !== activeId) return;
    activeId = null;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    if (Math.abs(dx) >= Math.abs(dy)) {
      onSwipe(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      onSwipe(dy > 0 ? 'DOWN' : 'UP');
    }
  }

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);

  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onUp);
  };
}
