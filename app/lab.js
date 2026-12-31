// Điều phối Góc công cụ Điện tử (/lab/): tab trượt mượt 2D, mã màu điện trở 4/5 vạch, điện trở LED và cầu chia áp.

import { initCommandPalette } from './lib/cmdk.js';
import {
  calcLedResistor,
  calcResistor,
  calcVoltageDivider,
  formatOhms,
  RESISTOR_COLORS,
} from './lib/electronics.js';
import { initShootingStars, initSlidingPill, rollNumberText } from './lib/fx.js';
import { initMemeEasterEggs } from './lib/memes.js';
import { initScrollCat } from './lib/scroll-cat.js';

const $ = (id) => document.getElementById(id);
const $in = (id) => /** @type {HTMLInputElement} */ (document.getElementById(id));
const $sel = (id) => /** @type {HTMLSelectElement} */ (document.getElementById(id));

// ===== 1. Thanh tab với viên thuốc trượt mượt 2D & phím mũi tên =====
const tabsWrap = /** @type {HTMLElement | null} */ (document.querySelector('.lab-tabs'));
const tabButtons = /** @type {HTMLButtonElement[]} */ (Array.from(document.querySelectorAll('.lab-tab')));
const tabPanels = /** @type {HTMLElement[]} */ (Array.from(document.querySelectorAll('[role="tabpanel"]')));
const tabPill = initSlidingPill(tabsWrap, '.lab-tab[aria-selected="true"]');

/** @param {string} tabId */
function selectTab(tabId) {
  tabButtons.forEach((btn) => {
    const active = btn.id === tabId;
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
  });
  tabPanels.forEach((panel) => {
    panel.hidden = panel.getAttribute('aria-labelledby') !== tabId;
  });
  tabPill.update();
}

tabButtons.forEach((btn, idx) => {
  btn.addEventListener('click', () => selectTab(btn.id));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = tabButtons[(idx + 1) % tabButtons.length];
      selectTab(next.id);
      next.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = tabButtons[(idx - 1 + tabButtons.length) % tabButtons.length];
      selectTab(prev.id);
      prev.focus();
    }
  });
});

// ===== 2. Công cụ Mã màu điện trở (4/5 vạch) =====
const DIGIT_KEYS_FIRST = ['brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
const DIGIT_KEYS_ALL = ['black', ...DIGIT_KEYS_FIRST];
const MULT_KEYS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'gold', 'silver'];
const TOL_KEYS = ['brown', 'red', 'green', 'blue', 'violet', 'gold', 'silver'];

/** @type {{ bands: 4|5, d1: import('./lib/electronics.js').BandColorKey, d2: import('./lib/electronics.js').BandColorKey, d3: import('./lib/electronics.js').BandColorKey, mult: import('./lib/electronics.js').BandColorKey, tol: import('./lib/electronics.js').BandColorKey }} */
const resState = {
  bands: 4,
  d1: 'brown',
  d2: 'black',
  d3: 'black',
  mult: 'red',
  tol: 'gold',
};

const resValueEl = $('res-value');
const resTolEl = $('res-tol');
const resRangeEl = $('res-range');
const resE12El = $('res-e12');
const resBodyEl = $('res-body');
const svgB1 = $('svg-band-1');
const svgB2 = $('svg-band-2');
const svgB3 = $('svg-band-3');
const svgBM = $('svg-band-m');
const svgBT = $('svg-band-t');
const bandSelectorsEl = $('band-selectors');
const btn4Band = $('btn-4band');
const btn5Band = $('btn-5band');
let prevResText = '';

/**
 * @param {Element | null} el
 * @param {string} colorKey
 */
function setBandSvgColor(el, colorKey) {
  if (!el) return;
  el.setAttribute('class', `res-band band-${colorKey}`);
}

