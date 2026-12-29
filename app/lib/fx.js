// Hiệu ứng thuần 2D dùng chung toàn site: sao băng, viên thuốc trượt, số lăn Odometer 2D và bắn hạt sao Canvas 2D.
// Không truy cập window/document ở top-level để Node test có thể import trực tiếp.

const STAR_COLORS = ['#fccbe0', '#c4d7ff', '#fde0a6', '#b9f2da'];
const SHOOTING_COLORS = ['#fccbe0', '#c4d7ff', '#fde0a6'];

/** @type {WeakMap<Element, number>} */
const odoTimers = new WeakMap();

/** @type {number | null} */
let activeBurstRaf = null;
/** @type {HTMLCanvasElement | null} */
let activeBurstCanvas = null;

function isReducedMotion() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
}

/**
 * Tách phần số đầu tiên để quyết định chiều lăn của hiệu ứng Odometer 2D.
 * @param {string} text
 * @returns {number | null}
 */
function parseNumericHint(text) {
  const cleaned = String(text || '')
    .replace(/[^\d.,-]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  const val = Number.parseFloat(cleaned);
  return Number.isFinite(val) ? val : null;
}

/**
 * Khởi tạo sao băng 2D thưa thớt trên nền trời đêm (chỉ chạy 1 lần, tự tạm dừng khi ẩn tab).
 */
export function initShootingStars() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (isReducedMotion()) return;
  if (document.querySelector('.shooting-sky')) return;

  const sky = document.createElement('div');
  sky.className = 'shooting-sky';
  sky.setAttribute('aria-hidden', 'true');
  document.body.appendChild(sky);

  /** @type {number | null} */
  let timer = null;
  let colorIdx = 0;

  function clearTimer() {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  }

  function scheduleNext(minMs = 9500, maxMs = 15500) {
    clearTimer();
    if (document.hidden || isReducedMotion()) return;
    const delay = minMs + Math.random() * (maxMs - minMs);
    timer = window.setTimeout(spawnStar, delay);
  }

  function spawnStar() {
    timer = null;
    if (document.hidden || isReducedMotion()) return;

    const star = document.createElement('span');
    star.className = 'shooting-star';
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const startX = Math.round((0.12 + Math.random() * 0.72) * vw);
    const startY = Math.round((0.04 + Math.random() * 0.34) * vh);
    const travelX = Math.round(160 + Math.random() * 140);
    const travelY = Math.round(travelX * 0.56);
    const angle = Math.round((Math.atan2(travelY, travelX) * 180) / Math.PI);
    const color = SHOOTING_COLORS[colorIdx % SHOOTING_COLORS.length];
    colorIdx += 1;

    star.style.left = `${startX}px`;
    star.style.top = `${startY}px`;
    star.style.setProperty('--star-color', color);
    sky.appendChild(star);

    if (typeof star.animate === 'function') {
      const anim = star.animate(
        [
          { opacity: 0, transform: `rotate(${angle}deg) translateX(0px) scaleX(0.35)` },
          {
            opacity: 0.92,
            offset: 0.18,
            transform: `rotate(${angle}deg) translateX(${Math.round(travelX * 0.22)}px) scaleX(1)`,
          },
          { opacity: 0, transform: `rotate(${angle}deg) translateX(${travelX}px) scaleX(0.65)` },
        ],
        {
          duration: 860,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      );
      anim.onfinish = () => star.remove();
      anim.oncancel = () => star.remove();
    } else {
      window.setTimeout(() => star.remove(), 900);
    }

    scheduleNext();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimer();
    else scheduleNext(4500, 9000);
  });

  scheduleNext(3500, 6500);
}

/**
 * Tạo viên thuốc nền trượt mượt 2D (transform + width/height) cho thanh điều hướng/bộ lọc/tab.
 * @param {HTMLElement | null} container
 * @param {string} activeSelector
 * @returns {{ update: (immediate?: boolean) => void, destroy: () => void }}
 */
