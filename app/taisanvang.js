/* Trang /taisanvang — tài khoản vàng, giá vàng SJC, lãi lỗ (ES Module) */

import { chartWidth, lineChart, loadChart } from './lib/charts.js';
import {
  collectMonths,
  computeLotPL,
  computeLotTotals,
  computeMonthStats,
  isValidLot,
  lotCost,
  luongChi,
  round3,
  sortLots,
} from './lib/finance.js';
import {
  esc,
  fmtDay,
  fmtStamp,
  isDay,
  monthLabel,
  num,
  parseDecimal,
  parseMoney,
  pct,
  today,
  vnd,
} from './lib/format.js';
import { burstStars } from './lib/fx.js';
import { stepMonth, syncMonthPicker } from './lib/month-picker.js';
import {
  auth,
  backup,
  confirmDialog,
  cssVar,
  delta,
  deltaPct,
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

const COL = 'vang'; // Firestore: vang/{id} = { date, chi, price (đ/chỉ) }
const API = '/api/sjc';
const RING_ID = 49; // Vàng nhẫn SJC 99,99% 1 chỉ, 2 chỉ, 5 chỉ
const HIST_ID = 188; // Vàng SJC 1L, 10L, 1KG – Miền Trung
const DAYS = 30;
const REFRESH_MS = 10 * 60 * 1000;
const $ = (id) => document.getElementById(id);
const $in = (id) => /** @type {HTMLInputElement} */ (document.getElementById(id));
const $sel = (id) => /** @type {HTMLSelectElement} */ (document.getElementById(id));
const $btn = (id) => /** @type {HTMLButtonElement} */ (document.getElementById(id));

header('taisanvang');

const el = {
  form: $('form'),
  date: $in('f-date'),
  qty: $in('f-qty'),
  price: $in('f-price'),
  unit: $sel('f-unit'),
  total: $('f-total'),
  hint: $('f-hint'),
  submit: $btn('f-submit'),
  cancel: $btn('f-cancel'),
  msg: $('f-msg'),
  lotsPicker: $('lots-picker'),
  lotsMonth: $sel('lots-month'),
  lotsOlder: $btn('lots-older'),
  lotsNewer: $btn('lots-newer'),
  lotsSub: $('lots-sub'),
  plHead: $('pl-filter-head'),
  plMonth: $sel('pl-month'),
  plOlder: $btn('pl-older'),
  plNewer: $btn('pl-newer'),
  plRangeSub: $('pl-range-sub'),
};

let editing = null;
let lotsMonth = '';
let plMonth = '';
let histChart = null;
let histToken = 0;
let cache = [];
let unwatch = null;
let sjcTimer = null;
const sjc = { ring: null, updatedAt: '', hist: null, error: '', loading: false };

const lots = () => sortLots(cache);
const toItem = (l) => ({ id: l.id, data: { date: l.date, chi: l.chi, price: l.price } });

function say(t, err = false) {
  el.msg.textContent = t;
  el.msg.className = `form-msg${err ? ' err' : ''}`;
}

function saveFail(e) {
  const msg = `Lưu thất bại: ${e && e.message ? e.message : e}`;
  say(msg, true);
  toast(msg, 'err');
}

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function syncDateBounds() {
  el.date.max = today();
}

function pricePerChi() {
  const p = parseMoney(el.price.value);
  return el.unit.value === 'luong' ? p / 10 : p;
}

function preview() {
  const q = parseDecimal(el.qty.value);
  const p = pricePerChi();
  el.total.textContent = `${Number.isNaN(q) || Number.isNaN(p) ? '0' : vnd(q * p)} đ`;
  if (Number.isNaN(p)) {
    el.hint.textContent = '';
    return;
  }
  el.hint.textContent = el.unit.value === 'luong' ? `= ${vnd(p)} đ/chỉ` : `= ${vnd(p * 10)} đ/lượng`;
}

function resetForm() {
  editing = null;
  syncDateBounds();
  el.date.value = today();
  el.qty.value = '';
  el.price.value = '';
  el.submit.textContent = 'Thêm';
  el.cancel.hidden = true;
  preview();
}

syncDateBounds();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncDateBounds();
});

