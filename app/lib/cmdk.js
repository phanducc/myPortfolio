// Thanh lệnh nhanh (Ctrl/Cmd + K & nút mở trên di động) dùng thẻ <dialog> gốc chuẩn WCAG 2.1 AA.
// Không truy cập window/document ở top-level để an toàn khi nạp trong môi trường Node.

import { CASE_STUDIES } from '../data/projects.js';
import { CATALOG } from '../games/catalog.js';
import { showMemeToast } from './memes.js';

const EGG_STORAGE_KEY = 'pd_meme_eggs_v1';
const TOTAL_EGGS = 8;

/**
 * Chuẩn hoá chuỗi tiếng Việt không dấu để tìm kiếm nhanh.
 * @param {string} value
 */
function normalizeVi(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function readEggCount() {
  try {
    const raw = window.sessionStorage.getItem(EGG_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')).size : 0;
  } catch {
    return 0;
  }
}

/**
 * @typedef {{
 *   id: string,
 *   group: string,
 *   title: string,
 *   subtitle: string,
 *   icon: string,
 *   keywords?: string,
 *   run: () => void,
 * }} CmdkEntry
 */

/** @type {HTMLDialogElement | null} */
let activeDialog = null;
/** @type {((projectId: string) => void) | null} */
let projectOpener = null;
/** @type {HTMLElement | null} */
let lastTrigger = null;

/**
 * @param {string} path
 */
function goTo(path) {
  window.location.href = path;
}

/**
 * @returns {CmdkEntry[]}
 */
function buildEntries() {
  const path = window.location.pathname || '/';
  const isHome = path === '/' || path === '/index.html';
  const isGames = path.startsWith('/games');
  const isFinance = path.startsWith('/chitieu') || path.startsWith('/taisanvang');

  /** @type {CmdkEntry[]} */
  const list = [
    {
      id: 'nav-home',
      group: 'Điều hướng',
      title: 'Trang chủ',
      subtitle: 'Giới thiệu, dự án và kỹ năng',
      icon: 'mi-arrow-back',
      keywords: 'home trang chu portfolio',
      run: () => goTo('/'),
    },
    {
      id: 'nav-games',
      group: 'Điều hướng',
      title: 'Góc trò chơi',
      subtitle: '8 mini-game HTML5 Canvas chạy trên trình duyệt',
      icon: 'mi-games',
      keywords: 'game tro choi arcade canvas',
      run: () => goTo('/games/'),
    },
    {
      id: 'nav-lab',
      group: 'Điều hướng',
      title: 'Góc công cụ Điện tử',
      subtitle: 'Mã màu điện trở, điện trở LED, cầu chia áp',
      icon: 'mi-bolt',
      keywords: 'lab cong cu dien tu resistor led dien tro chia ap mach',
      run: () => goTo('/lab/'),
    },
    {
      id: 'nav-chitieu',
      group: 'Điều hướng',
      title: 'Sổ chi tiêu',
      subtitle: 'Theo dõi thu chi theo ngày và tiền tiết kiệm',
      icon: 'mi-arrow-forward',
      keywords: 'chi tieu ngan sach thu chi tai chinh budget',
      run: () => goTo('/chitieu/'),
    },
    {
      id: 'nav-gold',
      group: 'Điều hướng',
      title: 'Tài sản vàng',
      subtitle: 'Theo dõi vàng nhẫn SJC và tính lãi lỗ',
      icon: 'mi-arrow-forward',
      keywords: 'vang sjc tai san gold dau tu',
      run: () => goTo('/taisanvang/'),
    },
  ];

  for (const [id, item] of Object.entries(CASE_STUDIES)) {
    list.push({
      id: `proj-${id}`,
      group: 'Dự án',
      title: item.title,
      subtitle: item.cat,
      icon: 'mi-info',
      keywords: `${item.tags.join(' ')} ${item.summary}`,
      run: () => {
        if (isHome && projectOpener) {
          projectOpener(id);
        } else {
          goTo(`/?project=${encodeURIComponent(id)}`);
        }
      },
    });
  }

  for (const g of CATALOG) {
    list.push({
      id: `game-${g.id}`,
      group: 'Trò chơi',
      title: g.title,
      subtitle: g.subtitle,
      icon: 'mi-games',
      keywords: `game ${g.id} ${g.title}`,
      run: () => {
        if (isGames) {
          window.location.hash = g.hash;
        } else {
          goTo(`/games/${g.hash}`);
        }
      },
    });
  }

  if (isFinance && document.body.classList.contains('authed')) {
    const privacyOn = document.body.classList.contains('privacy-on');
    list.push({
      id: 'util-privacy',
      group: 'Tiện ích',
      title: privacyOn ? 'Hiện lại số tiền' : 'Che số riêng tư',
      subtitle: privacyOn ? 'Tắt làm mờ số liệu tài chính' : 'Làm mờ nhanh số tiền và biểu đồ',
      icon: privacyOn ? 'mi-visibility' : 'mi-visibility-off',
      keywords: 'privacy an so che so rieng tu bao mat',
      run: () => {
        const btn = document.getElementById('privacy-toggle');
        if (btn instanceof HTMLButtonElement) btn.click();
      },
    });
  }

  list.push(
    {
      id: 'util-email',
      group: 'Tiện ích',
      title: 'Sao chép email liên hệ',
      subtitle: 'phanduc.2915@gmail.com',
      icon: 'mi-info',
      keywords: 'email copy lien he contact gmail',
      run: () => {
        const email = 'phanduc.2915@gmail.com';
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard
            .writeText(email)
            .then(() => {
              showMemeToast({
                meme: 'thumbUp',
                title: 'Đã sao chép email',
                text: email,
                tone: 'mint',
                allowInModal: true,
              });
            })
            .catch(() => {
              showMemeToast({
                meme: 'pointing',
                title: 'Email liên hệ',
                text: email,
                tone: 'sky',
                allowInModal: true,
              });
            });
        } else {
          showMemeToast({
            meme: 'pointing',
            title: 'Email liên hệ',
            text: email,
            tone: 'sky',
            allowInModal: true,
          });
        }
      },
    },
    {
      id: 'util-eggs',
      group: 'Tiện ích',
      title: 'Xem tiến độ bí mật',
      subtitle: `${Math.min(readEggCount(), TOTAL_EGGS)}/${TOTAL_EGGS} easter egg đã tìm thấy`,
      icon: 'mi-search',
      keywords: 'bi mat easter egg meme meo suu tap',
      run: () => {
        const count = Math.min(readEggCount(), TOTAL_EGGS);
        showMemeToast({
          meme: count >= TOTAL_EGGS ? 'cool' : 'questioning',
          title: `Bộ sưu tập bí mật: ${count}/${TOTAL_EGGS}`,
          text:
            count >= TOTAL_EGGS
              ? 'Bạn đã khám phá trọn bộ bí mật của trang!'
              : 'Thử nhấn vào logo, linh vật mèo, nhãn kỹ thuật hoặc chỗ trống trên trang.',
          tone: count >= TOTAL_EGGS ? 'gold' : 'accent',
          allowInModal: true,
        });
      },
    },
  );

  return list;
}

/**
 * Khởi tạo bảng lệnh nhanh Ctrl/Cmd + K và gắn nút `#cmdk-open`.
 * Có thể gọi an toàn nhiều lần (idempotent).
 * @param {{ onOpenProject?: (id: string) => void }} [opts]
 */
export function initCommandPalette(opts = {}) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (typeof opts.onOpenProject === 'function') {
    projectOpener = opts.onOpenProject;
  }

  if (activeDialog) {
    bindTriggers();
    return;
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'pd-cmdk';
  dialog.className = 'cmdk-dialog';
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-labelledby', 'pd-cmdk-title');

  const titleEl = document.createElement('h2');
  titleEl.id = 'pd-cmdk-title';
  titleEl.className = 'sr-only';
  titleEl.textContent = 'Bảng lệnh nhanh';

  const head = document.createElement('div');
  head.className = 'cmdk-head';

  const sIco = document.createElement('span');
  sIco.className = 'mi mi-search';
  sIco.setAttribute('aria-hidden', 'true');

  const input = document.createElement('input');
  input.type = 'search';
  input.id = 'pd-cmdk-input';
  input.className = 'cmdk-input';
  input.placeholder = 'Tìm trang, dự án, trò chơi, công cụ…';
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('aria-label', 'Tìm lệnh nhanh');
  input.setAttribute('aria-controls', 'pd-cmdk-list');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cmdk-close';
  closeBtn.setAttribute('aria-label', 'Đóng bảng lệnh nhanh');
  closeBtn.innerHTML = '<span class="mi mi-close" aria-hidden="true"></span>';

  head.append(sIco, input, closeBtn);

  const listEl = document.createElement('div');
  listEl.id = 'pd-cmdk-list';
  listEl.className = 'cmdk-list';
  listEl.setAttribute('role', 'listbox');
  listEl.setAttribute('aria-label', 'Danh sách lệnh');

  const foot = document.createElement('div');
  foot.className = 'cmdk-foot';
  foot.innerHTML = '<span>↑↓ chọn · Enter mở · Esc đóng</span><span>Ctrl/Cmd + K</span>';

  dialog.append(titleEl, head, listEl, foot);
  document.body.appendChild(dialog);
  activeDialog = dialog;

  /** @type {CmdkEntry[]} */
  let filtered = [];
  let activeIdx = 0;

  function renderList(query = '') {
    const q = normalizeVi(query);
    const all = buildEntries();
    filtered = q
      ? all.filter((item) => {
          const hay = normalizeVi(`${item.title} ${item.subtitle} ${item.group} ${item.keywords || ''}`);
          return hay.includes(q);
        })
      : all;

    if (activeIdx >= filtered.length) activeIdx = 0;
    listEl.textContent = '';

    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'cmdk-empty';
      empty.textContent = 'Không tìm thấy lệnh phù hợp.';
      listEl.appendChild(empty);
      return;
    }

    let prevGroup = '';
    filtered.forEach((item, idx) => {
      if (item.group !== prevGroup) {
        prevGroup = item.group;
        const gLabel = document.createElement('div');
        gLabel.className = 'cmdk-group-label';
        gLabel.setAttribute('role', 'presentation');
        gLabel.textContent = item.group;
        listEl.appendChild(gLabel);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `cmdk-opt-${item.id}`;
      btn.className = `cmdk-item${idx === activeIdx ? ' is-active' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === activeIdx));

      const icoWrap = document.createElement('span');
      icoWrap.className = 'cmdk-item-ico';
      icoWrap.setAttribute('aria-hidden', 'true');
      const ico = document.createElement('span');
      ico.className = `mi ${item.icon}`;
      icoWrap.appendChild(ico);

      const body = document.createElement('span');
      body.className = 'cmdk-item-body';
      const t = document.createElement('span');
      t.className = 'cmdk-item-title';
      t.textContent = item.title;
      const sub = document.createElement('span');
      sub.className = 'cmdk-item-sub';
      sub.textContent = item.subtitle;
      body.append(t, sub);

      btn.append(icoWrap, body);
      btn.addEventListener('click', () => {
        runEntry(item);
      });
      listEl.appendChild(btn);
    });
  }

  function setActiveIndex(nextIdx) {
    if (!filtered.length) return;
    activeIdx = ((nextIdx % filtered.length) + filtered.length) % filtered.length;
    const items = listEl.querySelectorAll('.cmdk-item');
    items.forEach((node, idx) => {
      const isAct = idx === activeIdx;
      node.classList.toggle('is-active', isAct);
      node.setAttribute('aria-selected', String(isAct));
      if (isAct && node instanceof HTMLElement) {
        node.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  /** @param {CmdkEntry} item */
  function runEntry(item) {
    dialog.close();
    item.run();
  }

  function openPalette(trigger = null) {
    if (dialog.open) return;
    // Không đè lên dialog modal khác đang mở
    if (document.querySelector('dialog[open]')) return;
    lastTrigger = trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    input.value = '';
    activeIdx = 0;
    renderList('');
    dialog.showModal();
    input.focus({ preventScroll: true });
  }

  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (lastTrigger && document.contains(lastTrigger)) {
      lastTrigger.focus({ preventScroll: true });
    }
    lastTrigger = null;
  });

  // Fallback light-dismiss cho trình duyệt chưa hỗ trợ thuộc tính closedby
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (isDialogContent) return;
      dialog.close();
    });
  }

  input.addEventListener('input', () => {
    activeIdx = 0;
    renderList(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(activeIdx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(activeIdx - 1);
    } else if (e.key === 'Enter') {
      if (filtered[activeIdx]) {
        e.preventDefault();
        runEntry(filtered[activeIdx]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dialog.close();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog.open) dialog.close();
      else openPalette(null);
    }
  });

  function bindTriggers() {
    document.querySelectorAll('#cmdk-open, [data-cmdk-open]').forEach((el) => {
      if (!(el instanceof HTMLElement) || el.dataset.cmdkBound === '1') return;
      el.dataset.cmdkBound = '1';
      el.addEventListener('click', () => openPalette(el));
    });
  }
  bindTriggers();
}