export function initSlidingPill(container, activeSelector) {
  const noop = { update: () => {}, destroy: () => {} };
  if (!container || typeof document === 'undefined') return noop;

  let indicator = /** @type {HTMLElement | null} */ (container.querySelector(':scope > .pill-indicator'));
  if (!indicator) {
    indicator = document.createElement('span');
    indicator.className = 'pill-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    container.insertBefore(indicator, container.firstChild);
  }
  container.classList.add('has-pill-indicator');

  let hasPlaced = false;

  /** @param {boolean} [immediate] */
  function update(immediate = false) {
    if (!container || !indicator) return;
    const active = /** @type {HTMLElement | null} */ (container.querySelector(activeSelector));
    if (!active || active.offsetWidth === 0 || active.offsetHeight === 0) {
      indicator.style.opacity = '0';
      return;
    }

    const x = active.offsetLeft;
    const y = active.offsetTop;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    const skipAnim = immediate || !hasPlaced || isReducedMotion();

    if (skipAnim) {
      indicator.style.transition = 'none';
    } else {
      indicator.style.transition = '';
    }

    indicator.style.opacity = '1';
    indicator.style.width = `${w}px`;
    indicator.style.height = `${h}px`;
    indicator.style.transform = `translate(${x}px, ${y}px)`;

    if (skipAnim) {
      void indicator.offsetWidth;
      indicator.style.transition = '';
    }
    hasPlaced = true;
  }

  /** @type {ResizeObserver | null} */
  let ro = null;
  if (typeof window !== 'undefined' && 'ResizeObserver' in window) {
    ro = new window.ResizeObserver(() => update(true));
    ro.observe(container);
    for (const child of container.children) {
      if (child !== indicator) ro.observe(child);
    }
  }
  const onResize = () => update(true);
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', onResize, { passive: true });
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => update(true));
    }
  }

  update(true);

  return {
    update,
    destroy() {
      if (ro) ro.disconnect();
      if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
    },
  };
}

/**
 * Hiệu ứng số lăn Odometer 2D khi chuỗi số thay đổi.
 * Giữ nguyên nội dung text sạch sau khi animation kết thúc để screen reader và test đọc chính xác.
 * @param {HTMLElement | null} el
 * @param {string} nextText
 * @param {string} [prevText]
 * @param {{ duration?: number }} [opts]
 */
export function rollNumberText(el, nextText, prevText = '', opts = {}) {
  if (!el) return;
  const oldTimer = odoTimers.get(el);
  if (oldTimer !== undefined) {
    window.clearTimeout(oldTimer);
    odoTimers.delete(el);
  }

  const next = String(nextText ?? '');
  const prev = String(prevText ?? '');
  const privacyOn = typeof document !== 'undefined' && document.body.classList.contains('privacy-on');

  if (!prev || prev === next || isReducedMotion() || privacyOn || !/\d/.test(next)) {
    el.removeAttribute('aria-label');
    el.textContent = next;
    return;
  }

  const prevNum = parseNumericHint(prev);
  const nextNum = parseNumericHint(next);
  const dirClass = prevNum !== null && nextNum !== null && nextNum < prevNum ? 'odo-down' : 'odo-up';

  const padLen = Math.max(prev.length, next.length);
  const prevPadded = prev.padStart(padLen, ' ');
  const nextPadded = next.padStart(padLen, ' ');

  el.setAttribute('aria-label', next);
  el.textContent = '';

  const frag = document.createDocumentFragment();
  let changedIdx = 0;

  for (let i = 0; i < padLen; i++) {
    const chNext = nextPadded[i];
    const chPrev = prevPadded[i];
    if (chNext === ' ') continue;

    if (/\d/.test(chNext) && chNext !== chPrev) {
      const slot = document.createElement('span');
      slot.className = `odo-slot ${dirClass}`;
      slot.setAttribute('aria-hidden', 'true');
      const delayMs = Math.min(changedIdx * 18, 90);
      slot.style.setProperty('--odo-delay', `${delayMs}ms`);
      changedIdx += 1;

      const track = document.createElement('span');
      track.className = 'odo-track';

      const cur = document.createElement('span');
      cur.textContent = chNext;
      const old = document.createElement('span');
      old.textContent = /\d/.test(chPrev) ? chPrev : '0';

      if (dirClass === 'odo-up') {
        track.append(old, cur);
      } else {
        track.append(cur, old);
      }
      slot.appendChild(track);
      frag.appendChild(slot);
    } else {
      const plain = document.createElement('span');
      plain.setAttribute('aria-hidden', 'true');
      plain.textContent = chNext;
      frag.appendChild(plain);
    }
  }

  el.appendChild(frag);

  const dur = Number.isFinite(opts.duration) ? /** @type {number} */ (opts.duration) : 340;
  const totalWait = dur + Math.min(changedIdx * 18, 90) + 40;
  const timerId = window.setTimeout(() => {
    odoTimers.delete(el);
    el.removeAttribute('aria-label');
    el.textContent = next;
  }, totalWait);
  odoTimers.set(el, timerId);
}