moneyInput(el.price, preview);
el.qty.addEventListener('input', preview);
el.unit.addEventListener('change', preview);

const entrySheet = sheet($('entry-panel'), '#f-qty');

el.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const date = el.date.value;
  const q = parseDecimal(el.qty.value);
  const p = pricePerChi();
  if (!isDay(date)) return say('Hãy chọn ngày mua.', true);
  if (date > today()) return say('Không nhập được ngày ở tương lai.', true);
  if (Number.isNaN(q) || q <= 0) return say('Số lượng (chỉ) phải lớn hơn 0.', true);
  if (Number.isNaN(p) || p <= 0) return say('Hãy nhập giá mua.', true);

  const wasEditing = editing;
  const lot = { id: wasEditing || newId(), date, chi: round3(q), price: Math.round(p) };
  el.submit.disabled = true;
  try {
    await window.PDCloud.put(COL, lot.id, toItem(lot).data);
    if (lotsMonth !== 'all') lotsMonth = date.slice(0, 7);
    if (plMonth !== 'all') plMonth = date.slice(0, 7);
    const done = `${wasEditing ? 'Đã cập nhật' : 'Đã thêm'} lần mua ngày ${fmtDay(date)}.`;
    say(done);
    resetForm();
    if (isMobile()) entrySheet.close();
    if (!wasEditing) burstStars({ count: 22 });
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

async function onLotAction(e) {
  const target = e.target instanceof Element ? e.target : null;
  const b = target ? target.closest('button[data-a]') : null;
  if (!b) return;
  const id = b.getAttribute('data-id');
  const lot = lots().find((l) => l.id === id);
  if (!lot) return;

  if (b.getAttribute('data-a') === 'del') {
    const ok = await confirmDialog({
      title: 'Xoá lần mua vàng?',
      message: `Xoá lần mua ${num(lot.chi, 3)} chỉ ngày ${fmtDay(lot.date)} (${vnd(lotCost(lot))} đ)?`,
      confirmLabel: 'Xoá lần mua',
      cancelLabel: 'Huỷ',
      danger: true,
    });
    if (!ok) return;
    try {
      await window.PDCloud.remove(COL, id);
      toast(`Đã xoá lần mua ngày ${fmtDay(lot.date)}.`, 'info');
      if (editing === id) resetForm();
    } catch (err) {
      saveFail(err);
    }
  } else {
    editing = id;
    el.date.value = lot.date;
    el.qty.value = String(lot.chi).replace('.', ',');
    el.unit.value = 'chi';
    el.price.value = vnd(lot.price);
    el.submit.textContent = 'Cập nhật';
    el.cancel.hidden = false;
    preview();
    say(`Đang sửa lần mua ngày ${fmtDay(lot.date)}.`);
    entrySheet.open();
  }
}

$('lots-body').addEventListener('click', onLotAction);
$('lots-list').addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const h = target ? target.closest('.tx-head') : null;
  if (h && h.parentElement) {
    const o = h.parentElement.classList.toggle('open');
    h.setAttribute('aria-expanded', String(o));
    return;
  }
  onLotAction(e);
});

$('lots-panel').addEventListener('click', (e) => {
  if (!(e.target instanceof Element) || !e.target.closest('[data-empty-cta="add"]')) return;
  resetForm();
  say('');
  if (isMobile()) entrySheet.open();
  else {
    $('entry-panel').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    el.qty.focus();
  }
});

function showLotSkeleton() {
  $('summary').innerHTML = skeletonTiles(3);
  $('lots-body').innerHTML = skeletonRows(5, 4);
  $('lots-list').innerHTML = skeletonCards(4);
}

