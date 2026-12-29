/* Trang /chitieu — nhật ký tiền mặt + tiền tài khoản theo ngày (ES Module) */

import { barChart, chartWidth, lineChart, loadChart } from './lib/charts.js';
import {
  collectMonths,
  computeFlows,
  enrichEntries,
  isValidBackupSaving,
  isValidEntry,
  savingsAt,
  sortEntries,
  sortSavings,
} from './lib/finance.js';
import {
  addDays,
  dayMs,
  daysInMonth,
  dow,
  fmtDay,
  fmtDM,
  isDay,
  monthLabel,
  msToDay,
  num,
  parseMoney,
  today,
  vnd,
} from './lib/format.js';
import { burstStars } from './lib/fx.js';
import { fillSelect, stepMonth, syncMonthPicker } from './lib/month-picker.js';
import {
  applyWidths,
  auth,
  backup,
  confirmDialog,
  cssVar,
  delta,
  emptyHtml,
  fxFirst,
  header,
  icon,
  isMobile,
  moneyInput,
  pill,
  reduceMotion,
  setTiles,
  sheet,
  skeletonCards,
  skeletonRows,
  skeletonTiles,
  tile,
  toast,
} from './lib/ui.js';

const COL = 'chitieu'; // Firestore: chitieu/{YYYY-MM-DD} = { date, cash, bank }
const SV = 'tietkiem'; // Firestore: tietkiem/{YYYY-MM-DD} = { date, value }
const DAYS = 30;
const $ = (id) => document.getElementById(id);
const $in = (id) => /** @type {HTMLInputElement} */ (document.getElementById(id));
const $sel = (id) => /** @type {HTMLSelectElement} */ (document.getElementById(id));
const $btn = (id) => /** @type {HTMLButtonElement} */ (document.getElementById(id));

header('chitieu');

const el = {
  form: $('form'),
  date: $in('f-date'),
  cash: $in('f-cash'),
  bank: $in('f-bank'),
  total: $('f-total'),
  diff: $('f-diff'),
  submit: $btn('f-submit'),
  cancel: $btn('f-cancel'),
  msg: $('f-msg'),
  summary: $('summary'),
  tbody: $('tbody'),
  chartBox: $('chart-box'),
  txPicker: $('tx-picker'),
  txMonth: $sel('tx-month'),
  txOlder: $btn('tx-older'),
  txNewer: $btn('tx-newer'),
  txSub: $('tx-sub'),
  tcYear: $sel('tc-year'),
  tcMonth: $sel('tc-month'),
  tcTiles: $('tc-tiles'),
  tcBox: $('tc-box'),
  tcSub: $('tc-sub'),
  chRange: $sel('ch-range'),
  chOlder: $btn('ch-older'),
  chNewer: $btn('ch-newer'),
  chTitle: $('t-chart'),
  svForm: $('sv-form'),
  svValue: $in('sv-value'),
  svDate: $in('sv-date'),
  svMsg: $('sv-msg'),
  svNow: $('sv-now'),
  svSub: $('sv-sub'),
  svHist: $('sv-history'),
  svBody: $('sv-body'),
};
const svSubmit = /** @type {HTMLButtonElement | null} */ (el.svForm.querySelector('button[type="submit"]'));

let chart = null;
let tcChart = null;
let tcToken = 0;
let chToken = 0;
const initYM = today().slice(0, 7);
const tc = { year: initYM.slice(0, 4), month: String(Number(initYM.slice(5, 7))) };
let txMonth = '';
let chRange = 'last30';
let editing = null;
let cache = [];
let svCache = [];
let unwatch = null;
let unwatchSv = null;
let renderRaf = 0;

const rows = () => sortEntries(cache);
const svList = () => sortSavings(svCache);
const toItem = (r) => ({ id: r.date, data: { date: r.date, cash: r.cash, bank: r.bank } });

function say(text, err = false) {
  el.msg.textContent = text;
  el.msg.className = `form-msg${err ? ' err' : ''}`;
}

function saveFail(e) {
  const msg = `Lưu thất bại: ${e && e.message ? e.message : e}`;
  say(msg, true);
  toast(msg, 'err');
}

function syncDateBounds() {
  const d = today();
  el.date.max = d;
  el.svDate.max = d;
}

