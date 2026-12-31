// Trang chủ: điều hướng cuộn, lọc dự án, hộp thoại chi tiết dự án (Case Study) và hiệu ứng cuộn CSS/IntersectionObserver.

import { CASE_STUDIES } from './data/projects.js';
import { initCommandPalette } from './lib/cmdk.js';
import { initShootingStars, initSlidingPill } from './lib/fx.js';
import { initMemeEasterEggs } from './lib/memes.js';
import { initStagePullCat } from './lib/scroll-cat.js';

const reduceMotion = Boolean(
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
);

// 1. Vạch tiến độ cuộn + đánh dấu mục đang xem (giữ thanh điều hướng luôn hiển thị)
const progressEl = document.getElementById('scroll-progress');
const navTargets = /** @type {HTMLElement[]} */ (
  Array.from(document.querySelectorAll('.nav-item[data-section]'))
);
const observedSections = /** @type {HTMLElement[]} */ (
  navTargets.map((link) => document.getElementById(link.dataset.section || '')).filter(Boolean)
);

const navLinksEl = /** @type {HTMLElement | null} */ (document.querySelector('.nav-links'));
const navPill = initSlidingPill(navLinksEl, '.nav-item.active');

function updateScrollUI() {
  const currentScroll = window.scrollY;

  if (progressEl) {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = maxScroll > 0 ? Math.min(Math.max(currentScroll / maxScroll, 0), 1) : 0;
    progressEl.style.transform = `scaleX(${ratio})`;
  }

  const marker = currentScroll + window.innerHeight * 0.34;
  let activeId = observedSections[0] ? observedSections[0].id : 'about';
  for (let i = 0; i < observedSections.length; i++) {
    if (observedSections[i].offsetTop <= marker) activeId = observedSections[i].id;
  }
  for (const link of navTargets) {
    const isActive = link.dataset.section === activeId;
    link.classList.toggle('active', isActive);
    if (isActive) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  navPill.update();
}
window.addEventListener('scroll', updateScrollUI, { passive: true });
updateScrollUI();

// 2. Cuộn mượt có kiểm tra phần tử đích và tôn trọng "giảm chuyển động"
/** @type {{ refresh: (opts?: { resetToFirst?: boolean }) => void, scrollToSlide: (index: number) => void, isStaged: () => boolean }} */
let stageCat = {
  refresh: () => {},
  scrollToSlide: () => {},
  isStaged: () => false,
};

for (const anchor of document.querySelectorAll('a[href^="#"]')) {
  anchor.addEventListener('click', (e) => {
    const id = anchor.getAttribute('href');
    if (!id || id === '#') return;
    if (id === '#projects' && stageCat.isStaged()) {
      e.preventDefault();
      stageCat.scrollToSlide(0);
      return;
    }
    const target = document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  });
}

// 3. Lọc dự án theo lĩnh vực + đồng bộ bộ đếm và hàng chấm điều hướng slide
const stageEl = document.getElementById('projects');
const stageCounter = document.getElementById('stage-counter');
const stageDots = document.getElementById('stage-dots');
const filterButtons = /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.filter-btn'));
const projectsGrid = document.getElementById('projects-grid');
const projectCards = /** @type {NodeListOf<HTMLElement>} */ (
  document.querySelectorAll('#projects-grid .project-card')
);

/**
 * @param {number} activeIdx
 * @param {number} total
 */
function syncStageHud(activeIdx, total) {
  const safeTotal = Math.max(0, total);
  const safeIdx = safeTotal > 0 ? Math.min(Math.max(activeIdx, 0), safeTotal - 1) : 0;
  if (stageCounter) {
    const curStr = String(safeTotal > 0 ? safeIdx + 1 : 0).padStart(2, '0');
    const totStr = String(safeTotal).padStart(2, '0');
    stageCounter.textContent = `${curStr} / ${totStr}`;
  }
  if (!stageDots) return;
  const visible = Array.from(projectCards).filter((card) => !card.hidden);
  if (stageDots.childElementCount !== visible.length) {
    stageDots.textContent = '';
    visible.forEach((card, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-dot';
      btn.setAttribute('role', 'tab');
      const title = card.dataset.slideTitle || `Dự án ${idx + 1}`;
      btn.setAttribute('aria-label', `Chuyển tới slide ${idx + 1}: ${title}`);
      btn.setAttribute('aria-selected', String(idx === safeIdx));
      btn.addEventListener('click', () => {
        stageCat.scrollToSlide(idx);
      });
      stageDots.appendChild(btn);
    });
  } else {
    Array.from(stageDots.children).forEach((btn, idx) => {
      btn.setAttribute('aria-selected', String(idx === safeIdx));
    });
  }
}

for (const btn of filterButtons) {
  btn.addEventListener('click', () => {
    const cat = btn.dataset.filter;
    for (const b of filterButtons) b.setAttribute('aria-pressed', String(b === btn));
    if (projectsGrid) projectsGrid.classList.toggle('filter-hardware', cat === 'hardware');
    /** @type {HTMLElement[]} */
    const visible = [];
    for (const card of projectCards) {
      const match = cat === 'all' || card.dataset.cat === cat;
      card.hidden = !match;
      if (!match) {
        card.classList.remove('is-active');
        card.inert = false;
        card.style.transform = '';
        const visual = /** @type {HTMLElement | null} */ (card.querySelector('.slide-visual'));
        const copy = /** @type {HTMLElement | null} */ (card.querySelector('.slide-copy'));
        if (visual) {
          visual.style.transform = '';
          visual.style.opacity = '';
        }
        if (copy) {
          copy.style.transform = '';
          copy.style.opacity = '';
        }
      }
      if (match) {
        card.classList.add('is-revealed');
        visible.push(card);
      }
    }
    syncStageHud(0, visible.length);
    stageCat.refresh({ resetToFirst: true });
    if (!reduceMotion && !stageCat.isStaged()) {
      visible.forEach((card, idx) => {
        if (typeof card.animate === 'function') {
          card.animate(
            [
              { opacity: 0, translate: '0 14px' },
              { opacity: 1, translate: '0 0' },
            ],
            { duration: 280, delay: idx * 40, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
          );
        }
      });
    }
  });
}

// 4. Hộp thoại chi tiết dự án (Case Study)
const backdrop = document.getElementById('case-backdrop');
const modal = document.getElementById('case-modal');
const caseIcon = document.getElementById('case-icon');
const caseCat = document.getElementById('case-cat');
const caseTitle = document.getElementById('case-title');
const caseImg = /** @type {HTMLImageElement | null} */ (document.getElementById('case-img'));
const caseSummary = document.getElementById('case-summary');
const caseProblem = document.getElementById('case-problem');
const caseHighlights = document.getElementById('case-highlights');
const caseSpecs = document.getElementById('case-specs');
const caseTags = document.getElementById('case-tags');
const caseLink = /** @type {HTMLAnchorElement | null} */ (document.getElementById('case-link'));
const caseLinkLabel = document.getElementById('case-link-label');
const caseLinkIcon = document.getElementById('case-link-icon');
const caseCloseBtns = document.querySelectorAll('[data-case-close]');
/** @type {HTMLElement | null} */
let lastTrigger = null;
let backdropDown = false;

function isCaseOpen() {
  return Boolean(backdrop && !backdrop.hidden);
}

/** @returns {HTMLElement[]} */
function getModalFocusables() {
  if (!modal) return [];
  return /** @type {HTMLElement[]} */ (
    Array.from(modal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
  ).filter((el) => el.offsetParent !== null);
}

/** @param {string} id @param {HTMLElement | null} triggerEl */
function openCase(id, triggerEl) {
  const data = CASE_STUDIES[id];
  if (!data || !backdrop || !modal) return;
  lastTrigger = triggerEl || (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  modal.dataset.tone = data.tone || 'accent';
  if (caseIcon) caseIcon.className = `mi ${data.icon}`;
  if (caseCat) caseCat.textContent = data.cat;
  if (caseTitle) caseTitle.textContent = data.title;
  if (caseImg) {
    if (caseImg.getAttribute('src') !== data.image) {
      caseImg.removeAttribute('src');
    }
    caseImg.alt = data.imageAlt;
    caseImg.src = data.image;
  }
  if (caseSummary) caseSummary.textContent = data.summary;
  if (caseProblem) caseProblem.textContent = data.problem;

  if (caseHighlights) {
    caseHighlights.textContent = '';
    for (const item of data.highlights) {
      const li = document.createElement('li');
      li.textContent = item;
      caseHighlights.appendChild(li);
    }
  }

  if (caseSpecs) {
    caseSpecs.textContent = '';
    for (const pair of data.specs) {
      const row = document.createElement('div');
      row.className = 'spec-item';
      const dt = document.createElement('dt');
      dt.textContent = pair[0];
      const dd = document.createElement('dd');
      dd.textContent = pair[1];
      row.appendChild(dt);
      row.appendChild(dd);
      caseSpecs.appendChild(row);
    }
  }

  if (caseTags) {
    caseTags.textContent = '';
    for (const t of data.tags) {
      const span = document.createElement('span');
      span.textContent = t;
      caseTags.appendChild(span);
    }
  }

  if (caseLink) caseLink.href = data.link;
  if (caseLinkLabel) caseLinkLabel.textContent = data.linkLabel;
  if (caseLinkIcon) caseLinkIcon.className = `mi ${data.linkIcon}`;

  backdrop.hidden = false;
  document.body.classList.add('body-locked');
  modal.scrollTop = 0;
  modal.focus({ preventScroll: true });
}

function closeCase() {
  if (!isCaseOpen()) return;
  backdrop.hidden = true;
  document.body.classList.remove('body-locked');
  if (lastTrigger && document.contains(lastTrigger)) {
    lastTrigger.focus({ preventScroll: true });
  }
  lastTrigger = null;
}

if (projectsGrid) {
  projectsGrid.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const btn = target ? target.closest('.btn-detail[data-project]') : null;
    if (!(btn instanceof HTMLElement)) return;
    openCase(btn.getAttribute('data-project') || '', btn);
  });
}

caseCloseBtns.forEach((btn) => {
  btn.addEventListener('click', closeCase);
});

if (backdrop) {
  backdrop.addEventListener('pointerdown', (e) => {
    backdropDown = e.target === backdrop;
  });
  backdrop.addEventListener('click', (e) => {
    if (backdropDown && e.target === backdrop) closeCase();
    backdropDown = false;
  });
}

window.addEventListener('keydown', (e) => {
  if (!isCaseOpen()) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeCase();
    return;
  }
  if (e.key === 'Tab') {
    const focusables = getModalFocusables();
    if (!focusables.length) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (
      e.shiftKey &&
      (document.activeElement === first ||
        document.activeElement === modal ||
        !modal.contains(document.activeElement))
    ) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  }
});

// 5. Hiệu ứng lộ diện mượt khi cuộn bằng IntersectionObserver gốc (không nạp thư viện nặng)
if (!reduceMotion && 'IntersectionObserver' in window) {
  const vh = window.innerHeight || 800;
  const revealTargets = Array.from(document.querySelectorAll('.slide-left, .slide-right, .slide-up')).filter(
    (el) => !el.matches('.project-slide, .project-card') && el.getBoundingClientRect().top > vh,
  );

  if (revealTargets.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px', threshold: 0.01 },
    );

    revealTargets.forEach((el) => {
      el.classList.add('reveal-ready');
      observer.observe(el);
    });

    const revealRemainingAtBottom = () => {
      if (window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 24) return;
      revealTargets.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          el.classList.add('is-revealed');
          observer.unobserve(el);
        }
      });
      window.removeEventListener('scroll', revealRemainingAtBottom);
    };
    window.addEventListener('scroll', revealRemainingAtBottom, { passive: true });
  }
}

// 6. Kích hoạt easter eggs meme mèo, bảng lệnh nhanh, sao băng 2D và sân khấu slide 16:9 mèo kéo dây len
initMemeEasterEggs({ page: 'home' });
initCommandPalette({
  onOpenProject(projectId) {
    openCase(projectId, null);
  },
});
initShootingStars();
syncStageHud(0, projectCards.length);
stageCat = initStagePullCat(stageEl, {
  onActiveChange({ index, total }) {
    syncStageHud(index, total);
  },
});

const initialProject = new URLSearchParams(window.location.search).get('project');
if (initialProject && Object.hasOwn(CASE_STUDIES, initialProject)) {
  openCase(initialProject, null);
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('project');
  window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
}
