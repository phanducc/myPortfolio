// Tiện ích giao diện dùng chung cho /chitieu và /taisanvang (ES Modules, tuân thủ CSP chặt).

import { initCommandPalette } from './cmdk.js';
import { esc, formatMoneyValue, num, pct, signed, vnd } from './format.js';
import { initShootingStars, rollNumberText } from './fx.js';
import { initMemeEasterEggs, MEMES, memeImgHtml } from './memes.js';

const ICON_KEYS = {
  wallet: 1,
  card: 1,
  coins: 1,
  trend: 1,
  pie: 1,
  up: 1,
  down: 1,
  gold: 1,
  scale: 1,
  target: 1,
  empty: 1,
  chev: 1,
  add: 1,
  close: 1,
  logout: 1,
  login: 1,
  edit: 1,
  del: 1,
  refresh: 1,
  download: 1,
  upload: 1,
  left: 1,
  right: 1,
  check: 1,
  info: 1,
  arrowup: 1,
  arrowdown: 1,
  flat: 1,
  to: 1,
  eye: 1,
  eyeoff: 1,
  search: 1,
  bolt: 1,
};

export function icon(name, cls = '') {
  const key = ICON_KEYS[name] ? name : 'empty';
  return `<span class="ico mi mi-ic-${key}${cls ? ` ${cls}` : ''}" aria-hidden="true"></span>`;
}

export function delta(n, suffix = '') {
  if (n === null || n === undefined || Number.isNaN(n)) return '<span class="flat">—</span>';
  const cls = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const arrow = icon(n > 0 ? 'arrowup' : n < 0 ? 'arrowdown' : 'flat', 'dl');
  return `<span class="${cls}">${arrow}${signed(n)}${suffix}</span>`;
}

export function deltaPct(p) {
  const cls = p > 0 ? 'up' : p < 0 ? 'down' : 'flat';
  return `<span class="${cls}">${pct(p)}</span>`;
}

export function pill(n, suffix = '') {
  if (n === null || n === undefined || Number.isNaN(n)) return '<span class="pill flat">—</span>';
  const cls = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const arrow = icon(n > 0 ? 'arrowup' : n < 0 ? 'arrowdown' : 'flat', 'dl');
  return `<span class="pill ${cls}">${arrow}${signed(n)}${suffix}</span>`;
}