/** Ô tiền mặt có sẵn .000₫ nên giá trị nhập là nghìn đồng -> nhân 1000 để ra đồng */
function parseCash() {
  const v = parseMoney(el.cash.value);
  return Number.isNaN(v) ? Number.NaN : v * 1000;
}

/** @param {number} amount */
function setCash(amount) {
  el.cash.value = Number.isFinite(amount) ? vnd(Math.round(amount / 1000)) : '';
}

function previewTotal() {
  const rawCash = parseCash();
  const rawBank = parseMoney(el.bank.value);
  const cash = Number.isNaN(rawCash) ? 0 : rawCash;
  const bank = Number.isNaN(rawBank) ? 0 : rawBank;
  const d = el.date.value;
  const sl = svList();
  const sav = isDay(d) ? savingsAt(sl, d) : 0;
  const total = cash + bank + sav;
  el.total.textContent = `${vnd(total)} đ`;

  if (Number.isNaN(rawCash) && Number.isNaN(rawBank)) {
    el.diff.textContent = '';
    return;
  }
  let prev = null;
  for (const r of rows()) {
    if (isDay(d) && r.date < d) prev = r;
  }
  const note = sav > 0 ? `Đã gồm tiết kiệm ${vnd(sav)} đ. ` : '';
  if (!prev) {
    el.diff.textContent = note.trim();
    return;
  }
  const diff = total - (prev.cash + prev.bank + savingsAt(sl, prev.date));
  el.diff.innerHTML = `${note}Chênh lệch so với ${fmtDay(prev.date)}: ${delta(diff, ' đ')}`;
}

function resetForm() {
  editing = null;
  syncDateBounds();
  el.date.value = today();
  el.cash.value = '';
  el.bank.value = '';
  el.submit.textContent = 'Lưu';
  el.cancel.hidden = true;
  previewTotal();
}

syncDateBounds();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncDateBounds();
});

document.querySelectorAll('.chip[data-d]').forEach((c) => {
  c.addEventListener('click', () => {
    el.date.value = addDays(today(), Number(c.getAttribute('data-d')));
    previewTotal();
  });
});

$('f-last').addEventListener('click', () => {
  const d = el.date.value;
  let prev = null;
  for (const r of rows()) {
    if (!isDay(d) || r.date < d) prev = r;
  }
  if (!prev) return say('Chưa có lần nhập nào trước ngày này.', true);
  setCash(prev.cash);
  el.bank.value = vnd(prev.bank);
  previewTotal();
  say(`Đã điền số của ngày ${fmtDay(prev.date)}. Sửa lại rồi bấm Lưu.`);
});

moneyInput(el.cash, previewTotal);
if (el.cash.parentElement) el.cash.parentElement.addEventListener('click', () => el.cash.focus());
moneyInput(el.bank, previewTotal);
el.date.addEventListener('change', previewTotal);

const entrySheet = sheet($('entry-panel'), '#f-cash');

el.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const date = el.date.value;
  let cash = parseCash();
  let bank = parseMoney(el.bank.value);
  if (!isDay(date)) return say('Hãy chọn ngày.', true);
  if (date > today()) return say('Không nhập được ngày ở tương lai.', true);
  if (Number.isNaN(cash) && Number.isNaN(bank)) return say('Nhập ít nhất một khoản tiền.', true);
  cash = Number.isNaN(cash) ? 0 : cash;
  bank = Number.isNaN(bank) ? 0 : bank;

  const existed = rows().some((r) => r.date === date);
  const wasEditing = editing;
  const row = { date, cash, bank };
  const data = toItem(row).data;
  el.submit.disabled = true;
  try {
    if (wasEditing && wasEditing !== date) {
      if (typeof window.PDCloud.moveDoc === 'function') {
        await window.PDCloud.moveDoc(COL, wasEditing, date, data);
      } else {
        await window.PDCloud.put(COL, date, data);
        await window.PDCloud.remove(COL, wasEditing);
      }
    } else {
      await window.PDCloud.put(COL, date, data);
    }
    if (txMonth !== 'all') txMonth = date.slice(0, 7);
    const done = `${existed || wasEditing ? 'Đã cập nhật ' : 'Đã lưu '}ngày ${fmtDay(date)}.`;
    say(done);
    resetForm();
    if (isMobile()) entrySheet.close();
    if (!existed && !wasEditing) burstStars({ count: 20 });
    toast(done, 'ok');
  } catch (err) {
    saveFail(err);
  } finally {
    el.submit.disabled = false;
  }
});