/* ===================== Bảng + tóm tắt + bộ lọc theo tháng ===================== */
function renderLots(resetScroll = false) {
  const list = lots();
  const t = computeLotTotals(list);
  const body = $('lots-body');
  const foot = $('lots-foot');

  if (!list.length) {
    el.lotsPicker.hidden = true;
    el.lotsSub.textContent = 'Mới nhất ở trên cùng';
    body.innerHTML = `<tr><td colspan="5" class="none">${emptyHtml('Chưa có lần mua nào.', {
      sub: 'Nhập lần mua vàng đầu tiên ở phía trên để theo dõi giá vốn và lãi lỗ.',
      ctaLabel: 'Thêm lần mua đầu tiên',
      ctaAction: 'add',
    })}</td></tr>`;
    $('lots-list').innerHTML = emptyHtml('Chưa có lần mua nào.', {
      sub: 'Chạm nút bên dưới hoặc dấu + để thêm lần mua đầu tiên.',
      ctaLabel: 'Thêm ngay',
      ctaAction: 'add',
    });
    foot.innerHTML = '';
    $('summary').innerHTML = '';
    return;
  }

  const ms = collectMonths(list);
  lotsMonth = syncMonthPicker(ms, lotsMonth, el.lotsMonth, el.lotsOlder, el.lotsNewer);
  el.lotsPicker.hidden = false;

  const view = lotsMonth === 'all' ? list : list.filter((l) => l.date.slice(0, 7) === lotsMonth);
  const tv = computeLotTotals(view);
  const stats = computeMonthStats(list);
  el.lotsSub.textContent =
    lotsMonth === 'all'
      ? `${list.length} lần mua trong ${ms.length} tháng · mới nhất ở trên cùng`
      : `${monthLabel(lotsMonth)} · ${view.length} lần mua · ${num(tv.chi, 3)} chỉ`;

  const showGroup = lotsMonth === 'all';
  let curMonth = '';
  let rowsHtml = '';
  let cardsHtml = '';
  for (const l of view.slice().reverse()) {
    const m = l.date.slice(0, 7);
    if (showGroup && m !== curMonth) {
      curMonth = m;
      const mo = stats[m] || { chi: 0, cost: 0, count: 0 };
      const gs = `${num(mo.chi, 3)} chỉ · ${vnd(mo.cost)} đ`;
      rowsHtml += `<tr class="grp"><td colspan="5"><div class="gw"><span>${monthLabel(m)}</span><span class="gs">${gs}</span></div></td></tr>`;
      cardsHtml += `<div class="gh"><span>${monthLabel(m)}</span><span class="gs">${gs}</span></div>`;
    }
    const c = lotCost(l);
    rowsHtml +=
      `<tr><td>${fmtDay(l.date)}</td><td>${num(l.chi, 3)}</td><td>${vnd(l.price)}</td><td><b>${vnd(c)}</b></td>` +
      `<td class="act"><button type="button" class="link-btn" data-a="edit" data-id="${esc(l.id)}" aria-label="Sửa lần mua ngày ${fmtDay(l.date)}">Sửa</button>` +
      `<button type="button" class="link-btn del" data-a="del" data-id="${esc(l.id)}" aria-label="Xoá lần mua ngày ${fmtDay(l.date)}">Xoá</button></td></tr>`;
    cardsHtml +=
      '<div class="tx"><button type="button" class="tx-head" aria-expanded="false">' +
      `<span class="tx-date">${fmtDay(l.date)}</span>` +
      `<span class="tx-total">${vnd(c)}<span class="cur">đ</span></span>` +
      `<span class="tx-sub"><span>${num(l.chi, 3)} chỉ × ${vnd(l.price)} đ/chỉ</span>${icon('chev', 'tx-chev')}</span></button>` +
      `<div class="tx-detail"><div class="tx-in"><div class="tx-act"><button type="button" class="btn secondary" data-a="edit" data-id="${esc(l.id)}" aria-label="Sửa lần mua ngày ${fmtDay(l.date)}">${icon('edit')}Sửa</button>` +
      `<button type="button" class="btn secondary" data-a="del" data-id="${esc(l.id)}" aria-label="Xoá lần mua ngày ${fmtDay(l.date)}">${icon('del')}Xoá</button></div></div></div></div>`;
  }

  body.innerHTML = rowsHtml;
  $('lots-list').innerHTML = cardsHtml;
  fxFirst($('lots-list'), 'lots-list');

  const footLabel =
    lotsMonth === 'all'
      ? `Tổng (${view.length} lần)`
      : `Tổng ${monthLabel(lotsMonth).toLowerCase()} (${view.length} lần)`;
  foot.innerHTML = `<tr><td>${footLabel}</td><td>${num(tv.chi, 3)}</td><td>${vnd(tv.avg)} <span class="avg-note">(bình quân)</span></td><td>${vnd(tv.cost)}</td><td></td></tr>`;

  if (resetScroll) {
    const wrap = body.closest('.tbl-wrap');
    if (wrap) wrap.scrollTop = 0;
    $('lots-list').scrollTop = 0;
  }

  setTiles(
    $('summary'),
    tile({
      label: 'Đang giữ',
      value: `${num(t.chi, 3)} chỉ`,
      sub: luongChi(t.chi),
      icon: 'gold',
      cur: false,
    }) +
      tile({ label: 'Tổng vốn đã bỏ ra', value: vnd(t.cost), icon: 'wallet' }) +
      tile({
        label: 'Giá vốn bình quân',
        value: vnd(t.avg),
        sub: `đ/chỉ · ${vnd(t.avg * 10)} đ/lượng`,
        icon: 'target',
        cur: false,
      }),
    'summary',
  );
}

