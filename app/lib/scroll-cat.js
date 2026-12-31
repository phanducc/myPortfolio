// Hiệu ứng thuần 2D nguyên bản: mèo sticker đen buộc sợi dây len kéo từng thẻ banner vào khi cuộn.
// Không truy cập window/document ở top-level để Node test có thể import trực tiếp.

const SVG_NS = 'http://www.w3.org/2000/svg';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Easing mượt khi kéo thẻ vào vị trí.
 * @param {number} p
 */
function easeOutCubic(p) {
  const t = clamp(p, 0, 1);
  return 1 - (1 - t) ** 3;
}

/**
 * Tính toán hình học 2D thuần cho mèo kéo mép thẻ banner bằng dây len.
 * - `side = 1`: thẻ kéo từ trái sang phải (mèo đứng bên phải thẻ, kéo sang phải).
 * - `side = -1`: thẻ kéo từ phải sang trái (mèo đứng bên trái thẻ, kéo sang trái).
 * @param {{
 *   cardRect: { left: number, right: number, top: number, bottom: number },
 *   viewportWidth: number,
 *   viewportHeight: number,
 *   side: 1 | -1,
 *   progress: number,
 *   velocity?: number,
 *   isMobile?: boolean,
 * }} input
 */
export function computeBannerPullMetrics({
  cardRect,
  viewportWidth,
  viewportHeight,
  side,
  progress,
  velocity = 0,
  isMobile = false,
}) {
  const vw = Math.max(240, Number.isFinite(viewportWidth) ? viewportWidth : 1280);
  const vh = Math.max(320, Number.isFinite(viewportHeight) ? viewportHeight : 720);
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  const dir = side === -1 ? -1 : 1;

  const speed = Math.abs(Number.isFinite(velocity) ? velocity : 0);
  const tension = clamp(speed / 18, 0, 1);
  const tiltDeg = Number((clamp(speed * 0.65, 0, 10) * dir).toFixed(2));

  const pullGap = isMobile ? 48 : 74;
  const trailGap = isMobile ? 44 : 66;
  const catHalfW = isMobile ? 26 : 31;
  const yarnHalf = isMobile ? 16 : 18;

  // Điểm buộc dây ở mép gần hướng kéo, gần góc dưới thẻ
  const anchorX = clamp(dir === 1 ? cardRect.right - 4 : cardRect.left + 4, 4, vw - 4);
  const anchorY = clamp(cardRect.bottom - (isMobile ? 28 : 34), 86, vh - 36);

  const catX = clamp(anchorX + dir * pullGap, catHalfW + 6, vw - catHalfW - 6);
  const catY = clamp(anchorY + (isMobile ? 2 : 4), 76, vh - 26);

  const pawX = catX + dir * (isMobile ? 10 : 12);
  const pawY = catY - (isMobile ? 1 : 2);

  const yarnX = clamp(catX + dir * trailGap, yarnHalf + 4, vw - yarnHalf - 4);
  const yarnY = clamp(anchorY + (isMobile ? 10 : 14), 80, vh - yarnHalf - 4);

  // Đoạn 1: mép thẻ -> tay mèo (thẳng căng khi kéo).
  // Đoạn 2: tay mèo -> cuộn len (võng mềm Bézier Q khi dừng/chậm).
  const sagCard = (1 - tension) * (isMobile ? 5 : 7);
  const sagYarn = (1 - tension) * (isMobile ? 16 : 24);
  const c1x = (anchorX + pawX) * 0.5;
  const c1y = Math.min(vh - 4, (anchorY + pawY) * 0.5 + sagCard);
  const c2x = (pawX + yarnX) * 0.5;
  const c2y = Math.min(vh - 4, (pawY + yarnY) * 0.5 + sagYarn);

  const pathD =
    `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} ` +
    `L ${c1x.toFixed(1)} ${c1y.toFixed(1)} ` +
    `L ${pawX.toFixed(1)} ${pawY.toFixed(1)} ` +
    `Q ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${yarnX.toFixed(1)} ${yarnY.toFixed(1)}`;

  // Mờ êm ở 2 đầu khi thẻ mới chạm đáy hoặc sắp vào hẳn vị trí
  let opacity = 1;
  if (p < 0.08) opacity = p / 0.08;
  else if (p > 0.86) opacity = (1 - p) / 0.14;
  opacity = clamp(opacity, 0, 1);

  return {
    dir,
    anchorX,
    anchorY,
    catX,
    catY,
    pawX,
    pawY,
    yarnX,
    yarnY,
    tiltDeg,
    tension,
    opacity,
    pathD,
  };
}