el.cancel.addEventListener('click', () => {
  resetForm();
  say('');
  if (isMobile()) entrySheet.close();
});

document.addEventListener('pd:add', () => {
  resetForm();
  say('');
  entrySheet.open();
});

/* ---------- Bảng ---------- */
async function onRowAction(e) {
  const target = e.target instanceof Element ? e.target : null;
  const b = target ? target.closest('button[data-a]') : null;
  if (!b) return;
  const date = b.getAttribute('data-d');
  if (b.getAttribute('data-a') === 'del') {
    const ok = await confirmDialog({
      title: 'Xoá số liệu ngày?',
      message: `Xoá toàn bộ số liệu tiền mặt và tài khoản của ngày ${fmtDay(date)}?`,
      confirmLabel: 'Xoá ngày này',
      cancelLabel: 'Huỷ',
      danger: true,
    });
    if (!ok) return;
    try {
      await window.PDCloud.remove(COL, date);
      toast(`Đã xoá ngày ${fmtDay(date)}.`, 'info');
      if (editing === date) resetForm();
    } catch (err) {
      saveFail(err);
    }
  } else {
    const r = rows().find((x) => x.date === date);
    if (!r) return;
    editing = date;
    el.date.value = r.date;
    setCash(r.cash);
    el.bank.value = vnd(r.bank);
    el.submit.textContent = 'Cập nhật';
    el.cancel.hidden = false;
    previewTotal();
    say(`Đang sửa ngày ${fmtDay(date)}.`);
    entrySheet.open();
  }
}

el.tbody.addEventListener('click', onRowAction);
$('txlist').addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const h = target ? target.closest('.tx-head') : null;
  if (h && h.parentElement) {
    const o = h.parentElement.classList.toggle('open');
    h.setAttribute('aria-expanded', String(o));
    return;
  }
  onRowAction(e);
});

$('tx-panel').addEventListener('click', (e) => {
  if (!(e.target instanceof Element) || !e.target.closest('[data-empty-cta="add"]')) return;
  resetForm();
  say('');
  if (isMobile()) entrySheet.open();
  else {
    $('entry-panel').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    el.cash.focus();
  }
});

function showSkeleton() {
  el.summary.innerHTML = skeletonTiles(4, true);
  el.tbody.innerHTML = skeletonRows(7, 4);
  $('txlist').innerHTML = skeletonCards(4);
}