el.lotsMonth.addEventListener('change', () => {
  lotsMonth = el.lotsMonth.value;
  renderLots(true);
});
function stepLotsMonth(dir) {
  const next = stepMonth(collectMonths(lots()), lotsMonth, dir);
  if (next) {
    lotsMonth = next;
    renderLots(true);
  }
}
el.lotsOlder.addEventListener('click', () => stepLotsMonth(1));
el.lotsNewer.addEventListener('click', () => stepLotsMonth(-1));

/* ===================== Giá SJC ===================== */
async function getJson(url) {
  const r = await fetch(url);
  if (r.ok) return r.json();
  let body = {};
  try {
    body = await r.json();
  } catch {
    body = {};
  }
  throw new Error(body.error ? `${body.error} [HTTP ${r.status}]` : `HTTP ${r.status}`);
}

async function loadSjc(manual = false) {
  const btn = $btn('sjc-reload');
  btn.disabled = true;
  sjc.loading = true;
  if (!sjc.ring) renderSjc();
  try {
    const [cur, hist] = await Promise.all([
      getJson(`${API}/current?ids=${RING_ID}`),
      getJson(`${API}/history?id=${HIST_ID}&days=${DAYS}`),
    ]);
    sjc.ring = (cur.items || [])[0] || null;
    sjc.updatedAt = cur.updatedAt || '';
    sjc.hist = hist;
    sjc.error = '';
  } catch (e) {
    sjc.error = e && e.message ? e.message : String(e);
  } finally {
    sjc.loading = false;
    btn.disabled = false;
    renderSjc();
    renderHist();
    renderPL();
    if (manual === true) {
      if (sjc.error) toast(`Không tải được giá SJC: ${sjc.error}`, 'err');
      else toast('Đã cập nhật giá vàng SJC.', 'ok');
    }
  }
}