function isReducedMotion() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
}

function isModalBlocking() {
  if (document.querySelector('dialog[open]')) return true;
  const caseBg = document.getElementById('case-backdrop');
  if (caseBg && !caseBg.hidden) return true;
  return false;
}

/**
 * Tạo SVG cuộn len hồng phấn nguyên bản.
 */
function buildYarnSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '-20 -20 40 40');
  svg.setAttribute('class', 'scat-svg');
  svg.innerHTML =
    '<circle r="17" fill="#f7f4f9"/>' +
    '<circle r="14.5" fill="#fccbe0"/>' +
    '<g fill="none" stroke-width="2.1" stroke-linecap="round">' +
    '<path d="M-11 -6C-4 -14 6 -14 12 -7" stroke="#ffdbe9"/>' +
    '<path d="M-13 2C-5 -7 5 -7 13 1" stroke="#ff9eb5"/>' +
    '<path d="M-11 9C-4 2 5 2 11 8" stroke="#ff7fa0"/>' +
    '<path d="M-5 -13C1 -5 4 4 3 13" stroke="#ff9eb5"/>' +
    '<path d="M-10 -2C-6 5 -1 11 6 12" stroke="#ffdbe9"/>' +
    '</g>';
  return svg;
}

/**
 * Tạo SVG mèo đen viền sticker trắng kem, tai trong hồng pastel, mắt vàng kem, chân & đuôi cử động.
 */
function buildCatSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 56');
  svg.setAttribute('class', 'scat-svg');
  svg.innerHTML =
    '<g class="scat-tail">' +
    '<path d="M17 37C7 35 4 24 10 17" fill="none" stroke="#f7f4f9" stroke-width="9" stroke-linecap="round"/>' +
    '<path d="M17 37C7 35 4 24 10 17" fill="none" stroke="#16141f" stroke-width="4.6" stroke-linecap="round"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-bl">' +
    '<rect x="19" y="38" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-br">' +
    '<rect x="28" y="38" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-fl">' +
    '<rect x="36" y="37" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-fr">' +
    '<rect x="43" y="35" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<path d="M16 33C16 24 27 20 39 21L46 11L50 18L56 10L57 23C59 29 56 38 48 41L24 42C18 42 16 38 16 33Z" fill="#16141f" stroke="#f7f4f9" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<polygon points="46.2,14.8 48.2,19 44.8,19.4" fill="#fccbe0"/>' +
    '<polygon points="54.2,14 55.2,19.6 51.6,18.6" fill="#fccbe0"/>' +
    '<circle cx="48.5" cy="26.5" r="2.6" fill="#fde0a6"/>' +
    '<circle cx="54.5" cy="26.2" r="2.4" fill="#fde0a6"/>' +
    '<circle cx="49.2" cy="26.2" r="1.15" fill="#16141f"/>' +
    '<circle cx="55.0" cy="26.0" r="1.05" fill="#16141f"/>' +
    '<ellipse cx="52.4" cy="29.4" rx="1.4" ry="1" fill="#ff9eb5"/>' +
    '<circle cx="46.2" cy="30.2" r="1.7" fill="#ff9eb5" opacity="0.5"/>';
  return svg;
}

/**
 * Khởi tạo hiệu ứng mèo buộc dây len kéo từng thẻ banner vào khi cuộn trang.
 * @param {string} selector
 * @returns {{ refresh: () => void }}
 */
