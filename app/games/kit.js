// Tiện ích dùng chung cho các trò chơi trong /games/ (Canvas DPR, vòng lặp rAF, cử chỉ vuốt, hạt hiệu ứng).

export function isControlBlocked(target) {
  if (!target || !target.closest) return false;
  if (
    target.closest(
      '.game-actions, .game-overlay, .blocks-touch-pad, .game-subbar, .game-util-bar, .game-shortcuts-overlay',
    )
  ) {
    return true;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A';
}

export function blurActiveControl() {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) {
    active.blur();
  }
}

export function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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
 * Hệ thống hạt + chữ nổi + rung nhẹ đơn sắc dùng chung cho các trò chơi Canvas.
 * Tự giảm hiệu ứng khi người dùng bật prefers-reduced-motion.
 */
export function createFx() {
  const particles = [];
  const popups = [];
  let shakeTime = 0;
  let shakeAmp = 0;
  let flashAlpha = 0;

  return {
    burst(
      x,
      y,
      { count = 10, speed = 130, life = 0.42, size = 3.5, gravity = 0, square = true, alpha = 0.9 } = {},
    ) {
      if (prefersReducedMotion()) return;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
        const spd = speed * (0.45 + Math.random() * 0.75);
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life,
          maxLife: life,
          size: size * (0.7 + Math.random() * 0.6),
          gravity,
          square,
          alpha,
        });
      }
    },
    puff(x, y, { vx = 0, vy = 0, life = 0.3, size = 4, alpha = 0.55 } = {}) {
      if (prefersReducedMotion()) return;
      particles.push({
        x,
        y,
        vx: vx + (Math.random() - 0.5) * 28,
        vy: vy + (Math.random() - 0.5) * 24,
        life,
        maxLife: life,
        size,
        gravity: 0,
        square: false,
        alpha,
      });
    },
    popup(x, y, text, { size = 16, life = 0.75, dy = -34 } = {}) {
      if (prefersReducedMotion()) return;
      popups.push({ x, y, text, size, life, maxLife: life, dy });
    },
    shake(amp = 4, duration = 0.16) {
      if (prefersReducedMotion()) return;
      shakeAmp = Math.max(shakeAmp, amp);
      shakeTime = Math.max(shakeTime, duration);
    },
    flash(alpha = 0.28) {
      if (prefersReducedMotion()) return;
      flashAlpha = Math.max(flashAlpha, alpha);
    },
    clear() {
      particles.length = 0;
      popups.length = 0;
      shakeTime = 0;
      shakeAmp = 0;
      flashAlpha = 0;
    },
    update(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const t = popups[i];
        t.life -= dt;
        if (t.life <= 0) {
          popups.splice(i, 1);
          continue;
        }
        t.y += t.dy * dt;
      }
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime === 0) shakeAmp = 0;
      }
      if (flashAlpha > 0) {
        flashAlpha = Math.max(0, flashAlpha - dt * 1.4);
      }
    },
    applyShake(ctx) {
      if (shakeTime <= 0 || shakeAmp <= 0) return false;
      const sx = (Math.random() - 0.5) * 2 * shakeAmp;
      const sy = (Math.random() - 0.5) * 2 * shakeAmp;
      ctx.save();
      ctx.translate(sx, sy);
      return true;
    },
    draw(ctx, width, height) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const ratio = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = `rgba(255, 255, 255, ${(ratio * p.alpha).toFixed(3)})`;
        if (p.square) {
          const s = p.size * (0.45 + 0.55 * ratio);
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, p.size * ratio), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (popups.length > 0) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < popups.length; i++) {
          const t = popups[i];
          const ratio = Math.max(0, t.life / t.maxLife);
          ctx.font = `800 ${t.size}px Nunito, sans-serif`;
          ctx.fillStyle = `rgba(255, 255, 255, ${ratio.toFixed(3)})`;
          ctx.fillText(t.text, t.x, t.y);
        }
      }

      if (flashAlpha > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
    },
  };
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
      try {
        el.setPointerCapture(activeId);
      } catch {
        /* bỏ qua */
      }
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