function renderSjc() {
  const err = $('sjc-err');
  err.hidden = !sjc.error;
  err.textContent = sjc.error
    ? `Không tải được giá SJC (${sjc.error}). Bạn vẫn có thể nhập giá tự nhập ở phần Tính lãi lỗ.`
    : '';
  const sub = $('sjc-sub');
  const tiles = $('sjc-tiles');
  if (!sjc.ring) {
    const waiting = Boolean(sjc.loading && !sjc.error);
    sub.textContent = waiting ? 'Đang tải giá…' : 'Chưa có dữ liệu giá';
    tiles.innerHTML = waiting ? skeletonTiles(2) : '';
    return;
  }
  sub.textContent = `Cập nhật lúc ${sjc.updatedAt} · đơn vị: đ/lượng (1 lượng = 10 chỉ)`;
  setTiles(
    tiles,
    tile({
      label: 'Mua vào',
      value: vnd(sjc.ring.buy),
      sub: `đ/lượng · ${vnd(sjc.ring.buy / 10)} đ/chỉ`,
      icon: 'down',
      cur: false,
    }) +
      tile({
        label: 'Bán ra',
        value: vnd(sjc.ring.sell),
        sub: `đ/lượng · ${vnd(sjc.ring.sell / 10)} đ/chỉ`,
        icon: 'up',
        cur: false,
      }),
    'sjc-tiles',
  );
}

function renderHist() {
  const token = ++histToken;
  if (histChart) {
    histChart.destroy();
    histChart = null;
  }
  const h = sjc.hist;
  const pts = (h && h.points) || [];
  const box = $('hist-box');
  const canvas = $('hist-chart');
  const old = box.querySelector('.chart-empty');
  if (old) old.remove();

  $('hist-body').innerHTML = pts
    .slice()
    .reverse()
    .map((p) => `<tr><td>${fmtStamp(p.t, true)}</td><td>${vnd(p.buy)}</td><td>${vnd(p.sell)}</td></tr>`)
    .join('');

  if (!pts.length) {
    canvas.style.display = 'none';
    $('hist-change').textContent = '';
    const d = document.createElement('div');
    d.className = 'chart-empty';
    d.innerHTML = emptyHtml(sjc.error ? 'Không tải được dữ liệu biểu đồ.' : 'Chưa có dữ liệu.');
    box.appendChild(d);
    chartWidth(box, 0);
    return;
  }

  canvas.style.display = '';
  chartWidth(box, DAYS * 26 + 80);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const dlt = last.sell - first.sell;
  const pctPart = first.sell > 0 ? ` (${pct((dlt / first.sell) * 100)})` : '';
  $('hist-change').innerHTML =
    `Giá bán ra ${DAYS} ngày qua: <b>${delta(dlt, ' đ')}${pctPart}</b> · từ ${vnd(first.sell)} đến ${vnd(last.sell)} đ/lượng`;

  loadChart()
    .then(() => {
      if (token !== histToken) return;
      if (histChart) {
        histChart.destroy();
        histChart = null;
      }
      const series = (label, color, key, dash) => ({
        label,
        color,
        dash,
        data: pts.map((p) => ({ x: p.t, y: p[key] })),
      });
      const sellSeries = series('Bán ra', cssVar('--s1'), 'sell');
      sellSeries.area = true;
      histChart = lineChart(canvas, {
        datasets: [sellSeries, series('Mua vào', cssVar('--s2'), 'buy', [8, 5])],
        xMin: first.t,
        xMax: last.t,
        xFmt: (v) => fmtStamp(v, false),
        tipTitle: (x) => fmtStamp(x, true),
      });
    })
    .catch(() => {
      if (token !== histToken) return;
      canvas.style.display = 'none';
      const d2 = document.createElement('div');
      d2.className = 'chart-empty';
      d2.innerHTML = emptyHtml('Không tải được thư viện biểu đồ.');
      box.appendChild(d2);
      chartWidth(box, 0);
    });
}

$('hist-toggle').addEventListener('click', function () {
  const table = $('hist-table');
  const box = $('hist-box');
  const showTable = table.hidden;
  table.hidden = !showTable;
  box.hidden = showTable;
  this.textContent = showTable ? 'Xem biểu đồ' : 'Xem bảng';
  if (!showTable && histChart) histChart.resize();
});
$('sjc-reload').addEventListener('click', () => loadSjc(true));

/* ===================== Lãi lỗ ===================== */
const manual = $in('pl-manual');
moneyInput(manual, () => {
  renderPL();
});