function renderResistor() {
  const is5 = resState.bands === 5;
  btn4Band?.setAttribute('aria-pressed', String(!is5));
  btn5Band?.setAttribute('aria-pressed', String(is5));

  if (resBodyEl) {
    resBodyEl.setAttribute('class', is5 ? 'res-body-5' : 'res-body');
  }
  if (svgB3) {
    if (is5) svgB3.removeAttribute('hidden');
    else svgB3.setAttribute('hidden', '');
  }
  if (svgBM) {
    svgBM.setAttribute('x', is5 ? '234' : '202');
  }
  setBandSvgColor(svgB1, resState.d1);
  setBandSvgColor(svgB2, resState.d2);
  setBandSvgColor(svgB3, resState.d3);
  setBandSvgColor(svgBM, resState.mult);
  setBandSvgColor(svgBT, resState.tol);

  const result = calcResistor(resState);
  if (!result) return;

  rollNumberText(resValueEl, result.formatted, prevResText);
  prevResText = result.formatted;
  if (resTolEl) resTolEl.textContent = `Sai số ${result.tolLabel}`;
  if (resRangeEl) resRangeEl.textContent = `${result.minFormatted} – ${result.maxFormatted}`;
  if (resE12El) resE12El.textContent = result.nearestE12Formatted;

  renderBandSelectors();
}

function renderBandSelectors() {
  if (!bandSelectorsEl) return;
  bandSelectorsEl.textContent = '';

  /** @type {Array<{ field: 'd1'|'d2'|'d3'|'mult'|'tol', title: string, keys: string[] }>} */
  const cols = [
    { field: 'd1', title: 'Vạch 1 (chữ số 1)', keys: DIGIT_KEYS_FIRST },
    { field: 'd2', title: 'Vạch 2 (chữ số 2)', keys: DIGIT_KEYS_ALL },
  ];
  if (resState.bands === 5) {
    cols.push({ field: 'd3', title: 'Vạch 3 (chữ số 3)', keys: DIGIT_KEYS_ALL });
  }
  cols.push(
    { field: 'mult', title: resState.bands === 5 ? 'Vạch 4 (hệ số)' : 'Vạch 3 (hệ số)', keys: MULT_KEYS },
    { field: 'tol', title: resState.bands === 5 ? 'Vạch 5 (sai số)' : 'Vạch 4 (sai số)', keys: TOL_KEYS },
  );

  for (const col of cols) {
    const wrap = document.createElement('div');
    wrap.className = 'band-col';

    const title = document.createElement('div');
    title.className = 'band-col-title';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = col.title;
    const valSpan = document.createElement('span');
    valSpan.className = 'band-col-val';
    valSpan.textContent = RESISTOR_COLORS[resState[col.field]].short;
    title.append(nameSpan, valSpan);

    const grid = document.createElement('div');
    grid.className = 'band-options';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', col.title);

    for (const key of col.keys) {
      const info = RESISTOR_COLORS[/** @type {import('./lib/electronics.js').BandColorKey} */ (key)];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'band-btn';
      btn.setAttribute('aria-pressed', String(resState[col.field] === key));

      const sw = document.createElement('span');
      sw.className = `band-swatch band-${key}`;
      sw.setAttribute('aria-hidden', 'true');

      let suffix = '';
      if (col.field === 'mult') {
        suffix =
          info.mult >= 1e6
            ? ` ×${info.mult / 1e6}M`
            : info.mult >= 1e3
              ? ` ×${info.mult / 1e3}k`
              : ` ×${info.mult}`;
      } else if (col.field === 'tol') {
        suffix = ` ±${info.tol}%`;
      } else {
        suffix = ` (${info.digit})`;
      }

      const txt = document.createElement('span');
      txt.textContent = `${info.short}${suffix}`;
      btn.append(sw, txt);
      btn.addEventListener('click', () => {
        resState[col.field] = /** @type {import('./lib/electronics.js').BandColorKey} */ (key);
        renderResistor();
      });
      grid.appendChild(btn);
    }

    wrap.append(title, grid);
    bandSelectorsEl.appendChild(wrap);
  }
}

btn4Band?.addEventListener('click', () => {
  resState.bands = 4;
  renderResistor();
});
btn5Band?.addEventListener('click', () => {
  resState.bands = 5;
  renderResistor();
});

