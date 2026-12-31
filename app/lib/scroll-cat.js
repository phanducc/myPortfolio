// Hiệu ứng thuần 2D nguyên bản: sân khấu slide 16:9 cuộn dính kiểu catcursor.space.
// Mèo sticker đen buộc sợi dây len hồng phấn kéo từng slide dự án trượt xen kẽ trái/phải.
// Không truy cập window/document ở top-level để Node test có thể import trực tiếp.

const SVG_NS = 'http://www.w3.org/2000/svg';

export const STAGE_PULL_END = 0.42;
export const STAGE_EXIT_START = 0.8;
export const STAGE_EXIT_END = 0.96;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(v) {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Tính toán hình học 2D thuần cho một khung hình của sân khấu slide 16:9.
 * Tất cả toạ độ nằm trong hệ quy chiếu của `.projects-stage` (position: sticky).
 *
 * @param {{
 *   stageWidth: number,
 *   stageHeight: number,
 *   slideCount: number,
 *   at: number,
 *   visualBox: { left: number, top: number, width: number, height: number },
 *   isMobile?: boolean,
 *   pullSpeed?: number,
 * }} input
 */
export function computeStageSlideMetrics({
  stageWidth,
  stageHeight,
  slideCount,
  at,
  visualBox,
  isMobile = false,
  pullSpeed = 0,
}) {
  const sw = Math.max(240, Number.isFinite(stageWidth) ? stageWidth : 1280);
  const sh = Math.max(360, Number.isFinite(stageHeight) ? stageHeight : 720);
  const count = Math.max(1, Math.floor(Number.isFinite(slideCount) ? slideCount : 1));
  const rawAt = Number.isFinite(at) ? at : 0;
  const maxAt = count - 1 + STAGE_EXIT_START - 0.05;
  const clampedAt = clamp(rawAt, -1.2, maxAt);

  const activeIndex = clamp(Math.floor(Math.max(0, clampedAt)), 0, count - 1);
  const local = clampedAt < 0 ? 0 : clamp(clampedAt - activeIndex, 0, 1);
  /** @type {1 | -1} */
  const dir = activeIndex % 2 === 0 ? 1 : -1;

  const visW = Math.max(120, Number.isFinite(visualBox.width) ? visualBox.width : 640);
  const visH = Math.max(80, Number.isFinite(visualBox.height) ? visualBox.height : 360);
  const visLeft = Number.isFinite(visualBox.left) ? visualBox.left : 32;
  const visTop = Number.isFinite(visualBox.top) ? visualBox.top : 160;

  const catHalfW = isMobile ? 27 : 33;
  const catH = isMobile ? 46 : 58;
  const yarnHalf = isMobile ? 15 : 19;
  const pullGap = isMobile ? 48 : 74;
  const trailGap = isMobile ? 44 : 68;

  // Mép dẫn hướng của khung ảnh 16:9 khi nằm yên tại vị trí đọc
  const restEdgeX = dir === 1 ? visLeft + visW : visLeft;
  const startEdgeX = dir === 1 ? -trailGap - 64 : sw + trailGap + 64;

  const pullRaw = clampedAt < 0 ? 0 : clamp(local / STAGE_PULL_END, 0, 1);
  const pullEased = 1 - (1 - pullRaw) ** 1.6;
  const isLast = activeIndex >= count - 1;
  const exitP = isLast ? 0 : clamp((local - STAGE_EXIT_START) / (STAGE_EXIT_END - STAGE_EXIT_START), 0, 1);

  const currentEdgeX = startEdgeX + (restEdgeX - startEdgeX) * pullEased;
  const visualTranslateX = clampedAt < 0 ? startEdgeX - restEdgeX : currentEdgeX - restEdgeX;
  const visualTranslateY = -36 * exitP;
  const visualOpacity = clampedAt < 0 ? 0 : clamp(1 - exitP, 0, 1);

  const copyRaw = clampedAt < 0 ? 0 : clamp((local - (STAGE_PULL_END - 0.1)) / 0.22, 0, 1);
  const copyEased = smoothstep(copyRaw);
  const copyOpacity = clampedAt < 0 ? 0 : clamp(copyEased * (1 - exitP), 0, 1);
  const copyTranslateY = 36 * (1 - copyEased) - 32 * exitP;

  const isHolding = clampedAt > 0 && local < STAGE_EXIT_START;

  // Toạ độ điểm buộc dây len ở mép khung ảnh 16:9 và vị trí mèo/cuộn len trong vùng thoáng
  const anchorX = clamp(currentEdgeX - dir * 3, 6, sw - 6);
  const anchorY = clamp(isMobile ? visTop + visH - 6 : visTop + visH - 10, 88, sh - 96);

  // Giữ khoảng cách tối thiểu giữa mèo và cuộn len để không bao giờ chồng lên nhau sát mép màn hình
  const minCatX = dir === 1 ? catHalfW + 8 : yarnHalf * 2 + trailGap * 0.55 + catHalfW + 6;
  const maxCatX = dir === 1 ? sw - (yarnHalf * 2 + trailGap * 0.55 + catHalfW + 6) : sw - catHalfW - 8;
  const safeMinCatX = Math.min(minCatX, sw / 2 - 12);
  const safeMaxCatX = Math.max(maxCatX, sw / 2 + 12);

  // Khi approach (at < 0), cuộn len + mèo lăn nhẹ chờ sẵn dưới khung
  let catX = clamp(currentEdgeX + dir * pullGap, safeMinCatX, safeMaxCatX);
  let catY = clamp(isMobile ? visTop + visH + 34 : visTop + visH + 62, catH + 68, sh - (isMobile ? 54 : 62));
  let yarnX = clamp(catX + dir * trailGap, yarnHalf + 6, sw - yarnHalf - 6);
  let yarnY = clamp(catY - (isMobile ? 3 : 5), yarnHalf + 68, sh - yarnHalf - 52);

  if (clampedAt < 0) {
    const approach = clamp(1 + clampedAt, 0, 1);
    const startWaitX = isMobile ? sw * 0.5 : sw * 0.26;
    const targetWaitX = isMobile ? sw * 0.28 : catHalfW + 58;
    catX = startWaitX + (targetWaitX - startWaitX) * approach;
    catY = clamp(sh - 64, catH + 68, sh - 56);
    yarnX = clamp(catX + trailGap, yarnHalf + 6, sw - yarnHalf - 6);
    yarnY = clamp(catY - 4, yarnHalf + 68, sh - yarnHalf - 52);
  } else if (exitP > 0) {
    // Đẩy cuộn len sang phía đón slide kế tiếp khi chuyển slide
    const nextSide = -dir;
    const driftTarget = nextSide === 1 ? sw * 0.22 : sw * 0.78;
    yarnX = clamp(yarnX + (driftTarget - yarnX) * exitP * 0.75, yarnHalf + 6, sw - yarnHalf - 6);
    catX = clamp(catX + dir * 70 * exitP, catHalfW + 8, sw - catHalfW - 8);
  }

  // Hai bàn chân trước hướng về phía thẻ (ngược dir khi cat lật scaleX(-dir))
  const pawFrontX = catX - dir * (isMobile ? 10 : 13);
  const pawBackX = catX - dir * (isMobile ? 1 : 3);
  const pawY = catY - (isMobile ? 14 : 18);

  const tension = isHolding ? clamp(Math.abs(pullSpeed) * 0.45 + (pullRaw < 1 ? 0.65 : 0.15), 0, 1) : 0;
  const sagYarn = (1 - tension) * (isMobile ? 14 : 22);
  const ctrlX = (pawFrontX + yarnX) * 0.5;
  const ctrlY = clamp((pawY + yarnY) * 0.5 + sagYarn, 64, sh - 10);

  // Định dạng M cardEdge L pawBack L pawFront Q ctrl yarn giống cơ chế của catcursor.space
  const pathD =
    `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} ` +
    `L ${pawBackX.toFixed(1)} ${pawY.toFixed(1)} ` +
    `L ${pawFrontX.toFixed(1)} ${pawY.toFixed(1)} ` +
    `Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${yarnX.toFixed(1)} ${yarnY.toFixed(1)}`;

  const yarnRotRad = (yarnX + yarnY) / Math.max(12, yarnHalf);

  let catOpacity = 1;
  if (clampedAt < -0.5) catOpacity = clamp((clampedAt + 1.2) / 0.7, 0, 1);
  else if (exitP > 0) catOpacity = clamp(1 - exitP, 0, 1);

  let stringOpacity = 0;
  if (isHolding) {
    stringOpacity = clamp(local / 0.04, 0, 1);
  }

  // Trên mobile khi thẻ đã kéo yên vị (full width), làm mờ mèo & dây len để không che chữ tiêu đề
  if (isMobile && clampedAt >= 0 && local > STAGE_PULL_END + 0.02) {
    const mobileFade = 1 - clamp((local - (STAGE_PULL_END + 0.02)) / 0.12, 0, 1);
    catOpacity *= mobileFade;
    stringOpacity *= mobileFade;
  }

  return {
    activeIndex,
    local,
    dir,
    isLast,
    isHolding,
    visualTranslateX,
    visualTranslateY,
    visualOpacity,
    copyTranslateY,
    copyOpacity,
    anchorX,
    anchorY,
    catX,
    catY,
    pawBackX,
    pawFrontX,
    pawY,
    yarnX,
    yarnY,
    yarnRotRad,
    tension,
    catOpacity,
    stringOpacity,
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
  if (typeof document === 'undefined') return false;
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
 * Mặc định mèo quay mặt sang phải (x=46..57 là đầu), lật scaleX(-dir) để mèo luôn hướng về thẻ kéo.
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
    '<rect x="37" y="35" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
    '</g>' +
    '<g class="scat-leg scat-leg-fr">' +
    '<rect x="44" y="33" width="7" height="12" rx="3.5" fill="#16141f" stroke="#f7f4f9" stroke-width="2.2"/>' +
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
 * Khởi tạo sân khấu slide 16:9 cuộn dính với mèo buộc dây len kéo từng slide.
 * @param {HTMLElement | null} tourEl
 * @param {{
 *   onActiveChange?: (info: { index: number, total: number, slide: HTMLElement | null }) => void,
 * }} [options]
 * @returns {{
 *   refresh: (opts?: { resetToFirst?: boolean }) => void,
 *   scrollToSlide: (index: number) => void,
 *   isStaged: () => boolean,
 * }}
 */
export function initStagePullCat(tourEl, options = {}) {
  const noop = {
    refresh: () => {},
    scrollToSlide: () => {},
    isStaged: () => false,
  };
  if (typeof window === 'undefined' || typeof document === 'undefined' || !tourEl) return noop;

  const stageEl = /** @type {HTMLElement | null} */ (tourEl.querySelector('.projects-stage'));
  const slidesContainer = /** @type {HTMLElement | null} */ (tourEl.querySelector('.stage-slides'));
  if (!stageEl || !slidesContainer) return noop;

  const allSlides = /** @type {HTMLElement[]} */ (
    Array.from(slidesContainer.querySelectorAll('.project-slide'))
  );
  if (!allSlides.length) return noop;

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
  stageEl.appendChild(root);

  let staged = false;
  let lastReportedIdx = -1;
  let lastReportedTotal = -1;
  /** @type {number | null} */
  let currentAt = null;
  let smoothSpeed = 0;
  let stridePhase = 0;
  let lastTs = 0;
  /** @type {number | null} */
  let rafId = null;

  /** @returns {HTMLElement[]} */
  function getVisibleSlides() {
    return allSlides.filter((el) => !el.hidden);
  }

  function clearSlideStyles() {
    for (const slide of allSlides) {
      slide.classList.remove('is-active');
      slide.inert = false;
      const visual = /** @type {HTMLElement | null} */ (slide.querySelector('.slide-visual'));
      const copy = /** @type {HTMLElement | null} */ (slide.querySelector('.slide-copy'));
      if (visual) {
        visual.style.transform = '';
        visual.style.opacity = '';
      }
      if (copy) {
        copy.style.transform = '';
        copy.style.opacity = '';
      }
    }
  }

  function hideCat() {
    root.classList.remove('is-visible');
    root.style.opacity = '0';
  }

  function notifyActive(index, visible) {
    const total = visible.length;
    if (index === lastReportedIdx && total === lastReportedTotal) return;
    lastReportedIdx = index;
    lastReportedTotal = total;
    if (typeof options.onActiveChange === 'function') {
      options.onActiveChange({ index, total, slide: visible[index] || null });
    }
  }

  function syncStagedMode() {
    const visible = getVisibleSlides();
    const shouldStage = !isReducedMotion() && (window.innerHeight || 0) >= 580 && visible.length > 0;
    staged = shouldStage;
    tourEl.classList.toggle('staged', staged);
    tourEl.style.setProperty('--slide-count', String(Math.max(1, visible.length)));

    if (!staged) {
      currentAt = null;
      clearSlideStyles();
      hideCat();
      notifyActive(0, visible);
    }
  }

  /** @param {HTMLElement[]} visible */
  function computeTargetAt(visible) {
    const rect = tourEl.getBoundingClientRect();
    const stageH = stageEl.clientHeight || window.innerHeight || 720;
    const span = Math.max(1, visible.length - 1 + STAGE_EXIT_START - 0.05);
    const scrollRange = Math.max(1, tourEl.offsetHeight - stageH);
    const perSlide = scrollRange / span;
    if (rect.top > 0) {
      return -rect.top / Math.max(1, stageH);
    }
    return clamp(-rect.top / perSlide, 0, span);
  }

  /** @param {number} index */
  function getScrollTopForSlide(index) {
    const visible = getVisibleSlides();
    const count = Math.max(1, visible.length);
    const targetIdx = clamp(index, 0, count - 1);
    const docTop = tourEl.getBoundingClientRect().top + (window.scrollY || 0);
    if (!staged) return Math.max(0, docTop - 76);

    const stageH = stageEl.clientHeight || window.innerHeight || 720;
    const span = Math.max(1, count - 1 + STAGE_EXIT_START - 0.05);
    const scrollRange = Math.max(1, tourEl.offsetHeight - stageH);
    const perSlide = scrollRange / span;
    // Đáp xuống trạng thái slide đã kéo vào gọn gàng để đọc ngay (local = 0.56)
    const desiredAt = Math.min(targetIdx + 0.56, span);
    return Math.max(0, Math.round(docTop + desiredAt * perSlide));
  }

  /** @param {number} index */
  function scrollToSlide(index) {
    const top = getScrollTopForSlide(index);
    window.scrollTo({ top, behavior: isReducedMotion() ? 'auto' : 'smooth' });
    schedule();
  }

  /**
   * Đo hộp `.slide-visual` ở vị trí nghỉ (không bị ảnh hưởng bởi transform đang chạy).
   * @param {HTMLElement} slide
   */
  function measureVisualBox(slide) {
    const visual = /** @type {HTMLElement | null} */ (slide.querySelector('.slide-visual'));
    if (!visual) return { left: 32, top: 160, width: 640, height: 360 };
    const stageRect = stageEl.getBoundingClientRect();
    const slideRect = slide.getBoundingClientRect();
    const left = slideRect.left - stageRect.left + visual.offsetLeft;
    const top = slideRect.top - stageRect.top + visual.offsetTop;
    return {
      left,
      top,
      width: visual.offsetWidth || 640,
      height: visual.offsetHeight || 360,
    };
  }

  /** @param {number} dt @param {number} ts @param {boolean} snap */
  function renderFrame(dt, ts, snap) {
    if (!staged) {
      hideCat();
      return false;
    }

    const visible = getVisibleSlides();
    if (!visible.length) {
      hideCat();
      return false;
    }

    const tourRect = tourEl.getBoundingClientRect();
    const stageW = stageEl.clientWidth || window.innerWidth || 1280;
    const stageH = stageEl.clientHeight || window.innerHeight || 720;

    // Ngoài vùng sân khấu (quá xa phía trên hoặc đã cuộn qua hết): ngủ yên 0% CPU
    if (tourRect.top > stageH * 1.15 || tourRect.bottom < -120) {
      currentAt = null;
      hideCat();
      return false;
    }

    const targetAt = computeTargetAt(visible);
    const prevAt = currentAt;
    if (currentAt === null || snap) {
      currentAt = targetAt;
      for (const slide of visible) {
        const img = /** @type {HTMLImageElement | null} */ (slide.querySelector('img'));
        if (img && img.loading === 'lazy') img.loading = 'eager';
      }
    } else {
      const alpha = 1 - Math.exp(-dt / 0.085);
      currentAt += (targetAt - currentAt) * alpha;
    }

    const diff = targetAt - currentAt;
    if (Math.abs(diff) < 0.0012) currentAt = targetAt;

    const instSpeed = prevAt === null ? 0 : Math.abs(currentAt - prevAt) / Math.max(dt, 0.008);
    smoothSpeed += (instSpeed - smoothSpeed) * (1 - Math.exp(-dt / 0.1));
    if (smoothSpeed < 0.015) smoothSpeed = 0;

    const isMob = stageW <= 860;
    const activeIdx = clamp(Math.floor(Math.max(0, currentAt)), 0, visible.length - 1);
    const activeSlide = visible[activeIdx];
    const visualBox = measureVisualBox(activeSlide);

    const m = computeStageSlideMetrics({
      stageWidth: stageW,
      stageHeight: stageH,
      slideCount: visible.length,
      at: currentAt,
      visualBox,
      isMobile: isMob,
      pullSpeed: smoothSpeed,
    });

    notifyActive(m.activeIndex, visible);

    // Ẩn và inert các slide không hoạt động để bàn phím/axe chỉ thấy đúng slide hiện tại
    for (let i = 0; i < visible.length; i++) {
      const slide = visible[i];
      const visual = /** @type {HTMLElement | null} */ (slide.querySelector('.slide-visual'));
      const copy = /** @type {HTMLElement | null} */ (slide.querySelector('.slide-copy'));
      const isActive = i === m.activeIndex;
      slide.classList.toggle('is-active', isActive);
      slide.inert = !isActive;

      if (isActive) {
        if (visual) {
          visual.style.opacity = m.visualOpacity.toFixed(3);
          visual.style.transform = `translate3d(${m.visualTranslateX.toFixed(1)}px, ${m.visualTranslateY.toFixed(1)}px, 0)`;
        }
        if (copy) {
          copy.style.opacity = m.copyOpacity.toFixed(3);
          copy.style.transform = `translate3d(0, ${m.copyTranslateY.toFixed(1)}px, 0)`;
        }
      } else {
        if (visual) {
          visual.style.opacity = '0';
          visual.style.transform = '';
        }
        if (copy) {
          copy.style.opacity = '0';
          copy.style.transform = '';
        }
      }
    }

    if (!isModalBlocking() && m.catOpacity > 0.02) {
      stringSvg.setAttribute('viewBox', `0 0 ${stageW} ${stageH}`);
      stringPath.setAttribute('d', m.pathD);
      stringPath.style.opacity = m.stringOpacity.toFixed(3);

      root.classList.add('is-visible');
      root.style.opacity = m.catOpacity.toFixed(3);

      const ySize = isMob ? 30 : 38;
      const yDeg = (m.yarnRotRad * 180) / Math.PI;
      yarnWrap.style.transform = `translate3d(${(m.yarnX - ySize / 2).toFixed(1)}px, ${(m.yarnY - ySize / 2).toFixed(1)}px, 0) rotate(${yDeg.toFixed(1)}deg)`;

      const cW = isMob ? 54 : 66;
      const cH = isMob ? 46 : 58;
      stridePhase += smoothSpeed * dt * 16;
      const bounce = -Math.abs(Math.sin(stridePhase)) * m.tension * (isMob ? 3 : 4.5);
      const lean = m.tension * (isMob ? 4 : 6) * -m.dir;
      catWrap.style.transform = `translate3d(${(m.catX - cW / 2).toFixed(1)}px, ${(m.catY - cH + bounce).toFixed(1)}px, 0) scaleX(${-m.dir}) rotate(${lean.toFixed(1)}deg)`;

      const swing = Math.sin(stridePhase) * m.tension * 24;
      if (legFL) legFL.setAttribute('transform', `rotate(${swing.toFixed(1)} 40 37)`);
      if (legBR) legBR.setAttribute('transform', `rotate(${swing.toFixed(1)} 31 40)`);
      if (legFR) legFR.setAttribute('transform', `rotate(${(-swing).toFixed(1)} 47 35)`);
      if (legBL) legBL.setAttribute('transform', `rotate(${(-swing).toFixed(1)} 22 40)`);
      if (tailEl) {
        const wag = Math.sin(stridePhase * 0.8 + ts * 0.004) * (5 + m.tension * 10);
        tailEl.setAttribute('transform', `rotate(${wag.toFixed(1)} 17 37)`);
      }
    } else {
      hideCat();
    }

    return Math.abs(targetAt - currentAt) > 0.0012 || smoothSpeed > 0.015;
  }

  /** @param {number} ts */
  function tick(ts) {
    rafId = null;
    if (document.hidden || !staged) {
      hideCat();
      return;
    }
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    const keepGoing = renderFrame(dt, ts, false);
    if (keepGoing) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      lastTs = 0;
      smoothSpeed = 0;
      if (legFL) legFL.setAttribute('transform', 'rotate(0 40 37)');
      if (legBR) legBR.setAttribute('transform', 'rotate(0 31 40)');
      if (legFR) legFR.setAttribute('transform', 'rotate(0 47 35)');
      if (legBL) legBL.setAttribute('transform', 'rotate(0 22 40)');
      if (tailEl) tailEl.setAttribute('transform', 'rotate(0 17 37)');
    }
  }

  function schedule() {
    if (rafId !== null || document.hidden || !staged) return;
    rafId = window.requestAnimationFrame(tick);
  }

  /** @param {{ resetToFirst?: boolean }} [opts] */
  function refresh(opts = {}) {
    syncStagedMode();
    if (!staged) return;
    const visible = getVisibleSlides();
    lastReportedIdx = -1;
    lastReportedTotal = -1;

    if (opts.resetToFirst && visible.length > 0) {
      const rect = tourEl.getBoundingClientRect();
      const stageH = stageEl.clientHeight || window.innerHeight || 720;
      if (rect.top < stageH * 0.5 && rect.bottom > 0) {
        const top = getScrollTopForSlide(0);
        window.scrollTo({ top, behavior: 'auto' });
      }
      currentAt = null;
    }
    renderFrame(0.016, performance.now(), true);
    schedule();
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => refresh(), { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule();
  });

  const mo = new MutationObserver(schedule);
  const caseEl = document.getElementById('case-backdrop');
  if (caseEl) mo.observe(caseEl, { attributes: true, attributeFilter: ['hidden'] });
  mo.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });

  syncStagedMode();
  if (staged) {
    renderFrame(0.016, performance.now(), true);
    schedule();
  }

  return {
    refresh,
    scrollToSlide,
    isStaged: () => staged,
  };
}