function renderTable(list, resetScroll = false) {
  if (!list.length) {
    el.txPicker.hidden = true;
    el.txSub.textContent = 'Mới nhất ở trên cùng · đơn vị: đồng';
    el.tbody.innerHTML = `<tr><td colspan="7" class="none">${emptyHtml('Chưa có dữ liệu thu chi.', {
      sub: 'Nhập tiền mặt và tiền tài khoản mỗi ngày để xem bảng tổng hợp và biểu đồ.',
      ctaLabel: 'Nhập số liệu đầu tiên',
      ctaAction: 'add',
    })}</td></tr>`;
    $('txlist').innerHTML = emptyHtml('Chưa có dữ liệu thu chi.', {
      sub: 'Chạm nút bên dưới hoặc dấu + để bắt đầu ghi sổ.',
      ctaLabel: 'Nhập ngay',
      ctaAction: 'add',
    });
    return;
  }

  const ms = collectMonths(list);
  txMonth = syncMonthPicker(ms, txMonth, el.txMonth, el.txOlder, el.txNewer);
  el.txPicker.hidden = false;

  const fm = computeFlows(list).byMonth;
  const view = txMonth === 'all' ? list : list.filter((r) => r.date.slice(0, 7) === txMonth);
  if (txMonth === 'all') {
    el.txSub.textContent = `${list.length} ngày trong ${ms.length} tháng · mới nhất ở trên cùng · đơn vị: đồng`;
  } else {
    const mo = fm[txMonth] || { thu: 0, chi: 0 };
    el.txSub.textContent = `${monthLabel(txMonth)} · ${view.length} ngày · Thu ${vnd(mo.thu)} · Chi ${vnd(mo.chi)} (đ)`;
  }

  const showGroup = txMonth === 'all';
  let curMonth = '';
  let html = '';
  let cards = '';
  for (const r of view.slice().reverse()) {
    const m = r.date.slice(0, 7);
    if (showGroup && m !== curMonth) {
      curMonth = m;
      const o = fm[m] || { thu: 0, chi: 0 };
      html += `<tr class="grp"><td colspan="7"><div class="gw"><span>${monthLabel(m)}</span><span class="gs">Thu ${vnd(o.thu)} · Chi ${vnd(o.chi)}</span></div></td></tr>`;
      cards += `<div class="gh"><span>${monthLabel(m)}</span><span class="gs">Thu ${vnd(o.thu)} · Chi ${vnd(o.chi)}</span></div>`;
    }
    cards +=
      '<div class="tx"><button type="button" class="tx-head" aria-expanded="false">' +
      `<span class="tx-date">${fmtDay(r.date).slice(0, 5)}<small>${dow(r.date)}</small></span>` +
      `<span class="tx-total">${vnd(r.total)}<span class="cur">đ</span></span>` +
      `<span class="tx-sub"><span>${pill(r.diff)}${r.gap ? `<small>so với ${fmtDay(r.prevDate).slice(0, 5)}</small>` : ''}</span>${icon('chev', 'tx-chev')}</span></button>` +
      `<div class="tx-detail"><div class="tx-in"><div class="tx-kv"><div><span>Tiền mặt</span><b>${vnd(r.cash)}</b></div><div><span>Tài khoản</span><b>${vnd(r.bank)}</b></div><div><span>Tiết kiệm</span><b>${vnd(r.sav)}</b></div></div>` +
      `<div class="tx-act"><button type="button" class="btn secondary" data-a="edit" data-d="${r.date}" aria-label="Sửa ngày ${fmtDay(r.date)}">${icon('edit')}Sửa</button><button type="button" class="btn secondary" data-a="del" data-d="${r.date}" aria-label="Xoá ngày ${fmtDay(r.date)}">${icon('del')}Xoá</button></div></div></div></div>`;

    const note = `<span class="dnote">${r.gap ? `(so với ${fmtDay(r.prevDate).slice(0, 5)})` : ''}</span>`;
    html +=
      `<tr><td>${fmtDay(r.date)}<span class="dow">${dow(r.date)}</span></td><td>${vnd(r.cash)}</td><td>${vnd(r.bank)}</td><td>${vnd(r.sav)}</td>` +
      `<td><b>${vnd(r.total)}</b></td><td><span class="dwrap">${pill(r.diff)}${note}</span></td>` +
      `<td class="act"><button type="button" class="link-btn" data-a="edit" data-d="${r.date}" aria-label="Sửa ngày ${fmtDay(r.date)}">Sửa</button>` +
      `<button type="button" class="link-btn del" data-a="del" data-d="${r.date}" aria-label="Xoá ngày ${fmtDay(r.date)}">Xoá</button></td></tr>`;
  }

  fxFirst(el.tbody, 'tbody');
  fxFirst($('txlist'), 'txlist');
  el.tbody.innerHTML = html;
  $('txlist').innerHTML = cards;
  if (resetScroll) {
    const wrap = el.tbody.closest('.tbl-wrap');
    if (wrap) wrap.scrollTop = 0;
    $('txlist').scrollTop = 0;
  }
}

function enrichedRows() {
  return enrichEntries(rows(), svList());
}

el.txMonth.addEventListener('change', () => {
  txMonth = el.txMonth.value;
  renderTable(enrichedRows(), true);
});
function stepTxMonth(dir) {
  const list = enrichedRows();
  const next = stepMonth(collectMonths(list), txMonth, dir);
  if (next) {
    txMonth = next;
    renderTable(list, true);
  }
}
el.txOlder.addEventListener('click', () => stepTxMonth(1));
el.txNewer.addEventListener('click', () => stepTxMonth(-1));