export function reduceMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function isMobile() {
  return Boolean(window.matchMedia && window.matchMedia('(max-width: 720px)').matches);
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const firstAt = {};
export function fxFirst(el, key) {
  if (!el) return;
  const now = Date.now();
  if (!firstAt[key]) firstAt[key] = now;
  el.classList.toggle('fx-in', now - firstAt[key] < 1200);
}

const PRIVACY_KEY = 'pd_privacy_v1';

export function isPrivacyOn() {
  try {
    return window.localStorage.getItem(PRIVACY_KEY) === '1';
  } catch {
    return document.body.classList.contains('privacy-on');
  }
}

function syncPrivacyButton() {
  const btn = document.getElementById('privacy-toggle');
  if (!btn) return;
  const on = document.body.classList.contains('privacy-on');
  const label = on ? 'Hiện lại số tiền' : 'Che số riêng tư';
  btn.setAttribute('aria-pressed', String(on));
  btn.removeAttribute('aria-label');
  btn.title = label;
  btn.innerHTML = `${icon(on ? 'eyeoff' : 'eye')}<span>${label}</span>`;
}

export function setPrivacy(on) {
  const next = Boolean(on);
  document.body.classList.toggle('privacy-on', next);
  try {
    window.localStorage.setItem(PRIVACY_KEY, next ? '1' : '0');
  } catch {
    /* bỏ qua khi trình duyệt chặn localStorage */
  }
  syncPrivacyButton();
  document.dispatchEvent(new CustomEvent('pd:privacy', { detail: { on: next } }));
}

export function togglePrivacy() {
  setPrivacy(!document.body.classList.contains('privacy-on'));
}

const numPrev = {};
export function animateNums(root) {
  if (!root) return;
  root.querySelectorAll('.tile .v').forEach((v, i) => {
    const node = v.firstChild;
    if (!node || node.nodeType !== 3) return;
    const txt = node.nodeValue.trim();
    if (!/^[\d.]+$/.test(txt)) return;
    const to = Number(txt.replace(/\./g, ''));
    const k = `${root.id || 'x'}:${i}`;
    const from = numPrev[k] === undefined ? null : numPrev[k];
    numPrev[k] = to;
    if (from === null || from === to || reduceMotion() || document.body.classList.contains('privacy-on')) {
      return;
    }
    const wrap = document.createElement('span');
    wrap.className = 'odo-val';
    v.replaceChild(wrap, node);
    rollNumberText(wrap, vnd(to), vnd(from));
  });
}

export function applyWidths(root) {
  if (!root) return;
  root.querySelectorAll('[data-pct]').forEach((el) => {
    el.style.width = `${el.getAttribute('data-pct')}%`;
  });
}

export function setTiles(container, html, key) {
  fxFirst(container, key || container.id || 'tiles');
  container.innerHTML = html;
  applyWidths(container);
  animateNums(container);
}

export function tile(o) {
  return (
    `<div class="tile${o.cls ? ` ${o.cls}` : ''}">` +
    `<div class="lb">${o.icon ? `<span class="ic">${icon(o.icon)}</span>` : ''}<span>${o.label}</span></div>` +
    `<div class="v">${o.value}${o.cur === false ? '' : '<span class="cur">đ</span>'}</div>` +
    `${o.sub ? `<div class="u">${o.sub}</div>` : ''}${o.extra || ''}</div>`
  );
}

export function emptyHtml(text, opt = {}) {
  const memeKey =
    opt.meme === 'questioning' || (typeof text === 'string' && text.startsWith('Không tải được'))
      ? 'questioning'
      : 'chubby';
  return (
    `<div class="empty"><span class="empty-meme" aria-hidden="true">${memeImgHtml(memeKey, 'empty-meme-img', 64)}</span><span>${esc(text)}</span>` +
    `${opt.sub ? `<span class="empty-sub">${esc(opt.sub)}</span>` : ''}` +
    `${opt.ctaLabel ? `<button type="button" class="btn primary small" data-empty-cta="${esc(opt.ctaAction || 'add')}">${esc(opt.ctaLabel)}</button>` : ''}` +
    '</div>'
  );
}

export function skeletonTiles(count, wideLast = false) {
  let h = '';
  for (let i = 0; i < count; i++) h += '<div class="sk-card" aria-hidden="true"></div>';
  if (wideLast) h += '<div class="sk-card wide" aria-hidden="true"></div>';
  return h;
}

export function skeletonRows(cols, rows = 4) {
  let row = '<tr class="sk-tr" aria-hidden="true">';
  for (let c = 0; c < cols; c++) row += '<td><div class="sk-cell sk-line"></div></td>';
  row += '</tr>';
  return row.repeat(rows);
}

export function skeletonCards(count = 3) {
  return '<div class="sk-row" aria-hidden="true"></div>'.repeat(count);
}

export function moneyInput(input, onChange) {
  input.setAttribute('inputmode', 'numeric');
  input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', () => {
    const pos = input.selectionStart ?? input.value.length;
    const { value, cursor } = formatMoneyValue(input.value, pos);
    input.value = value;
    try {
      input.setSelectionRange(cursor, cursor);
    } catch {
      /* bỏ qua nếu trình duyệt không hỗ trợ setSelectionRange */
    }
    if (onChange) onChange();
  });
}