function renderPL(resetScroll = false) {
  const list = lots();
  const t = computeLotTotals(list);
  const m = parseMoney(manual.value);
  const buyLuong = !Number.isNaN(m) && m > 0 ? m : sjc.ring ? sjc.ring.buy : NaN;
  const source = !Number.isNaN(m) && m > 0 ? 'giá tự nhập' : `giá SJC lúc ${sjc.updatedAt}`;
  const body = $('pl-body');
  const foot = $('pl-foot');
  const tiles = $('pl-tiles');
  const haveCurrent = !Number.isNaN(buyLuong);

  $('pl-sub').textContent = haveCurrent
    ? `Theo giá mua vào ${vnd(buyLuong)} đ/lượng (${source})`
    : 'Cần giá hiện tại để tính. Đang chờ giá SJC hoặc hãy nhập giá tự nhập.';

  if (!list.length) {
    el.plHead.hidden = true;
    tiles.innerHTML = '';
    body.innerHTML = `<tr><td colspan="7" class="none">${emptyHtml('Chưa có lần mua nào để tính lãi lỗ.')}</td></tr>`;
    $('pl-list').innerHTML = emptyHtml('Chưa có lần mua nào để tính lãi lỗ.');
    foot.innerHTML = '';
    return;
  }

  const ms = collectMonths(list);
  plMonth = syncMonthPicker(ms, plMonth, el.plMonth, el.plOlder, el.plNewer);
  el.plHead.hidden = false;

  const view = plMonth === 'all' ? list : list.filter((l) => l.date.slice(0, 7) === plMonth);
  const tv = computeLotTotals(view);
  const stats = computeMonthStats(list);
  el.plRangeSub.textContent =
    plMonth === 'all'
      ? `Chi tiết tất cả ${list.length} lần mua (${ms.length} tháng)`
      : `Chi tiết ${monthLabel(plMonth).toLowerCase()} · ${view.length} lần mua`;

  const buyChi = buyLuong / 10;
  const showGroup = plMonth === 'all';
  let curMonth = '';
  let rowsHtml = '';
  let cardsHtml = '';

  for (const l of view.slice().reverse()) {
    const ym = l.date.slice(0, 7);
    if (showGroup && ym !== curMonth) {
      curMonth = ym;
      const mo = stats[ym] || { chi: 0, cost: 0, count: 0 };
      const gs = `${num(mo.chi, 3)} chỉ · vốn ${vnd(mo.cost)} đ`;
      rowsHtml += `<tr class="grp"><td colspan="7"><div class="gw"><span>${monthLabel(ym)}</span><span class="gs">${gs}</span></div></td></tr>`;
      cardsHtml += `<div class="gh"><span>${monthLabel(ym)}</span><span class="gs">${gs}</span></div>`;
    }
    const c = lotCost(l);
    const cells = `<td>${fmtDay(l.date)}</td><td>${num(l.chi, 3)}</td><td>${vnd(l.price)}</td><td>${vnd(c)}</td>`;
    if (!haveCurrent) {
      rowsHtml += `<tr>${cells}<td>—</td><td>—</td><td>—</td></tr>`;
      cardsHtml +=
        `<div class="tx static"><div class="tx-head"><span class="tx-date">${fmtDay(l.date)}<small>${num(l.chi, 3)} chỉ</small></span>` +
        `<span class="tx-total">—</span><span class="tx-sub"><span>Vốn ${vnd(c)}</span></span></div></div>`;
    } else {
      const rowPl = computeLotPL(l, buyChi);
      rowsHtml += `<tr>${cells}<td>${vnd(rowPl.value)}</td><td>${pill(rowPl.pl)}</td><td>${deltaPct(rowPl.pct)}</td></tr>`;
      cardsHtml +=
        `<div class="tx static"><div class="tx-head"><span class="tx-date">${fmtDay(l.date)}<small>${num(l.chi, 3)} chỉ</small></span>` +
        `<span class="tx-total">${pill(rowPl.pl)}</span>` +
        `<span class="tx-sub"><span>Vốn ${vnd(rowPl.cost)} ${icon('to', 'dl')} ${vnd(rowPl.value)}</span>${deltaPct(rowPl.pct)}</span></div></div>`;
    }
  }

  body.innerHTML = rowsHtml;
  $('pl-list').innerHTML = cardsHtml;
  if (resetScroll) {
    const wrap = body.closest('.tbl-wrap');
    if (wrap) wrap.scrollTop = 0;
    $('pl-list').scrollTop = 0;
  }

  if (!haveCurrent) {
    foot.innerHTML = '';
    tiles.innerHTML = '';
    return;
  }

  const viewVal = Math.round(tv.chi * buyChi);
  const viewPl = viewVal - tv.cost;
  const viewPct = tv.cost > 0 ? (viewPl / tv.cost) * 100 : 0;
  const plFootLabel = plMonth === 'all' ? 'Tổng' : `Tổng ${monthLabel(plMonth).toLowerCase()}`;
  foot.innerHTML = `<tr><td>${plFootLabel}</td><td>${num(tv.chi, 3)}</td><td>${vnd(tv.avg)}</td><td>${vnd(tv.cost)}</td><td>${vnd(viewVal)}</td><td>${pill(viewPl)}</td><td>${deltaPct(viewPct)}</td></tr>`;

  const value = Math.round(t.chi * buyChi);
  const pl = value - t.cost;
  const plPct = t.cost > 0 ? (pl / t.cost) * 100 : 0;
  setTiles(
    tiles,
    tile({
      label: 'Giá trị hiện tại',
      value: vnd(value),
      sub: `${num(t.chi, 3)} chỉ × ${vnd(buyChi)} đ/chỉ`,
      icon: 'pie',
    }) +
      tile({ label: 'Lãi / lỗ', value: delta(pl), sub: `${pct(plPct)} so với vốn`, icon: 'trend' }) +
      tile({
        label: 'Giá hoà vốn',
        value: vnd(t.avg),
        sub: `đ/chỉ · giá mua vào hiện tại ${vnd(buyChi)}`,
        icon: 'scale',
        cur: false,
      }),
    'pl-tiles',
  );
}