/* ---------- Ô tóm tắt ---------- */
function renderSummary(list) {
  if (!list.length) {
    el.summary.innerHTML = '';
    return;
  }
  const last = list[list.length - 1];
  const diffSub = last.prevDate === null ? 'chưa có lần nhập trước' : `so với ${fmtDay(last.prevDate)}`;
  const avail =
    '<div class="avail-row"><span class="avail-lb"><b>Tiền sẵn dùng</b> <small>(Tiền mặt + tiền tài khoản)</small></span>' +
    `<b class="avail-val">${vnd(last.cash + last.bank)}<span class="cur">đ</span></b></div>`;
  const parts = [
    ['Tiền mặt', last.cash, 'c-s1'],
    ['Tiền tài khoản', last.bank, 'c-s2'],
    ['Tiết kiệm', last.sav, 'c-s3'],
  ];
  let comp = '';
  if (last.total > 0) {
    comp =
      `<div class="comp"><div class="bar">${parts.map((p) => (p[1] > 0 ? `<i class="${p[2]}" data-pct="${((p[1] / last.total) * 100).toFixed(2)}" title="${p[0]}"></i>` : '')).join('')}</div>` +
      `<div class="keys">${parts.map((p) => `<span><i class="${p[2]}"></i>${p[0]} <b>${num((p[1] / last.total) * 100, 1)}%</b></span>`).join('')}</div></div>`;
  }
  setTiles(
    el.summary,
    tile({ label: 'Tiền mặt', value: vnd(last.cash), icon: 'wallet' }) +
      tile({ label: 'Tiền tài khoản', value: vnd(last.bank), icon: 'card' }) +
      tile({
        label: 'Chênh lệch',
        value: delta(last.diff),
        icon: 'trend',
        sub: diffSub,
        cur: last.diff !== null,
      }) +
      tile({ label: 'Tiền tiết kiệm', value: vnd(last.sav), icon: 'coins' }) +
      tile({
        label: 'Tổng tài sản',
        value: vnd(last.total),
        icon: 'pie',
        cls: 'wide',
        sub: `Tiền mặt + tiền tài khoản + tiền tiết kiệm · ngày ${fmtDay(last.date)}`,
        extra: avail + comp,
      }),
    'summary',
  );
}

/* ---------- Khung tài khoản tiết kiệm ---------- */
function renderSavings() {
  const l = svList();
  const d = today();
  el.svNow.textContent = `${vnd(savingsAt(l, d))} đ`;
  el.svSub.textContent = l.length
    ? `Cập nhật lần cuối: có hiệu lực từ ${fmtDay(l[l.length - 1].date)}`
    : 'Chưa thiết lập. Nhập số dư tiết kiệm hiện có để cộng vào tổng tài sản.';
  el.svHist.hidden = !l.length;
  el.svBody.innerHTML = l
    .slice()
    .reverse()
    .map(
      (s) =>
        `<tr><td>${fmtDay(s.date)}</td><td>${vnd(s.value)}</td>` +
        `<td class="act"><button type="button" class="link-btn del" data-d="${s.date}" aria-label="Xoá mốc số dư từ ngày ${fmtDay(s.date)}">Xoá</button></td></tr>`,
    )
    .join('');
}

moneyInput(el.svValue);
$('sv-toggle').addEventListener('click', function () {
  const o = $('sv-more').classList.toggle('open');
  this.setAttribute('aria-expanded', String(o));
  if (o)
    setTimeout(() => {
      el.svValue.focus({ preventScroll: false });
    }, 50);
});

el.svForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = parseMoney(el.svValue.value);
  const d = el.svDate.value || today();
  const say2 = (t, err = false) => {
    el.svMsg.textContent = t;
    el.svMsg.className = `form-msg${err ? ' err' : ''}`;
  };
  if (Number.isNaN(v)) return say2('Nhập số dư tiết kiệm (có thể là 0).', true);
  if (!isDay(d) || d > today()) return say2('Ngày áp dụng không hợp lệ.', true);

  if (svSubmit) svSubmit.disabled = true;
  try {
    await window.PDCloud.put(SV, d, { date: d, value: v });
    const msg2 = `Đã cập nhật số dư tiết kiệm: ${vnd(v)} đ (từ ${fmtDay(d)}).`;
    say2(msg2);
    el.svValue.value = '';
    el.svDate.value = '';
    if (isMobile()) {
      $('sv-more').classList.remove('open');
      $('sv-toggle').setAttribute('aria-expanded', 'false');
    }
    toast(msg2, 'ok');
  } catch (err) {
    const em = `Lưu thất bại: ${err && err.message ? err.message : err}`;
    say2(em, true);
    toast(em, 'err');
  } finally {
    if (svSubmit) svSubmit.disabled = false;
  }
});