export function initBannerPullCat(selector = '#projects-grid .project-card, .explore-card') {
  const noop = { refresh: () => {} };
  if (typeof window === 'undefined' || typeof document === 'undefined') return noop;
  if (isReducedMotion()) return noop;

  const cards = /** @type {HTMLElement[]} */ (Array.from(document.querySelectorAll(selector)));
  if (!cards.length) return noop;

  let root = document.getElementById('pd-scroll-cat');
  if (root) root.remove();

  root = document.createElement('div');
  root.id = 'pd-scroll-cat';
  root.className = 'pd-scroll-cat';
  root.setAttribute('aria-hidden', 'true');

  const stringSvg = document.createElementNS(SVG_NS, 'svg');
  stringSvg.setAttribute('class', 'scat-string-svg');
  const stringPath = document.createElementNS(SVG_NS, 'path');
  stringPath.setAttribute('class', 'scat-string');
  stringSvg.appendChild(stringPath);

  const yarnWrap = document.createElement('div');
  yarnWrap.className = 'scat-yarn';
  yarnWrap.appendChild(buildYarnSvg());

  const catWrap = document.createElement('div');
  catWrap.className = 'scat-cat';
  const catSvg = buildCatSvg();
  catWrap.appendChild(catSvg);

  const tailEl = /** @type {SVGGElement | null} */ (catSvg.querySelector('.scat-tail'));
  const legFL = /** @type {SVGGElement | null} */ (catSvg.querySelector('.scat-leg-fl'));
  const legFR = /** @type {SVGGElement | null} */ (catSvg.querySelector('.scat-leg-fr'));
  const legBL = /** @type {SVGGElement | null} */ (catSvg.querySelector('.scat-leg-bl'));
  const legBR = /** @type {SVGGElement | null} */ (catSvg.querySelector('.scat-leg-br'));

  root.append(stringSvg, yarnWrap, catWrap);
  document.body.appendChild(root);

  /** @type {Array<{ el: HTMLElement, side: 1 | -1, curOffset: number, settled: boolean }>} */
  const states = cards.map((el, idx) => ({
    el,
    side: idx % 2 === 0 ? 1 : -1,
    curOffset: 0,
    settled: false,
  }));

  let lastScrollY = window.scrollY || 0;
  let smoothVel = 0;
  let yarnAngle = 0;
  let stridePhase = 0;
  let lastTs = 0;
  /** @type {number | null} */
  let rafId = null;

  /**
   * @param {boolean} snap
   */
  function syncPositions(snap = false) {
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const isMob = vw <= 720;
    const slideDist = isMob ? Math.min(120, vw * 0.32) : Math.min(240, vw * 0.22);
    const startY = vh * 0.96;
    const endY = vh * 0.56;

    stringSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);

    const visibleStates = states.filter((s) => !s.el.hidden);
    for (const s of states) {
      if (s.el.hidden) {
        s.curOffset = 0;
        s.el.style.transform = '';
      }
    }

    /** @type {{ state: typeof states[0], progress: number, rect: DOMRect, score: number } | null} */
    let active = null;
    let anyMoving = false;

    for (let i = 0; i < visibleStates.length; i++) {
      const s = visibleStates[i];
      s.side = i % 2 === 0 ? 1 : -1;
      const rect = s.el.getBoundingClientRect();

      let rawP = (startY - rect.top) / Math.max(1, startY - endY);
      if ((window.scrollY || 0) < 8 && rect.top < endY) {
        rawP = 1;
      }
      const p = clamp(rawP, 0, 1);
      const eased = easeOutCubic(p);

      // side = 1: bắt đầu lệch trái (-slideDist) kéo sang phải về 0
      // side = -1: bắt đầu lệch phải (+slideDist) kéo sang trái về 0
      const targetOffset = s.side === 1 ? -(1 - eased) * slideDist : (1 - eased) * slideDist;

      if (snap || !s.settled) {
        s.curOffset = targetOffset;
        s.settled = true;
      } else {
        s.curOffset += (targetOffset - s.curOffset) * 0.26;
      }

      if (Math.abs(targetOffset - s.curOffset) > 0.35) {
        anyMoving = true;
      } else {
        s.curOffset = targetOffset;
      }

      if (Math.abs(s.curOffset) > 0.25) {
        s.el.style.transform = `translate3d(${s.curOffset.toFixed(1)}px, 0, 0)`;
      } else {
        s.el.style.transform = '';
      }

      if (p > 0.03 && p < 0.97) {
        const distFromMid = Math.abs(p - 0.55);
        if (!active || distFromMid < active.score) {
          active = { state: s, progress: p, rect: s.el.getBoundingClientRect(), score: distFromMid };
        }
      }
    }

    return { active, anyMoving, vw, vh, isMob };
  }

  /** @param {number} ts */
  function tick(ts) {
    rafId = null;
    if (document.hidden || isReducedMotion()) {
      root.classList.remove('is-visible');
      return;
    }

    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;

    const sy = window.scrollY || 0;
    const dy = sy - lastScrollY;
    lastScrollY = sy;

    const instVel = dy / Math.max(dt * 60, 0.35);
    smoothVel += (instVel - smoothVel) * (1 - Math.exp(-10 * dt));

    const { active, anyMoving, vw, vh, isMob } = syncPositions(false);

    if (active && !isModalBlocking()) {
      const m = computeBannerPullMetrics({
        cardRect: active.rect,
        viewportWidth: vw,
        viewportHeight: vh,
        side: active.state.side,
        progress: active.progress,
        velocity: smoothVel * active.state.side,
        isMobile: isMob,
      });

      root.classList.toggle('is-visible', m.opacity > 0.02);
      root.style.opacity = m.opacity.toFixed(3);
      stringPath.setAttribute('d', m.pathD);

      const moveAmt = Math.abs(dy) * 0.45 + Math.abs(smoothVel) * 0.8;
      yarnAngle += (moveAmt / (isMob ? 12 : 16)) * (180 / Math.PI) * m.dir;
      stridePhase += Math.abs(smoothVel) * (isMob ? 0.14 : 0.12);

      const ySize = isMob ? 32 : 36;
      yarnWrap.style.transform = `translate3d(${(m.yarnX - ySize / 2).toFixed(1)}px, ${(m.yarnY - ySize / 2).toFixed(1)}px, 0) rotate(${yarnAngle.toFixed(1)}deg)`;

      const cW = isMob ? 52 : 62;
      const cH = isMob ? 46 : 54;
      const bounce = -Math.abs(Math.sin(stridePhase)) * m.tension * (isMob ? 3.5 : 5);
      catWrap.style.transform = `translate3d(${(m.catX - cW / 2).toFixed(1)}px, ${(m.catY - cH + bounce).toFixed(1)}px, 0) scaleX(${m.dir}) rotate(${(m.tiltDeg * 0.5).toFixed(1)}deg)`;

      const swing = Math.sin(stridePhase) * m.tension * 24;
      if (legFL) legFL.setAttribute('transform', `rotate(${swing.toFixed(1)} 39 39)`);
      if (legBR) legBR.setAttribute('transform', `rotate(${swing.toFixed(1)} 31 40)`);
      if (legFR) legFR.setAttribute('transform', `rotate(${(-swing).toFixed(1)} 46 37)`);
      if (legBL) legBL.setAttribute('transform', `rotate(${(-swing).toFixed(1)} 22 40)`);
      if (tailEl) {
        const wag = Math.sin(stridePhase * 0.8 + ts * 0.004) * (5 + m.tension * 10);
        tailEl.setAttribute('transform', `rotate(${wag.toFixed(1)} 17 37)`);
      }
    } else {
      root.classList.remove('is-visible');
      root.style.opacity = '0';
    }

    if (anyMoving || Math.abs(smoothVel) > 0.12) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      smoothVel = 0;
      lastTs = 0;
      if (legFL) legFL.setAttribute('transform', 'rotate(0 39 39)');
      if (legBR) legBR.setAttribute('transform', 'rotate(0 31 40)');
      if (legFR) legFR.setAttribute('transform', 'rotate(0 46 37)');
      if (legBL) legBL.setAttribute('transform', 'rotate(0 22 40)');
      if (tailEl) tailEl.setAttribute('transform', 'rotate(0 17 37)');
    }
  }

  function schedule() {
    if (rafId !== null || document.hidden || isReducedMotion()) return;
    rafId = window.requestAnimationFrame(tick);
  }

  function refresh() {
    for (const s of states) {
      s.settled = false;
      if (s.el.hidden) {
        s.curOffset = 0;
        s.el.style.transform = '';
      }
    }
    syncPositions(true);
    schedule();
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', refresh, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule();
  });

  const mo = new MutationObserver(schedule);
  const caseEl = document.getElementById('case-backdrop');
  if (caseEl) mo.observe(caseEl, { attributes: true, attributeFilter: ['hidden'] });
  mo.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });

  syncPositions(true);
  schedule();

  return { refresh };
}
