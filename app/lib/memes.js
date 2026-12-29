// Bộ sticker meme mèo, thông báo mèo (popover="manual") và các easter eggs dùng chung toàn site.
// Lưu ý: không truy cập window/document ở top-level để Node test có thể import trực tiếp.

import { burstStars } from './fx.js';

export const MEMES = Object.freeze({
  thumbUp: '/assets/memes/thumb-up.webp',
  slay: '/assets/memes/slay.webp',
  pointing: '/assets/memes/pointing.webp',
  judging: '/assets/memes/judging.webp',
  metal: '/assets/memes/metal.webp',
  chubby: '/assets/memes/chubby.webp',
  hardworking: '/assets/memes/hardworking.webp',
  cool: '/assets/memes/cool.webp',
  questioning: '/assets/memes/questioning.webp',
});

/** @typedef {keyof typeof MEMES} MemeKey */

const EGG_STORAGE_KEY = 'pd_meme_eggs_v1';
const CORE_EGG_IDS = new Set([
  'empty-click',
  'mascot',
  'static-tag',
  'logo-tap',
  'avatar-tap',
  'footer-note',
  'disabled-btn',
  'secret-code',
]);
const TOTAL_EGGS = CORE_EGG_IDS.size;

const INTERACTIVE_SEL =
  'a, button, input, select, textarea, label, summary, canvas, table, [role="button"], .game-card, .game-stage, .game-modal, .case-modal, dialog, .meme-toast';
const HARDWARE_TAG_RE = /ESP32|Arduino|STM32|PCB|EasyEDA|Logisim|ALU|ROM|I2C|Keypad/i;
const KONAMI_SEQ = [
  'arrowup',
  'arrowup',
  'arrowdown',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'arrowleft',
  'arrowright',
  'b',
  'a',
];

/**
 * Tạo chuỗi HTML ảnh sticker mèo an toàn (chỉ lấy URL nội bộ từ MEMES).
 * @param {string} key
 * @param {string} [cls]
 * @param {number} [size]
 */
export function memeImgHtml(key, cls = 'meme-ico', size = 32) {
  const src = Object.hasOwn(MEMES, key) ? MEMES[/** @type {MemeKey} */ (key)] : MEMES.chubby;
  const safeSize = Number.isFinite(size) && size > 0 ? Math.round(size) : 32;
  return `<img class="${cls}" src="${src}" alt="" aria-hidden="true" width="${safeSize}" height="${safeSize}" decoding="async" loading="lazy">`;
}