el.svBody.addEventListener('click', async (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const b = target ? target.closest('button[data-d]') : null;
  if (!b) return;
  const d = b.getAttribute('data-d');
  const ok = await confirmDialog({
    title: 'Xoá mốc tiết kiệm?',
    message: `Xoá mốc số dư tiết kiệm có hiệu lực từ ngày ${fmtDay(d)}?`,
    confirmLabel: 'Xoá mốc tiết kiệm',
    cancelLabel: 'Huỷ',
    danger: true,
  });
  if (!ok) return;
  try {
    await window.PDCloud.remove(SV, d);
    toast(`Đã xoá mốc tiết kiệm ngày ${fmtDay(d)}.`, 'info');
  } catch (err) {
    toast(`Xoá thất bại: ${err && err.message ? err.message : err}`, 'err');
  }
});

/* ---------- Tổng thu · tổng chi theo tháng ---------- */
function emptyBox(box, canvas, text) {
  if (text) chartWidth(box, 0);
  const old = box.querySelector('.chart-empty');
  if (old) old.remove();
  canvas.style.display = text ? 'none' : '';
  if (text) {
    const d = document.createElement('div');
    d.className = 'chart-empty';
    d.innerHTML = emptyHtml(text);
    box.appendChild(d);
  }
}

function renderFlows(list) {
  const token = ++tcToken;
  if (tcChart) {
    tcChart.destroy();
    tcChart = null;
  }
  const years = new Set([today().slice(0, 4)]);
  for (const r of list) years.add(r.date.slice(0, 4));
  const ys = Array.from(years).sort().reverse();
  if (!ys.includes(tc.year)) tc.year = ys[0];
  fillSelect(
    el.tcYear,
    ys.map((y) => [y, y]),
    tc.year,
  );
  const mopts = [['all', 'Cả năm']];
  for (let i = 1; i <= 12; i++) mopts.push([String(i), `Tháng ${i}`]);
  fillSelect(el.tcMonth, mopts, tc.month);

  const f = computeFlows(list);
  const labels = [];
  const thu = [];
  const chi = [];
  const tips = [];
  let T = 0;
  let C = 0;
  if (tc.month === 'all') {
    for (let m = 1; m <= 12; m++) {
      const key = `${tc.year}-${m < 10 ? '0' : ''}${m}`;
      const o = f.byMonth[key] || { thu: 0, chi: 0 };
      labels.push(`T${m}`);
      tips.push(`Tháng ${m}/${tc.year}`);
      thu.push(o.thu);
      chi.push(o.chi);
      T += o.thu;
      C += o.chi;
    }
    el.tcSub.textContent = `Năm ${tc.year} · từng tháng trong năm`;
  } else {
    const mm = Number(tc.month);
    const n = daysInMonth(Number(tc.year), mm);
    for (let d = 1; d <= n; d++) {
      const ds = `${tc.year}-${mm < 10 ? '0' : ''}${mm}-${d < 10 ? '0' : ''}${d}`;
      const o2 = f.byDay[ds] || { thu: 0, chi: 0 };
      labels.push(String(d));
      tips.push(fmtDay(ds));
      thu.push(o2.thu);
      chi.push(o2.chi);
      T += o2.thu;
      C += o2.chi;
    }
    el.tcSub.textContent = `Tháng ${mm}/${tc.year} · từng ngày trong tháng`;
  }

  const net = T - C;
  setTiles(
    el.tcTiles,
    tile({ label: 'Tổng thu', value: vnd(T), icon: 'up' }) +
      tile({ label: 'Tổng chi', value: vnd(C), icon: 'down' }) +
      tile({ label: 'Chênh lệch (thu − chi)', value: delta(net), icon: 'scale' }),
    'tc-tiles',
  );

  const ratio = $('tc-ratio');
  if (T + C > 0) {
    const pt = (T / (T + C)) * 100;
    const pc = 100 - pt;
    ratio.hidden = false;
    ratio.innerHTML =
      `<div class="bar">${T > 0 ? `<i class="c-s1" data-pct="${pt.toFixed(2)}"></i>` : ''}${C > 0 ? `<i class="hatch c-s2" data-pct="${pc.toFixed(2)}"></i>` : ''}` +
      `</div><div class="keys"><span><i class="c-s1"></i>Thu <b>${num(pt, 1)}%</b></span><span><i class="hatch c-s2"></i>Chi <b>${num(pc, 1)}%</b></span>` +
      `${T > 0 ? `<span>Đã chi <b>${num((C / T) * 100, 0)}%</b> số thu</span>` : ''}</div>`;
    applyWidths(ratio);
  } else {
    ratio.hidden = true;
    ratio.innerHTML = '';
  }

  if (T === 0 && C === 0) {
    emptyBox(
      el.tcBox,
      $('tc-chart'),
      `Chưa có số liệu thu chi trong ${tc.month === 'all' ? `năm ${tc.year}` : `tháng ${tc.month}/${tc.year}`}.`,
    );
    return;
  }
  emptyBox(el.tcBox, $('tc-chart'), '');
  chartWidth(el.tcBox, tc.month === 'all' ? labels.length * 50 + 70 : labels.length * 26 + 70);
  loadChart()
    .then(() => {
      if (token !== tcToken) return;
      if (tcChart) {
        tcChart.destroy();
        tcChart = null;
      }
      tcChart = barChart($('tc-chart'), {
        labels,
        datasets: [
          { label: 'Thu', color: cssVar('--s1'), data: thu },
          { label: 'Chi', color: cssVar('--s2'), hatch: true, data: chi },
        ],
        tipTitle: (i) => tips[i],
      });
    })
    .catch(() => {
      if (token === tcToken) emptyBox(el.tcBox, $('tc-chart'), 'Không tải được thư viện biểu đồ.');
    });
}