el.plMonth.addEventListener('change', () => {
  plMonth = el.plMonth.value;
  renderPL(true);
});
function stepPlMonth(dir) {
  const next = stepMonth(collectMonths(lots()), plMonth, dir);
  if (next) {
    plMonth = next;
    renderPL(true);
  }
}
el.plOlder.addEventListener('click', () => stepPlMonth(1));
el.plNewer.addEventListener('click', () => stepPlMonth(-1));

/* ===================== Khởi động ===================== */
backup($('backup'), {
  filename: 'taisanvang-sao-luu.json',
  validate: isValidLot,
  confirmMessage: (arr) =>
    `Thay toàn bộ dữ liệu vàng trên tài khoản bằng ${arr.length} lần mua trong file? Thao tác này không thể hoàn tác.`,
  getAll: () => lots(),
  replaceAll: (arr) => window.PDCloud.replaceAll(COL, arr.map(toItem)),
});

const { authFail } = auth(
  () => {
    resetForm();
    showLotSkeleton();
    loadChart().catch(() => {});
    if (unwatch) unwatch();
    unwatch = window.PDCloud.watch(
      COL,
      (docs) => {
        cache = docs;
        renderLots();
        renderPL();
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
    renderSjc();
    renderHist();
    renderPL();
    loadSjc();
    if (!sjcTimer) sjcTimer = setInterval(() => loadSjc(false), REFRESH_MS);
  },
  () => {
    if (unwatch) {
      unwatch();
      unwatch = null;
    }
    cache = [];
    lotsMonth = '';
    plMonth = '';
    histToken++;
    if (sjcTimer) {
      clearInterval(sjcTimer);
      sjcTimer = null;
    }
    if (histChart) {
      histChart.destroy();
      histChart = null;
    }
  },
);
