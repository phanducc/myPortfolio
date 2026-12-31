// Hiệu ứng thuần 2D nguyên bản: mèo sticker đen kéo cuộn len hồng phấn theo nhịp cuộn trang.
// Không truy cập window/document ở top-level để Node test có thể import trực tiếp.

const SVG_NS = 'http://www.w3.org/2000/svg';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Tính toán hình học 2D thuần (tỷ lệ cuộn, toạ độ mèo/cuộn len, góc nghiêng và đường cong dây Bézier).
 * @param {{
 *   scrollY: number,
 *   maxScroll: number,
 *   viewportWidth: number,
 *   isMobile?: boolean,
 *   curX?: number,
 *   velocity?: number,
 * }} input
 */
export function computeScrollCatMetrics({
  scrollY,
  maxScroll,
  viewportWidth,
  isMobile = false,
  curX,
  velocity = 0,
}) {
  const vw = Math.max(240, Number.isFinite(viewportWidth) ? viewportWidth : 1280);
  const safeMax = Math.max(0, Number.isFinite(maxScroll) ? maxScroll : 0);
  const sy = clamp(Number.isFinite(scrollY) ? scrollY : 0, 0, safeMax);
  const ratio = safeMax > 0 ? clamp(sy / safeMax, 0, 1) : 0;

  const scale = isMobile ? 0.8 : 1;
  const padLeft = Math.round((isMobile ? 54 : 84) * 1);
  const padRight = Math.round((isMobile ? 34 : 52) * 1);
  const minX = Math.min(padLeft, vw * 0.42);
  const maxX = Math.max(minX, vw - padRight);

  const targetX = minX + (maxX - minX) * ratio;
  const catX = clamp(Number.isFinite(curX) ? /** @type {number} */ (curX) : targetX, minX, maxX);

  const speed = Math.abs(Number.isFinite(velocity) ? velocity : 0);
  const tension = clamp(speed / 22, 0, 1);
  const dir = velocity < -0.15 ? -1 : 1;
  const tiltDeg = Number((clamp(speed * 0.6, 0, 11) * dir).toFixed(2));

  const trailGap = isMobile ? 36 : 46;
  const yarnX = clamp(catX - dir * trailGap, 16, vw - 16);

  const h = isMobile ? 50 : 64;
  const pawY = h - (isMobile ? 16 : 20);
  const yarnY = h - (isMobile ? 13 : 16);
  const pawX = catX - dir * (isMobile ? 11 : 14);

  // Dây từ mép trái (anchor) -> qua cuộn len -> tới tay con mèo
  const anchorX = 0;
  const anchorY = yarnY + (isMobile ? 3 : 4);
  const sagMain = (1 - tension) * (isMobile ? 12 : 16);
  const sagLink = (1 - tension) * (isMobile ? 9 : 12);

  const c1x = (anchorX + yarnX) * 0.5;
  const c1y = Math.min(h - 2, (anchorY + yarnY) * 0.5 + sagMain);

  const c2x = (yarnX + pawX) * 0.5;
  const c2y = Math.min(h - 2, (yarnY + pawY) * 0.5 + sagLink);

  const pathD = `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} Q ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${yarnX.toFixed(1)} ${yarnY.toFixed(1)} Q ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${pawX.toFixed(1)} ${pawY.toFixed(1)}`;

  return {
    ratio,
    targetX,
    catX,
    yarnX,
    yarnY,
    pawX,
    pawY,
    dir,
    tiltDeg,
    tension,
    scale,
    height: h,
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
  const gameBg = document.getElementById('game-modal-backdrop');
  if (gameBg && !gameBg.hidden) return true;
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
    '<g class="scat-tail" transform-origin="17 37">' +
    '<path d="M17 37C7 35 4 24 10 17" fill="none" stroke="#f7f4f9" stroke-width="9" stroke-linecap="round"/>' +
    '<path d="M17 37C7 35 4 24 10 17" fill="none" stroke="#16141f" stroke-width="4.6" stroke-linecap="round"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-bl" transform-origin="22 40">' +
    '<rect x="19" y="38" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-br" transform-origin="31 40">' +
    '<rect x="28" y="38" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-fl" transform-origin="39 39">' +
    '<rect x="36" y="37" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-fr" transform-origin="46 37">' +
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
 * Khởi tạo hiệu ứng mèo kéo sợi len theo nhịp cuộn (chỉ chạy on-demand rAF, 0% CPU khi rảnh).
 * Idempotent: an toàn nếu gọi lại nhiều lần.
 */
export function initScrollCat() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (isReducedMotion()) return;
  if (document.getElementById('pd-scroll-cat')) return;

  const root = document.createElement('div');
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

  let curX = 84;
  let hasInitPos = false;
  let vel = 0;
  let dir = 1;
  let yarnAngle = 0;
  let stridePhase = 0;
  let lastTs = 0;
  /** @type {number | null} */
  let rafId = null;

  function syncViewportBox() {
    const vw = window.innerWidth || 1280;
    const isMob = vw <= 720;
    const h = isMob ? 50 : 64;
    stringSvg.setAttribute('viewBox', `0 0 ${vw} ${h}`);
    return { vw, isMob, h };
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

    const { vw, isMob } = syncViewportBox();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const sy = window.scrollY || 0;
    const visible = maxScroll > 120 && sy >= 16 && !isModalBlocking();
    root.classList.toggle('is-visible', visible);

    const baseMetrics = computeScrollCatMetrics({
      scrollY: sy,
      maxScroll,
      viewportWidth: vw,
      isMobile: isMob,
    });

    if (!hasInitPos) {
      curX = baseMetrics.targetX;
      hasInitPos = true;
    }

    const prevX = curX;
    const lerpFactor = 1 - Math.exp(-10.5 * dt);
    curX += (baseMetrics.targetX - curX) * lerpFactor;
    const dx = curX - prevX;
    const instantVel = dx / Math.max(dt * 60, 0.35);
    vel += (instantVel - vel) * (1 - Math.exp(-12 * dt));

    if (Math.abs(vel) > 0.25) {
      dir = vel < 0 ? -1 : 1;
    }

    yarnAngle += (dx / (isMob ? 12 : 15)) * (180 / Math.PI);
    stridePhase += Math.abs(dx) * (isMob ? 0.26 : 0.2);

    const drawn = computeScrollCatMetrics({
      scrollY: sy,
      maxScroll,
      viewportWidth: vw,
      isMobile: isMob,
      curX,
      velocity: Math.abs(vel) > 0.25 ? vel : dir * 0.01,
    });
    const activeDir = Math.abs(vel) > 0.25 ? drawn.dir : dir;

    stringPath.setAttribute('d', drawn.pathD);

    const ySize = isMob ? 30 : 36;
    yarnWrap.style.transform = `translate3d(${(drawn.yarnX - ySize / 2).toFixed(1)}px, 0px, 0) rotate(${yarnAngle.toFixed(1)}deg)`;

    const cWidth = isMob ? 50 : 62;
    const bounce = -Math.abs(Math.sin(stridePhase)) * drawn.tension * (isMob ? 3.5 : 4.5);
    const tilt = activeDir === -1 ? -Math.abs(drawn.tiltDeg) : Math.abs(drawn.tiltDeg);
    catWrap.style.transform = `translate3d(${(drawn.catX - cWidth / 2).toFixed(1)}px, ${bounce.toFixed(1)}px, 0) scaleX(${activeDir}) rotate(${(tilt * 0.55).toFixed(1)}deg)`;

    const swing = Math.sin(stridePhase) * drawn.tension * 26;
    if (legFL) legFL.setAttribute('transform', `rotate(${swing.toFixed(1)} 39 39)`);
    if (legBR) legBR.setAttribute('transform', `rotate(${swing.toFixed(1)} 31 40)`);
    if (legFR) legFR.setAttribute('transform', `rotate(${(-swing).toFixed(1)} 46 37)`);
    if (legBL) legBL.setAttribute('transform', `rotate(${(-swing).toFixed(1)} 22 40)`);
    if (tailEl) {
      const wag = Math.sin(stridePhase * 0.8 + ts * 0.005) * (6 + drawn.tension * 10);
      tailEl.setAttribute('transform', `rotate(${wag.toFixed(1)} 17 37)`);
    }

    const moving = Math.abs(drawn.targetX - curX) > 0.25 || Math.abs(vel) > 0.08;
    if (moving) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      vel = 0;
      lastTs = 0;
      // Thả chùng dây và đưa chân về tư thế đứng nghỉ trước khi dừng hẳn rAF
      const restMetrics = computeScrollCatMetrics({
        scrollY: sy,
        maxScroll,
        viewportWidth: vw,
        isMobile: isMob,
        curX,
        velocity: activeDir * 0.01,
      });
      stringPath.setAttribute('d', restMetrics.pathD);
      catWrap.style.transform = `translate3d(${(restMetrics.catX - cWidth / 2).toFixed(1)}px, 0px, 0) scaleX(${activeDir})`;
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

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule();
  });

  // Ẩn ngay khi mở/đóng hộp thoại hoặc modal
  const mo = new MutationObserver(schedule);
  for (const id of ['case-backdrop', 'game-modal-backdrop']) {
    const el = document.getElementById(id);
    if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] });
  }
  mo.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });

  schedule();
}