function stepFlows(dir) {
  let y = Number(tc.year);
  let m = tc.month === 'all' ? 0 : Number(tc.month);
  if (tc.month === 'all') {
    y += dir;
  } else {
    m += dir;
    if (m < 1) {
      m = 12;
      y--;
    } else if (m > 12) {
      m = 1;
      y++;
    }
  }
  const ys = Array.from(el.tcYear.options, (o) => Number(o.value));
  if (!ys.includes(y)) return;
  tc.year = String(y);
  if (tc.month !== 'all') tc.month = String(m);
  renderFlows(enrichedRows());
}

$('tc-prev').addEventListener('click', () => stepFlows(-1));
$('tc-next').addEventListener('click', () => stepFlows(1));
el.tcYear.addEventListener('change', () => {
  tc.year = el.tcYear.value;
  renderFlows(enrichedRows());
});
el.tcMonth.addEventListener('change', () => {
  tc.month = el.tcMonth.value;
  renderFlows(enrichedRows());
});

/* ---------- Biểu đồ đường: 30 ngày gần nhất hoặc theo từng tháng ---------- */
function renderChart(list) {
  const token = ++chToken;
  if (chart) {
    chart.destroy();
    chart = null;
  }
  const ms = collectMonths(list);
  const order = ['last30', ...ms];
  if (!order.includes(chRange)) chRange = 'last30';
  fillSelect(
    el.chRange,
    order.map((k) => [k, k === 'last30' ? '30 ngày gần nhất' : monthLabel(k)]),
    chRange,
  );
  const idx = order.indexOf(chRange);
  el.chOlder.disabled = idx >= order.length - 1;
  el.chNewer.disabled = idx <= 0;

  let from;
  let to;
  let recent;
  const xStep = 5 * 86400000;
  if (chRange === 'last30') {
    to = today();
    from = addDays(to, -(DAYS - 1));
    recent = list.filter((r) => r.date >= from);
    el.chTitle.textContent = 'Biểu đồ 30 ngày gần nhất';
  } else {
    const y = Number(chRange.slice(0, 4));
    const m = Number(chRange.slice(5, 7));
    from = `${chRange}-01`;
    to = `${chRange}-${daysInMonth(y, m)}`;
    recent = list.filter((r) => r.date.slice(0, 7) === chRange);
    el.chTitle.textContent = `Biểu đồ ${monthLabel(chRange)}`;
  }

  const canvas = $('chart');
  if (!recent.length) {
    emptyBox(
      el.chartBox,
      canvas,
      list.length ? 'Chưa có số liệu trong khoảng thời gian này.' : 'Chưa có dữ liệu để vẽ biểu đồ.',
    );
    return;
  }
  emptyBox(el.chartBox, canvas, '');
  chartWidth(el.chartBox, ((dayMs(to) - dayMs(from)) / 86400000 + 1) * 26 + 80);
  loadChart()
    .then(() => {
      if (token !== chToken) return;
      if (chart) {
        chart.destroy();
        chart = null;
      }
      const series = (label, cssName, key, dash) => ({
        label,
        color: cssVar(cssName),
        dash,
        data: recent.map((r) => ({ x: dayMs(r.date), y: r[key] })),
      });
      const totalSeries = series('Tổng', '--s1', 'total');
      totalSeries.area = true;
      chart = lineChart(canvas, {
        datasets: [
          totalSeries,
          series('Tiền mặt', '--s2', 'cash', [8, 5]),
          series('Tiền tài khoản', '--s3', 'bank', [2, 5]),
        ],
        points: true,
        xMin: dayMs(from),
        xMax: dayMs(to),
        xStep,
        xFmt: fmtDM,
        tipTitle: (x) => fmtDay(msToDay(x)),
      });
    })
    .catch(() => {
      if (token === chToken) emptyBox(el.chartBox, canvas, 'Không tải được thư viện biểu đồ.');
    });
}