let toastTimer = null;
export function toast(text, type = 'ok') {
  const tone = type === 'err' || type === 'info' ? type : 'ok';
  const memeKey = tone === 'err' ? 'judging' : tone === 'info' ? 'slay' : 'thumbUp';
  let t = document.getElementById('pd-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'pd-toast';
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.innerHTML = `${memeImgHtml(memeKey, 'toast-meme', 28)}<span>${esc(text)}</span>`;
  t.className = `toast show ${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
  }, 2800);
}

let activeConfirmDialog = null;
let lightDismissBound = false;

/**
 * Hộp thoại xác nhận gốc dùng phần tử `<dialog>` + `showModal()`,
 * tuân thủ chuẩn focus & ngăn cuộn nền mà không khóa `overflow` của `body`.
 */
export function confirmDialog({
  title = 'Xác nhận thao tác',
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Huỷ',
  danger = true,
}) {
  if (!activeConfirmDialog) {
    const dialog = document.createElement('dialog');
    dialog.id = 'pd-confirm';
    dialog.className = 'confirm-dialog';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'pd-confirm-title');
    dialog.setAttribute('aria-describedby', 'pd-confirm-desc');

    const memeEl = document.createElement('img');
    memeEl.className = 'confirm-dialog-meme';
    memeEl.alt = '';
    memeEl.setAttribute('aria-hidden', 'true');
    memeEl.width = 60;
    memeEl.height = 60;
    memeEl.decoding = 'async';

    const titleEl = document.createElement('h2');
    titleEl.id = 'pd-confirm-title';
    titleEl.className = 'confirm-dialog-title';

    const descEl = document.createElement('p');
    descEl.id = 'pd-confirm-desc';
    descEl.className = 'confirm-dialog-desc';

    const form = document.createElement('form');
    form.method = 'dialog';
    form.className = 'confirm-dialog-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'submit';
    cancelBtn.value = 'cancel';
    cancelBtn.className = 'btn secondary';
    cancelBtn.setAttribute('autofocus', '');

    const okBtn = document.createElement('button');
    okBtn.type = 'submit';
    okBtn.value = 'confirm';
    okBtn.className = 'btn danger';

    form.append(cancelBtn, okBtn);
    dialog.append(memeEl, titleEl, descEl, form);
    document.body.appendChild(dialog);

    if (!lightDismissBound && !('closedBy' in HTMLDialogElement.prototype)) {
      lightDismissBound = true;
      const outside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) dialog.close('');
        pressedOutside = false;
      });
    }

    activeConfirmDialog = { dialog, memeEl, titleEl, descEl, cancelBtn, okBtn };
  }

  const { dialog, memeEl, titleEl, descEl, cancelBtn, okBtn } = activeConfirmDialog;
  if (dialog.open) dialog.close('');
  dialog.returnValue = '';

  const nextMeme = danger ? MEMES.judging : MEMES.questioning;
  if (memeEl.getAttribute('src') !== nextMeme) memeEl.src = nextMeme;
  titleEl.textContent = title;
  descEl.textContent = message;
  cancelBtn.textContent = cancelLabel;
  okBtn.textContent = confirmLabel;
  okBtn.className = danger ? 'btn danger' : 'btn primary';

  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        const confirmed = dialog.returnValue === 'confirm';
        dialog.returnValue = '';
        resolve(confirmed);
      },
      { once: true },
    );
    dialog.showModal();
    cancelBtn.focus({ preventScroll: true });
  });
}

let sheetCount = 0;
export function sheet(sec, focusSel) {
  sec.classList.add('sheet');
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  document.body.appendChild(bg);
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'sheet-close';
  x.setAttribute('aria-label', 'Đóng');
  x.innerHTML = icon('close');
  sec.insertBefore(x, sec.firstChild);

  const isOpen = () => sec.classList.contains('open');
  let lastFocus = null;
  const heading = sec.querySelector('h2');
  if (heading && !heading.id) heading.id = `sheet-title-${++sheetCount}`;

  function focusables() {
    return Array.from(
      sec.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((e) => e.offsetWidth > 0 || e.offsetHeight > 0);
  }

  function open() {
    if (!isMobile()) {
      sec.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
      return;
    }
    lastFocus = document.activeElement;
    sec.setAttribute('role', 'dialog');
    sec.setAttribute('aria-modal', 'true');
    if (heading) sec.setAttribute('aria-labelledby', heading.id);
    sec.classList.add('open');
    bg.classList.add('open');
    document.body.classList.add('no-scroll');
    const f = focusSel && sec.querySelector(focusSel);
    if (f) {
      setTimeout(() => {
        try {
          f.focus({ preventScroll: true });
        } catch {
          f.focus();
        }
      }, 320);
    }
  }

  function close(skipFocus = false) {
    sec.classList.remove('open');
    bg.classList.remove('open');
    document.body.classList.remove('no-scroll');
    sec.removeAttribute('role');
    sec.removeAttribute('aria-modal');
    sec.removeAttribute('aria-labelledby');
    if (skipFocus !== true && lastFocus && document.contains(lastFocus)) {
      try {
        lastFocus.focus();
      } catch {
        /* bỏ qua */
      }
    }
    lastFocus = null;
  }

  bg.addEventListener('click', () => close());
  x.addEventListener('click', () => close());
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') {
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const f = focusables();
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    const a = document.activeElement;
    if (e.shiftKey && (a === first || !sec.contains(a))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (a === last || !sec.contains(a))) {
      e.preventDefault();
      first.focus();
    }
  });
  window.addEventListener('resize', () => {
    if (isOpen() && !isMobile()) close(true);
  });
  return { open, close, isOpen };
}

function syncScrollFocus(sc) {
  if (sc.scrollWidth > sc.clientWidth + 1) sc.setAttribute('tabindex', '0');
  else sc.removeAttribute('tabindex');
}

export function watchChartScrollers() {
  const list = document.querySelectorAll('.chart-scroll');
  if (!list.length) return;
  const ro = window.ResizeObserver
    ? new window.ResizeObserver((entries) => {
        entries.forEach((en) => {
          const sc = en.target.closest('.chart-scroll');
          if (sc) syncScrollFocus(sc);
        });
      })
    : null;
  list.forEach((sc) => {
    syncScrollFocus(sc);
    if (ro) {
      ro.observe(sc);
      if (sc.firstElementChild) ro.observe(sc.firstElementChild);
    }
  });
  window.addEventListener('resize', () => {
    list.forEach(syncScrollFocus);
  });
}

export function header(active) {
  const el = document.getElementById('app-header');
  if (!el) return;
  const pages = {
    chitieu: ['/chitieu/', 'Chi tiêu', 'wallet'],
    taisanvang: ['/taisanvang/', 'Tài sản vàng', 'gold'],
  };
  const tab = (key) => {
    const p = pages[key];
    return `<a href="${p[0]}"${active === key ? ' class="active" aria-current="page"' : ''}>${icon(p[2])}<span>${p[1]}</span></a>`;
  };
  const btab = (key) => {
    const p = pages[key];
    return `<a class="bn-tab${active === key ? ' active' : ''}" href="${p[0]}"${active === key ? ' aria-current="page"' : ''}>${icon(p[2])}<span>${p[1]}</span></a>`;
  };

  el.className = 'app-header';
  el.innerHTML =
    '<div class="inner"><a class="brand" href="/" aria-label="PHAN ĐỨC. — Trang chủ"><img src="/assets/logo-80.webp" alt="" width="90" height="81"><span class="brand-name">PHAN ĐỨC.</span></a>' +
    `<span class="page-name">${pages[active][1]}</span>` +
    `<nav class="app-tabs" aria-label="Ứng dụng">${tab('chitieu')}${tab('taisanvang')}</nav>` +
    '<div class="header-actions">' +
    `<button type="button" class="header-icon-btn" id="cmdk-open" aria-label="Mở bảng lệnh nhanh (Ctrl+K)" title="Lệnh nhanh (Ctrl+K)">${icon('search')}</button>` +
    '<div id="auth-bar" class="auth-bar"></div></div></div>';

  const contentEl = document.getElementById('content');
  if (contentEl && !document.getElementById('privacy-toggle')) {
    const privBar = document.createElement('div');
    privBar.className = 'privacy-bar';
    const privBtn = document.createElement('button');
    privBtn.type = 'button';
    privBtn.className = 'btn secondary small privacy-btn';
    privBtn.id = 'privacy-toggle';
    privBtn.setAttribute('aria-pressed', 'false');
    privBar.appendChild(privBtn);
    contentEl.insertBefore(privBar, contentEl.firstChild);
    privBtn.addEventListener('click', () => {
      togglePrivacy();
      toast(
        document.body.classList.contains('privacy-on')
          ? 'Đã bật chế độ che số riêng tư.'
          : 'Đã hiện lại số tiền.',
        'info',
      );
    });
  }

  const privacyOn = isPrivacyOn();
  document.body.classList.toggle('privacy-on', privacyOn);
  syncPrivacyButton();

  const nav = document.createElement('nav');
  nav.className = 'bottom-nav';
  nav.setAttribute('aria-label', 'Điều hướng');
  nav.innerHTML = `${btab('chitieu')}<button type="button" class="nav-add" aria-label="Thêm số liệu">${icon('add')}</button>${btab('taisanvang')}`;
  document.body.appendChild(nav);
  nav.querySelector('.nav-add').addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('pd:add'));
  });

  function closeAuthMenu(restoreFocus) {
    const bar = document.getElementById('auth-bar');
    if (!bar || !bar.classList.contains('open')) return;
    const inside = bar.contains(document.activeElement);
    bar.classList.remove('open');
    const av = bar.querySelector('.avatar');
    if (av instanceof HTMLElement) {
      av.setAttribute('aria-expanded', 'false');
      if (restoreFocus && inside) av.focus({ preventScroll: true });
    }
  }
  document.addEventListener('click', (e) => {
    const bar = document.getElementById('auth-bar');
    if (bar && bar.classList.contains('open') && e.target instanceof Node && !bar.contains(e.target))
      closeAuthMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAuthMenu(true);
  });

  watchChartScrollers();
  initMemeEasterEggs({ page: active });
  initCommandPalette();
  initShootingStars();
}

export function backup(root, opt) {
  root.innerHTML =
    `<div class="toolbar"><button type="button" class="btn secondary small" data-a="export">${icon('download')}Xuất file sao lưu</button>` +
    `<button type="button" class="btn secondary small" data-a="import">${icon('upload')}Nhập từ file</button>` +
    '<input type="file" accept="application/json,.json" hidden></div><p class="form-msg" aria-live="polite"></p>';

  const msg = root.querySelector('.form-msg');
  const file = root.querySelector('input[type=file]');
  const say = (t, err = false) => {
    msg.textContent = t;
    msg.className = `form-msg${err ? ' err' : ''}`;
  };

  root.querySelector('[data-a=export]').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(opt.getAll(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = opt.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
    }, 1000);
    const okTxt = `Đã xuất file ${opt.filename}`;
    say(okTxt);
    toast(okTxt, 'ok');
  });

  root.querySelector('[data-a=import]').addEventListener('click', () => {
    file.click();
  });
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      let data;
      try {
        data = JSON.parse(String(r.result));
        if (!Array.isArray(data) || !data.every(opt.validate)) throw new Error('bad');
      } catch {
        file.value = '';
        say('File không hợp lệ.', true);
        toast('File sao lưu không hợp lệ.', 'err');
        return;
      }

      const confirmMsg =
        typeof opt.confirmMessage === 'function'
          ? opt.confirmMessage(data)
          : `Thay toàn bộ dữ liệu trên tài khoản bằng ${data.length} dòng trong file? Thao tác này không thể hoàn tác.`;

      const ok = await confirmDialog({
        title: 'Nhập dữ liệu từ file?',
        message: confirmMsg,
        confirmLabel: 'Thay toàn bộ',
        cancelLabel: 'Huỷ',
        danger: true,
      });
      if (!ok) {
        file.value = '';
        return;
      }

      say('Đang nhập…');
      try {
        await opt.replaceAll(data);
        const okTxt = `Đã nhập ${data.length} dòng.`;
        say(okTxt);
        toast(okTxt, 'ok');
      } catch (e) {
        const errTxt = `Nhập thất bại: ${e && e.message ? e.message : e}`;
        say(errTxt, true);
        toast(errTxt, 'err');
      } finally {
        file.value = '';
      }
    };
    r.readAsText(f);
  });
}

function safeAvatarUrl(url) {
  if (typeof url !== 'string' || !url) return '';
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase();
    const suffix = '.googleusercontent.com';
    if (host === 'googleusercontent.com' || (host.length > suffix.length && host.endsWith(suffix))) {
      return u.href;
    }
  } catch {
    /* URL không hợp lệ */
  }
  return '';
}

function fillAvatar(container, photoUrl, initial) {
  if (!container) return;
  container.textContent = '';
  const fb = document.createElement('span');
  fb.className = 'avatar-fb';
  fb.setAttribute('aria-hidden', 'true');
  fb.textContent = initial;
  container.appendChild(fb);
  if (photoUrl) {
    const img = document.createElement('img');
    img.className = 'avatar-img';
    img.alt = '';
    img.width = 44;
    img.height = 44;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      img.remove();
    });
    img.src = photoUrl;
    container.appendChild(img);
  }
}

export function auth(onIn, onOut) {
  const content = document.getElementById('content');
  const login = document.getElementById('login');
  const sk = document.getElementById('auth-skeleton');
  const bar = document.getElementById('auth-bar');
  const msg = login.querySelector('.form-msg');
  const btn = login.querySelector('button');
  const hideSk = () => {
    if (sk) sk.hidden = true;
  };
  const say = (t) => {
    msg.textContent = t || '';
    msg.className = `form-msg${t ? ' err' : ''}`;
  };
  const authFail = (t) => {
    hideSk();
    content.hidden = true;
    login.hidden = false;
    say(t);
  };

  if (!window.PDCloud) {
    hideSk();
    content.hidden = true;
    login.hidden = false;
    btn.disabled = true;
    say('Không tải được Firebase (kiểm tra kết nối mạng rồi tải lại trang).');
    return { authFail };
  }

  btn.addEventListener('click', () => {
    say('');
    btn.disabled = true;
    window.PDCloud.signIn()
      .catch((e) => {
        if (e && e.code === 'auth/popup-blocked')
          say('Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.');
        else if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request'))
          say('');
        else say(`Đăng nhập thất bại: ${e && e.message ? e.message : e}`);
      })
      .then(() => {
        btn.disabled = false;
      });
  });

  window.PDCloud.onUser((user) => {
    hideSk();
    document.body.classList.toggle('authed', Boolean(user));
    if (user) {
      login.hidden = true;
      content.hidden = false;
      const mail = user.email || 'Đã đăng nhập';
      const name = (user.displayName || '').trim();
      const initial = (name || mail).charAt(0).toUpperCase();
      const photoUrl = safeAvatarUrl(user.photoURL);
      bar.classList.remove('open');
      bar.textContent = '';

      const av = document.createElement('button');
      av.type = 'button';
      av.className = 'avatar';
      av.setAttribute('aria-label', 'Tài khoản');
      av.setAttribute('aria-haspopup', 'true');
      av.setAttribute('aria-expanded', 'false');
      fillAvatar(av, photoUrl, initial);

      const menu = document.createElement('div');
      menu.className = 'auth-menu';
      const uBox = document.createElement('div');
      uBox.className = 'auth-user';
      const uPhoto = document.createElement('span');
      uPhoto.className = 'auth-photo';
      uPhoto.setAttribute('aria-hidden', 'true');
      fillAvatar(uPhoto, photoUrl, initial);
      const who = document.createElement('span');
      who.className = 'who';
      who.title = mail;
      who.textContent = mail;
      uBox.append(uPhoto, who);

      const outBtn = document.createElement('button');
      outBtn.type = 'button';
      outBtn.className = 'btn secondary small';
      outBtn.setAttribute('data-a', 'out');
      outBtn.innerHTML = `${icon('logout')}Đăng xuất`;

      menu.append(uBox, outBtn);
      bar.append(av, menu);

      outBtn.addEventListener('click', () => {
        window.PDCloud.signOut();
      });
      av.addEventListener('click', (e) => {
        e.stopPropagation();
        const o = bar.classList.toggle('open');
        av.setAttribute('aria-expanded', String(o));
      });
      onIn(user);
    } else {
      content.hidden = true;
      login.hidden = false;
      bar.innerHTML = '';
      onOut();
    }
  });

  return { authFail };
}

export { num, pct, vnd };