/**
 * Vẽ hình sao 4 cánh hoặc hình thoi 2D trên Canvas.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} r
 * @param {boolean} fourPoint
 */
function drawStarShape(ctx, r, fourPoint) {
  ctx.beginPath();
  if (fourPoint) {
    const inner = r * 0.32;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : inner;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else {
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.65, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.65, 0);
  }
  ctx.closePath();
  ctx.fill();
}

function stopActiveBurst() {
  if (activeBurstRaf !== null) {
    window.cancelAnimationFrame(activeBurstRaf);
    activeBurstRaf = null;
  }
  if (activeBurstCanvas) {
    activeBurstCanvas.remove();
    activeBurstCanvas = null;
  }
}

/**
 * Bắn hạt sao 4 cánh 2D bằng Canvas 2D tạm thời rồi tự huỷ sau dưới 1 giây.
 * @param {{ x?: number, y?: number, count?: number }} [opts]
 */
export function burstStars({ x, y, count = 22 } = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (isReducedMotion() || document.hidden) return;

  stopActiveBurst();

  const canvas = document.createElement('canvas');
  canvas.className = 'star-burst-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  ctx.scale(dpr, dpr);

  const ox = Number.isFinite(x) ? /** @type {number} */ (x) : vw * 0.5;
  const oy = Number.isFinite(y) ? /** @type {number} */ (y) : vh * 0.34;
  const total = Math.max(8, Math.min(36, Math.round(count)));

  const particles = Array.from({ length: total }, (_, i) => {
    const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.45;
    const speed = 110 + Math.random() * 190;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 75,
      r: 4 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 7,
      color: STAR_COLORS[i % STAR_COLORS.length],
      fourPoint: i % 2 === 0,
      life: 620 + Math.random() * 200,
    };
  });

  activeBurstCanvas = canvas;
  const maxLife = 820;
  /** @type {number | null} */
  let t0 = null;
  let lastTs = 0;

  /** @param {number} ts */
  function frame(ts) {
    if (!activeBurstCanvas || document.hidden) {
      stopActiveBurst();
      return;
    }
    if (t0 === null) {
      t0 = ts;
      lastTs = ts;
    }
    const elapsed = ts - t0;
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    ctx.clearRect(0, 0, vw, vh);

    let alive = false;
    for (const p of particles) {
      if (elapsed >= p.life) continue;
      alive = true;
      p.vy += 320 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;

      const progress = elapsed / p.life;
      const alpha = Math.max(0, 1 - progress * progress);
      const scale = 0.65 + (1 - progress) * 0.5;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      drawStarShape(ctx, p.r, p.fourPoint);
      ctx.restore();
    }

    if (alive && elapsed < maxLife) {
      activeBurstRaf = window.requestAnimationFrame(frame);
    } else {
      stopActiveBurst();
    }
  }

  activeBurstRaf = window.requestAnimationFrame(frame);
}