const RES_PRESETS = {
  220: { d1: 'red', d2: 'red', d3: 'black', mult4: 'brown', mult5: 'black' },
  330: { d1: 'orange', d2: 'orange', d3: 'black', mult4: 'brown', mult5: 'black' },
  '1k': { d1: 'brown', d2: 'black', d3: 'black', mult4: 'red', mult5: 'brown' },
  '4k7': { d1: 'yellow', d2: 'violet', d3: 'black', mult4: 'red', mult5: 'brown' },
  '10k': { d1: 'brown', d2: 'black', d3: 'black', mult4: 'orange', mult5: 'red' },
};

document.querySelectorAll('[data-res-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-res-preset') || '';
    const p = RES_PRESETS[key];
    if (!p) return;
    resState.d1 = p.d1;
    resState.d2 = p.d2;
    resState.d3 = p.d3;
    resState.mult = resState.bands === 5 ? p.mult5 : p.mult4;
    renderResistor();
  });
});

// ===== 3. Công cụ Điện trở hạn dòng LED =====
const ledVcc = $in('led-vcc');
const ledVf = $in('led-vf');
const ledIf = $in('led-if');
const ledCount = $in('led-count');
const ledRE12El = $('led-r-e12');
const ledRExactEl = $('led-r-exact');
const ledIfActualEl = $('led-if-actual');
const ledPowerEl = $('led-power');
const ledAlertEl = $('led-alert');
const schLedVcc = $('sch-led-vcc');
const schLedR = $('sch-led-r');
const schLedI = $('sch-led-i');
let prevLedRText = '';

function renderLed() {
  const vcc = Number.parseFloat(ledVcc.value);
  const vf = Number.parseFloat(ledVf.value);
  const ifMa = Number.parseFloat(ledIf.value);
  const count = Number.parseInt(ledCount.value, 10) || 1;
  const res = calcLedResistor({ vcc, vf, ifMa, count });

  if (schLedVcc) schLedVcc.textContent = Number.isFinite(vcc) ? `${vcc} V` : '—';

  if (!res.ok) {
    if (ledRE12El) ledRE12El.textContent = '—';
    prevLedRText = '';
    if (ledRExactEl) ledRExactEl.textContent = 'Không hợp lệ';
    if (ledIfActualEl) ledIfActualEl.textContent = '—';
    if (ledPowerEl) ledPowerEl.textContent = '—';
    if (schLedR) schLedR.textContent = '—';
    if (schLedI) schLedI.textContent = '—';
    if (ledAlertEl) {
      ledAlertEl.className = 'lab-alert';
      ledAlertEl.textContent = res.error;
      ledAlertEl.hidden = false;
    }
    return;
  }

  rollNumberText(ledRE12El, res.e12Formatted, prevLedRText);
  prevLedRText = res.e12Formatted;
  if (ledRExactEl) ledRExactEl.textContent = `Lý thuyết: ${res.exactFormatted}`;
  if (ledIfActualEl) ledIfActualEl.textContent = res.actualIfFormatted;
  if (ledPowerEl) ledPowerEl.textContent = `${res.powerMwFormatted} · ${res.recommendedWattage}`;
  if (schLedR) schLedR.textContent = res.e12Formatted;
  if (schLedI) schLedI.textContent = res.actualIfFormatted;

  if (ledAlertEl) {
    if (res.warning) {
      ledAlertEl.className = 'lab-alert warn';
      ledAlertEl.textContent = res.warning;
      ledAlertEl.hidden = false;
    } else {
      ledAlertEl.hidden = true;
    }
  }
}

[ledVcc, ledVf, ledIf, ledCount].forEach((el) => {
  el?.addEventListener('input', renderLed);
});

document.querySelectorAll('[data-vcc-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    ledVcc.value = btn.getAttribute('data-vcc-preset') || '5';
    renderLed();
  });
});
document.querySelectorAll('[data-vf-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    ledVf.value = btn.getAttribute('data-vf-preset') || '2';
    renderLed();
  });
});