/** @returns {Set<string>} */
function readFoundEggs() {
  try {
    const raw = window.sessionStorage.getItem(EGG_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

/** @param {string} eggId */
function recordEgg(eggId) {
  if (!eggId) return countCoreEggs(readFoundEggs());
  const found = readFoundEggs();
  const prevCount = countCoreEggs(found);
  found.add(eggId);
  try {
    window.sessionStorage.setItem(EGG_STORAGE_KEY, JSON.stringify(Array.from(found)));
  } catch {
    /* bỏ qua khi trình duyệt chặn sessionStorage */
  }
  const nextCount = countCoreEggs(found);
  if (prevCount < TOTAL_EGGS && nextCount === TOTAL_EGGS) {
    burstStars({ count: 28 });
  }
  return nextCount;
}

/** @param {Set<string>} found */
function countCoreEggs(found) {
  let count = 0;
  for (const id of CORE_EGG_IDS) {
    if (found.has(id)) count += 1;
  }
  return count;
}

function hasBlockingModalOpen() {
  if (document.querySelector('dialog[open]')) return true;
  const caseBg = document.getElementById('case-backdrop');
  if (caseBg && !caseBg.hidden) return true;
  const gameBg = document.getElementById('game-modal-backdrop');
  if (gameBg && !gameBg.hidden) return true;
  return false;
}

/** @returns {HTMLElement} */
function ensureLiveRegion() {
  let live = document.getElementById('pd-meme-live');
  if (!live) {
    live = document.createElement('div');
    live.id = 'pd-meme-live';
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    document.body.appendChild(live);
  }
  return live;
}

/** @param {string} message */
function announceText(message) {
  const docAny = /** @type {any} */ (document);
  if (typeof docAny.ariaNotify === 'function') {
    try {
      docAny.ariaNotify(message);
      return;
    } catch {
      /* fallback sang live region */
    }
  }
  const live = ensureLiveRegion();
  live.textContent = '';
  requestAnimationFrame(() => {
    live.textContent = message;
  });
}

let toastEl = /** @type {HTMLElement | null} */ (null);
let toastImg = /** @type {HTMLImageElement | null} */ (null);
let toastTitle = /** @type {HTMLElement | null} */ (null);
let toastText = /** @type {HTMLElement | null} */ (null);
let toastTimer = /** @type {number | null} */ (null);
let toastRemaining = 0;
let toastStartedAt = 0;
let toastPaused = false;
let toastLastFocus = /** @type {HTMLElement | null} */ (null);
let supportsPopoverApi = false;

function clearToastTimer() {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
}

function hideMemeToast(restoreFocus = false) {
  if (!toastEl) return;
  clearToastTimer();
  const focusInside = toastEl.contains(document.activeElement);
  toastPaused = false;
  toastRemaining = 0;
  toastEl.classList.remove('is-open');
  if (supportsPopoverApi) {
    try {
      if (toastEl.matches(':popover-open')) {
        /** @type {any} */ (toastEl).hidePopover();
      }
    } catch {
      /* bỏ qua nếu popover đã đóng */
    }
  }
  if (restoreFocus && focusInside && toastLastFocus && document.contains(toastLastFocus)) {
    try {
      toastLastFocus.focus({ preventScroll: true });
    } catch {
      /* bỏ qua */
    }
  }
  toastLastFocus = null;
}

function startToastTimer(ms) {
  clearToastTimer();
  toastRemaining = Math.max(0, ms);
  if (toastRemaining <= 0) return;
  toastStartedAt = Date.now();
  toastTimer = window.setTimeout(() => {
    if (toastEl && toastEl.contains(document.activeElement)) {
      toastPaused = true;
      toastRemaining = 1200;
      return;
    }
    hideMemeToast(false);
  }, toastRemaining);
}

function pauseToastTimer() {
  if (toastPaused || toastTimer === null) return;
  toastPaused = true;
  const elapsed = Date.now() - toastStartedAt;
  toastRemaining = Math.max(900, toastRemaining - elapsed);
  clearToastTimer();
}

function resumeToastTimer() {
  if (!toastPaused || !toastEl) return;
  const isOpen = supportsPopoverApi
    ? toastEl.matches(':popover-open')
    : toastEl.classList.contains('is-open');
  if (!isOpen) return;
  if (toastEl.matches(':hover') || toastEl.contains(document.activeElement)) return;
  toastPaused = false;
  startToastTimer(toastRemaining || 1800);
}

function ensureMemeToast() {
  if (toastEl && document.contains(toastEl)) return toastEl;
  ensureLiveRegion();

  const el = document.createElement('div');
  el.id = 'pd-meme-toast';
  el.className = 'meme-toast';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Thông báo mèo');
  el.dataset.tone = 'accent';

  supportsPopoverApi = typeof (/** @type {any} */ (el).showPopover) === 'function';
  if (supportsPopoverApi) {
    el.setAttribute('popover', 'manual');
  }

  const img = document.createElement('img');
  img.className = 'meme-toast-img';
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  img.width = 56;
  img.height = 56;
  img.decoding = 'async';

  const body = document.createElement('div');
  body.className = 'meme-toast-body';

  const titleEl = document.createElement('p');
  titleEl.className = 'meme-toast-title';

  const textEl = document.createElement('p');
  textEl.className = 'meme-toast-text';

  body.append(titleEl, textEl);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'meme-toast-close';
  closeBtn.setAttribute('aria-label', 'Đóng thông báo');
  const closeIcon = document.createElement('span');
  closeIcon.className = 'mi mi-close';
  closeIcon.setAttribute('aria-hidden', 'true');
  closeBtn.appendChild(closeIcon);

  closeBtn.addEventListener('click', () => {
    hideMemeToast(true);
  });

  el.addEventListener('pointerenter', pauseToastTimer);
  el.addEventListener('pointerleave', resumeToastTimer);
  el.addEventListener('focusin', pauseToastTimer);
  el.addEventListener('focusout', () => {
    window.setTimeout(resumeToastTimer, 0);
  });

  el.append(img, body, closeBtn);
  document.body.appendChild(el);

  toastEl = el;
  toastImg = img;
  toastTitle = titleEl;
  toastText = textEl;
  return el;
}

/**
 * Hiển thị thông báo mèo ở góc màn hình (không cướp focus).
 * @param {{
 *   meme?: MemeKey,
 *   title: string,
 *   text: string,
 *   tone?: 'accent' | 'mint' | 'sky' | 'gold' | 'rose',
 *   duration?: number,
 *   eggId?: string,
 *   allowInModal?: boolean,
 * }} opts
 */
export function showMemeToast({
  meme = 'chubby',
  title,
  text,
  tone = 'accent',
  duration = 3600,
  eggId,
  allowInModal = false,
}) {
  if (typeof document === 'undefined') return;
  if (!allowInModal && hasBlockingModalOpen()) return;
  if (eggId) recordEgg(eggId);

  const el = ensureMemeToast();
  if (!el.contains(document.activeElement)) {
    toastLastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  const safeTone = tone === 'mint' || tone === 'sky' || tone === 'gold' || tone === 'rose' ? tone : 'accent';
  el.dataset.tone = safeTone;
  if (toastImg) {
    const nextSrc = Object.hasOwn(MEMES, meme) ? MEMES[meme] : MEMES.chubby;
    if (toastImg.getAttribute('src') !== nextSrc) toastImg.src = nextSrc;
  }
  if (toastTitle) toastTitle.textContent = title;
  if (toastText) toastText.textContent = text;

  const isOpen = supportsPopoverApi ? el.matches(':popover-open') : el.classList.contains('is-open');
  if (!isOpen) {
    if (supportsPopoverApi) {
      try {
        /** @type {any} */ (el).showPopover();
      } catch {
        el.classList.add('is-open');
      }
    } else {
      el.classList.add('is-open');
    }
  }

  toastPaused = el.matches(':hover') || el.contains(document.activeElement);
  if (toastPaused) {
    clearToastTimer();
    toastRemaining = duration;
  } else {
    startToastTimer(duration);
  }

  announceText(`${title}. ${text}`);
}

/**
 * Kích hoạt hiệu ứng nảy ngắn trên sticker mèo (tôn trọng prefers-reduced-motion).
 * @param {Element} el
 */
function bounceEl(el) {
  if (!(el instanceof HTMLElement)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.remove('is-boing');
  void el.offsetWidth;
  el.classList.add('is-boing');
}

/**
 * Kiểm tra click chuột có rơi vào một button bị disabled bên trong container không.
 * @param {MouseEvent} e
 * @param {Element} container
 */
function hitDisabledButton(e, container) {
  if (e.target instanceof Element) {
    const direct = e.target.closest('button:disabled');
    if (direct && container.contains(direct)) return direct;
  }
  const disabledBtns = container.querySelectorAll('button:disabled');
  for (const btn of disabledBtns) {
    const r = btn.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      return btn;
    }
  }
  return null;
}

/**
 * Khởi tạo toàn bộ easter eggs meme mèo theo từng trang (idempotent).
 * @param {{ page: 'home' | '404' | 'games' | 'lab' | 'chitieu' | 'taisanvang' }} opts
 */
export function initMemeEasterEggs({ page }) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const winAny = /** @type {any} */ (window);
  if (winAny.__pdMemesInit) return;
  winAny.__pdMemesInit = true;

  ensureLiveRegion();

  // 1. Bấm nhầm khoảng trống (3 lần trong 1600ms) trên mọi trang
  const emptyReactions =
    /** @type {Array<{ meme: MemeKey, title: string, text: string, tone: 'accent' | 'mint' | 'sky' | 'gold' | 'rose' }>} */ ([
      {
        meme: 'pointing',
        title: 'Bắt quả tang!',
        text: 'Chỗ này không có nút đâu nha.',
        tone: 'accent',
      },
      {
        meme: 'questioning',
        title: 'Ủa gì vậy?',
        text: 'Bấm khoảng trống nhiều thế bạn ơi?',
        tone: 'sky',
      },
      {
        meme: 'judging',
        title: 'Vẫn bấm tiếp à...',
        text: 'Đứng hình nhìn bạn luôn đó.',
        tone: 'rose',
      },
      {
        meme: 'chubby',
        title: 'Thôi nghỉ tay',
        text: 'Ngồi chill ngắm bầu trời sao với tui đi.',
        tone: 'mint',
      },
    ]);
  let emptyCount = 0;
  let emptyLastAt = 0;
  let emptyIdx = 0;
  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target || target.closest(INTERACTIVE_SEL) || target.closest('.tags span')) return;
    if (target.closest('.mascot, .hero-image-wrapper, .main-footer p, .field.computed, .game-modal-icon')) {
      return;
    }
    const now = Date.now();
    if (now - emptyLastAt > 1600) emptyCount = 0;
    emptyLastAt = now;
    emptyCount += 1;
    if (emptyCount >= 3) {
      emptyCount = 0;
      const r = emptyReactions[emptyIdx % emptyReactions.length];
      emptyIdx += 1;
      showMemeToast({ ...r, eggId: 'empty-click' });
    }
  });

  // 2. Bấm vào linh vật .mascot (trang chủ, 404, màn hình đăng nhập)
  const mascotSeq =
    page === '404'
      ? /** @type {Array<{ meme: MemeKey, title: string, text: string, tone: 'accent' | 'mint' | 'sky' | 'gold' | 'rose' }>} */ ([
          {
            meme: 'pointing',
            title: 'Lạc đường rồi!',
            text: 'Chắc bạn gõ nhầm URL, bấm "Về trang chủ" nha.',
            tone: 'accent',
          },
          {
            meme: 'judging',
            title: 'Chỗ này trống trơn',
            text: 'Ở đây chỉ có tui với bầu trời sao thôi.',
            tone: 'rose',
          },
          {
            meme: 'chubby',
            title: 'Ngồi nghỉ chút đi',
            text: 'Lạc xíu không sao, vào góc trò chơi giải trí nè.',
            tone: 'mint',
          },
          {
            meme: 'slay',
            title: 'Vẫn cứ là ngầu',
            text: 'Trang 404 cũng phải có thần thái chứ.',
            tone: 'gold',
          },
          {
            meme: 'questioning',
            title: 'Hỏi thiệt nè',
            text: 'Bạn định tìm kho báu gì ở đường dẫn này vậy?',
            tone: 'sky',
          },
        ])
      : /** @type {Array<{ meme: MemeKey, title: string, text: string, tone: 'accent' | 'mint' | 'sky' | 'gold' | 'rose' }>} */ ([
          {
            meme: 'cool',
            title: 'Ê, chào nha!',
            text: 'Bấm tui là có chuyện gì vui hả?',
            tone: 'accent',
          },
          {
            meme: 'slay',
            title: 'Bình tĩnh uống trà',
            text: 'Chủ web lúc nào cũng sẵn sàng trao đổi dự án.',
            tone: 'gold',
          },
          {
            meme: 'thumbUp',
            title: 'Duyệt luôn!',
            text: '10 điểm vì đã phát hiện ra linh vật bí mật.',
            tone: 'mint',
          },
          {
            meme: 'metal',
            title: 'Quẩy lên nào!',
            text: 'Nhấn liên tục là coi chừng tui đổi mood đó.',
            tone: 'sky',
          },
          {
            meme: 'judging',
            title: 'Hơi nhiều rồi đó',
            text: 'Bấm nhẹ tay thôi kẻo trầy kính tui nha.',
            tone: 'rose',
          },
        ]);

  const mascots = document.querySelectorAll('.mascot');
  let mascotIdx = 0;
  mascots.forEach((img) => {
    img.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = mascotSeq[mascotIdx % mascotSeq.length];
      mascotIdx += 1;
      if (img instanceof HTMLImageElement) {
        img.src = MEMES[item.meme];
        img.classList.add('mascot-meme');
      }
      bounceEl(img);
      showMemeToast({ ...item, eggId: 'mascot' });
    });
  });

  // 3. Bấm nhầm vào thẻ tag tĩnh (.tags span) trên trang chủ
  if (page === 'home') {
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const tag = target.closest('.project-card .tags span, .skill-row .tags span');
      if (!tag) return;
      const label = (tag.textContent || '').trim();
      if (HARDWARE_TAG_RE.test(label)) {
        showMemeToast({
          meme: 'hardworking',
          title: 'Chỉ để ngắm thôi!',
          text: 'Chủ web đang hàn mạch sml, tag này không bấm được đâu.',
          tone: 'gold',
          eggId: 'static-tag',
        });
      } else {
        showMemeToast({
          meme: 'pointing',
          title: 'Nhầm chỗ rồi!',
          text: 'Đây là nhãn tĩnh — nút lọc dự án ở góc trên bên phải kìa.',
          tone: 'accent',
          eggId: 'static-tag',
        });
      }
    });

    // 4. Bấm logo đầu trang liên tục khi đang ở đầu trang
    const logo = document.querySelector('header .logo');
    let logoClicks = 0;
    let logoLastAt = 0;
    if (logo) {
      logo.addEventListener('click', () => {
        if (window.scrollY >= 40) {
          logoClicks = 0;
          return;
        }
        const now = Date.now();
        if (now - logoLastAt > 2500) logoClicks = 0;
        logoLastAt = now;
        logoClicks += 1;
        if (logoClicks === 3) {
          showMemeToast({
            meme: 'cool',
            title: 'Ngầu chưa?',
            text: 'Đang ở đầu trang rồi, bấm logo hoài tui ngại á.',
            tone: 'sky',
            eggId: 'logo-tap',
          });
        } else if (logoClicks >= 5) {
          logoClicks = 0;
          showMemeToast({
            meme: 'metal',
            title: 'Bật chế độ Mèo Rock!',
            text: 'Bạn kiên trì thật sự đó.',
            tone: 'accent',
            eggId: 'logo-tap',
          });
        }
      });
    }

    // 5. Bấm 3× vào ảnh chân dung
    const avatarWrap = document.querySelector('.hero-image-wrapper');
    let avatarClicks = 0;
    let avatarLastAt = 0;
    let avatarAlt = false;
    if (avatarWrap) {
      avatarWrap.addEventListener('click', () => {
        const now = Date.now();
        if (now - avatarLastAt > 2000) avatarClicks = 0;
        avatarLastAt = now;
        avatarClicks += 1;
        if (avatarClicks >= 3) {
          avatarClicks = 0;
          if (!avatarAlt) {
            avatarAlt = true;
            showMemeToast({
              meme: 'thumbUp',
              title: '10 điểm tinh mắt!',
              text: 'Cảm ơn bạn đã ghé xem portfolio của Đức.',
              tone: 'mint',
              eggId: 'avatar-tap',
            });
          } else {
            avatarAlt = false;
            showMemeToast({
              meme: 'cool',
              title: 'Ngại quá đi',
              text: 'Nhìn kỹ quá rồi đó nha.',
              tone: 'sky',
              eggId: 'avatar-tap',
            });
          }
        }
      });
    }
  }

  // 6. Bấm vào dòng bản quyền ở chân trang (trang chủ & 404)
  if (page === 'home' || page === '404') {
    const footerP = document.querySelector('.main-footer p');
    if (footerP) {
      footerP.addEventListener('click', () => {
        showMemeToast({
          meme: 'slay',
          title: 'Canh server bằng cà phê',
          text: 'Web viết tay 100% HTML/CSS/JS thuần, không framework nặng.',
          tone: 'gold',
          eggId: 'footer-note',
        });
      });
    }
  }

  // 7. Bấm nhầm ô tự tính chỉ đọc trên /chitieu/ và /taisanvang/
  if (page === 'chitieu' || page === 'taisanvang') {
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target || !target.closest('.field.computed')) return;
      showMemeToast({
        meme: 'pointing',
        title: 'Ô này tự tính nha!',
        text: 'Bạn chỉ cần nhập số bên cạnh, khỏi gõ vào đây đâu.',
        tone: 'sky',
        eggId: 'computed-click',
      });
    });

    // 8a. Bấm nhầm vào nút bị vô hiệu hoá trong .picker / .step
    let disabledToggle = false;
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const container = target.closest('.picker, .step');
      if (!container) return;
      if (!hitDisabledButton(e, container)) return;
      disabledToggle = !disabledToggle;
      showMemeToast({
        meme: disabledToggle ? 'questioning' : 'judging',
        title: 'Hết đường đi tiếp rồi!',
        text: 'Tới mốc cuối rồi bạn ơi, chưa có dữ liệu tương lai đâu.',
        tone: 'gold',
        eggId: 'disabled-btn',
      });
    });
  }

  // 8b. Easter eggs riêng cho /games/
  if (page === 'games') {
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const actions = target.closest('.game-actions');
      if (!actions) return;
      const disabledBtn = hitDisabledButton(e, actions);
      if (disabledBtn && disabledBtn.id === 'btn-pause') {
        showMemeToast({
          meme: 'slay',
          title: 'Chưa chơi mà đòi tạm dừng?',
          text: 'Bắt đầu ván trước rồi mới nghỉ uống trà được nha.',
          tone: 'gold',
          eggId: 'disabled-btn',
          allowInModal: true,
        });
      }
    });

    // Bấm 3× vào biểu tượng tiêu đề trong cửa sổ game
    let iconClicks = 0;
    let iconLastAt = 0;
    document.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const iconBox = target ? target.closest('.game-modal-icon') : null;
      if (!iconBox) return;
      const now = Date.now();
      if (now - iconLastAt > 2000) iconClicks = 0;
      iconLastAt = now;
      iconClicks += 1;
      if (iconClicks >= 3) {
        iconClicks = 0;
        bounceEl(iconBox);
        showMemeToast({
          meme: 'metal',
          title: 'Lên tinh thần!',
          text: 'Tập trung hết tốc lực phá kỷ lục nào!',
          tone: 'mint',
          eggId: 'game-cheer',
          allowInModal: true,
        });
      }
    });
  }

  // 9. Chuỗi phím bí mật: meow / meo / mã Konami
  let textBuf = '';
  /** @type {string[]} */
  let keyBuf = [];
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target instanceof Element ? e.target.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const gameBg = document.getElementById('game-modal-backdrop');
    if (gameBg && !gameBg.hidden) return;

    const key = e.key.toLowerCase();
    keyBuf.push(key);
    if (keyBuf.length > KONAMI_SEQ.length) keyBuf.shift();
    const matchedKonami = keyBuf.length === KONAMI_SEQ.length && keyBuf.every((k, i) => k === KONAMI_SEQ[i]);

    let matchedWord = false;
    if (/^[a-z]$/.test(key)) {
      textBuf = (textBuf + key).slice(-4);
      if (textBuf.endsWith('meow') || textBuf.endsWith('meo')) {
        matchedWord = true;
        textBuf = '';
      }
    } else if (key.length === 1) {
      textBuf = '';
    }

    if (matchedKonami || matchedWord) {
      keyBuf = [];
      const count = recordEgg('secret-code');
      showMemeToast({
        meme: 'metal',
        title: 'Chế độ Mèo Rock!',
        text: `Bạn đã khám phá ${count}/${TOTAL_EGGS} bí mật mèo trên web này.`,
        tone: 'accent',
        duration: 4500,
      });
    }
  });
}