el.chRange.addEventListener('change', () => {
  chRange = el.chRange.value;
  renderChart(enrichedRows());
});
const stepRange = (dir) => {
  const opts = Array.from(el.chRange.options, (o) => o.value);
  const next = stepMonth(opts, chRange, dir);
  if (next) {
    chRange = next;
    renderChart(enrichedRows());
  }
};
el.chOlder.addEventListener('click', () => stepRange(1));
el.chNewer.addEventListener('click', () => stepRange(-1));

function render() {
  const list = enrichedRows();
  renderSavings();
  renderSummary(list);
  renderFlows(list);
  renderTable(list);
  renderChart(list);
  previewTotal();
}

function scheduleRender() {
  if (renderRaf) return;
  renderRaf = requestAnimationFrame(() => {
    renderRaf = 0;
    render();
  });
}

backup($('backup'), {
  filename: 'chitieu-sao-luu.json',
  validate: (x) => isValidEntry(x) || isValidBackupSaving(x),
  confirmMessage: (arr) => {
    const rs = arr.filter(isValidEntry);
    const ss = arr.filter(isValidBackupSaving);
    return `Thay toàn bộ dữ liệu trên tài khoản bằng ${rs.length} ngày thu chi và ${ss.length} mốc tiết kiệm trong file? Thao tác này không thể hoàn tác.`;
  },
  getAll: () =>
    rows()
      .map((r) => ({ date: r.date, cash: r.cash, bank: r.bank }))
      .concat(svList().map((s) => ({ date: s.date, savings: s.value }))),
  replaceAll: (arr) => {
    const rs = arr.filter(isValidEntry);
    const ss = arr.filter(isValidBackupSaving);
    return Promise.all([
      window.PDCloud.replaceAll(COL, rs.map(toItem)),
      window.PDCloud.replaceAll(
        SV,
        ss.map((s) => ({ id: s.date, data: { date: s.date, value: s.savings } })),
      ),
    ]);
  },
});

const { authFail } = auth(
  () => {
    resetForm();
    showSkeleton();
    loadChart().catch(() => {});
    if (unwatch) unwatch();
    unwatch = window.PDCloud.watch(
      COL,
      (docs) => {
        cache = docs;
        scheduleRender();
      },
      (err) => {
        const e = /** @type {{ code?: string; message?: string } | null} */ (err);
        authFail(
          e && e.code === 'permission-denied'
            ? 'Tài khoản này không có quyền truy cập dữ liệu. Hãy đăng nhập bằng đúng tài khoản Google của chủ web.'
            : `Không đọc được dữ liệu: ${e && e.message ? e.message : err}`,
        );
      },
    );
    if (unwatchSv) unwatchSv();
    unwatchSv = window.PDCloud.watch(
      SV,
      (docs) => {
        svCache = docs;
        scheduleRender();
      },
      () => {
        /* lỗi quyền đã được báo ở collection chính */
      },
    );
  },
  () => {
    if (unwatch) {
      unwatch();
      unwatch = null;
    }
    if (unwatchSv) {
      unwatchSv();
      unwatchSv = null;
    }
    if (renderRaf) {
      cancelAnimationFrame(renderRaf);
      renderRaf = 0;
    }
    cache = [];
    svCache = [];
    txMonth = '';
    tcToken++;
    chToken++;
    if (chart) {
      chart.destroy();
      chart = null;
    }
    if (tcChart) {
      tcChart.destroy();
      tcChart = null;
    }
  },
);