// ===== 4. Công cụ Cầu chia áp =====
const divVin = $in('div-vin');
const divR1 = $in('div-r1');
const divR2 = $in('div-r2');
const divR1Unit = $sel('div-r1-unit');
const divR2Unit = $sel('div-r2-unit');
const divSwap = $('div-swap');
const divVoutEl = $('div-vout');
const divRatioEl = $('div-ratio');
const divCurrentEl = $('div-current');
const divPowerEl = $('div-power');
const divAlertEl = $('div-alert');
const schDivVin = $('sch-div-vin');
const schDivR1 = $('sch-div-r1');
const schDivR2 = $('sch-div-r2');
const schDivVout = $('sch-div-vout');
let prevDivVoutText = '';

function renderDivider() {
  const vin = Number.parseFloat(divVin.value);
  const r1Ohms = Number.parseFloat(divR1.value) * Number.parseFloat(divR1Unit.value);
  const r2Ohms = Number.parseFloat(divR2.value) * Number.parseFloat(divR2Unit.value);
  const res = calcVoltageDivider({ vin, r1Ohms, r2Ohms });

  if (schDivVin) schDivVin.textContent = Number.isFinite(vin) ? `${vin} V` : '—';
  if (schDivR1) schDivR1.textContent = Number.isFinite(r1Ohms) ? formatOhms(r1Ohms) : '—';
  if (schDivR2) schDivR2.textContent = Number.isFinite(r2Ohms) ? formatOhms(r2Ohms) : '—';

  if (!res.ok) {
    if (divVoutEl) divVoutEl.textContent = '—';
    prevDivVoutText = '';
    if (divRatioEl) divRatioEl.textContent = 'Không hợp lệ';
    if (divCurrentEl) divCurrentEl.textContent = '—';
    if (divPowerEl) divPowerEl.textContent = '—';
    if (schDivVout) schDivVout.textContent = '—';
    if (divAlertEl) {
      divAlertEl.textContent = res.error;
      divAlertEl.hidden = false;
    }
    return;
  }

  rollNumberText(divVoutEl, res.voutFormatted, prevDivVoutText);
  prevDivVoutText = res.voutFormatted;
  if (divRatioEl) divRatioEl.textContent = `Tỉ lệ: ${res.ratioFormatted}`;
  if (divCurrentEl) divCurrentEl.textContent = res.currentFormatted;
  if (divPowerEl) divPowerEl.textContent = res.pTotalMwFormatted;
  if (schDivVout) schDivVout.textContent = res.voutFormatted;
  if (divAlertEl) divAlertEl.hidden = true;
}

[divVin, divR1, divR2].forEach((el) => {
  el?.addEventListener('input', renderDivider);
});
[divR1Unit, divR2Unit].forEach((el) => {
  el?.addEventListener('change', renderDivider);
});
divSwap?.addEventListener('click', () => {
  const tmpVal = divR1.value;
  const tmpUnit = divR1Unit.value;
  divR1.value = divR2.value;
  divR1Unit.value = divR2Unit.value;
  divR2.value = tmpVal;
  divR2Unit.value = tmpUnit;
  renderDivider();
});

const DIV_PRESETS = {
  '5-3v3': { vin: '5', r1: '1', u1: '1000', r2: '2', u2: '1000' },
  '12-3v3': { vin: '12', r1: '27', u1: '1000', r2: '10', u2: '1000' },
  '9-5': { vin: '9', r1: '10', u1: '1000', r2: '10', u2: '1000' },
};
document.querySelectorAll('[data-div-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = DIV_PRESETS[btn.getAttribute('data-div-preset') || ''];
    if (!p) return;
    divVin.value = p.vin;
    divR1.value = p.r1;
    divR1Unit.value = p.u1;
    divR2.value = p.r2;
    divR2Unit.value = p.u2;
    renderDivider();
  });
});

renderResistor();
renderLed();
renderDivider();
initMemeEasterEggs({ page: 'lab' });
initCommandPalette();
initShootingStars();
initScrollCat();
