// Tiện ích nạp lười và vẽ biểu đồ Chart.js cho /chitieu và /taisanvang.

import { num, vnd } from './format.js';
import { cssVar, reduceMotion } from './ui.js';

let chartPromise = null;

export function loadChart() {
  if (window.Chart) return Promise.resolve(window.Chart);
  if (chartPromise) return chartPromise;
  chartPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/app/vendor/chart.umd.js';
    s.async = true;
    s.onload = () => resolve(window.Chart);
    s.onerror = (e) => {
      chartPromise = null;
      reject(e);
    };
    document.body.appendChild(s);
  });
  return chartPromise;
}

export function chartWidth(box, px) {
  if (!px) {
    box.style.removeProperty('--cw');
    return;
  }
  box.style.setProperty('--cw', `${px}px`);
  const sc = box.parentNode;
  if (sc && sc.classList && sc.classList.contains('chart-scroll')) {
    const go = () => {
      sc.scrollLeft = sc.scrollWidth;
    };
    requestAnimationFrame(() => {
      go();
      setTimeout(go, 150);
    });
  }
}

export function hatch(color) {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const x = c.getContext('2d');
  x.strokeStyle = color;
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(-2, 10);
  x.lineTo(10, -2);
  x.moveTo(-2, 2);
  x.lineTo(2, -2);
  x.moveTo(6, 10);
  x.lineTo(10, 6);
  x.stroke();
  return x.createPattern(c, 'repeat');
}

export function lineChart(canvas, opt) {
  const ink2 = cssVar('--ink-2');
  const grid = cssVar('--grid');
  const surface = cssVar('--surface');
  const crosshair = {
    id: 'pdCrosshair',
    afterDatasetsDraw(c) {
      const a = c.tooltip && c.tooltip.getActiveElements();
      if (!a || !a.length) return;
      const x = a[0].element.x;
      const ctx = c.ctx;
      ctx.save();
      ctx.strokeStyle = ink2;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, c.chartArea.top);
      ctx.lineTo(x, c.chartArea.bottom);
      ctx.stroke();
      ctx.restore();
    },
  };

  const datasets = opt.datasets.map((d) => ({
    label: d.label,
    data: d.data,
    borderColor: d.color,
    backgroundColor: d.area
      ? (ctx) => {
          const a = ctx.chart.chartArea;
          if (!a) return 'rgba(255,255,255,0)';
          const gr = ctx.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom);
          gr.addColorStop(0, 'rgba(255,255,255,.18)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          return gr;
        }
      : d.color,
    fill: d.area ? 'start' : false,
    borderWidth: 2.5,
    borderDash: d.dash || [],
    tension: 0,
    stepped: d.stepped || false,
    pointRadius: d.pointRadius !== undefined ? d.pointRadius : opt.points ? 4 : 0,
    pointHoverRadius: 6,
    pointBackgroundColor: d.color,
    pointBorderColor: surface,
    pointBorderWidth: 2,
    pointHoverBorderColor: surface,
    pointHoverBorderWidth: 2,
    spanGaps: true,
  }));

  const xTicks = {
    color: ink2,
    maxRotation: 0,
    maxTicksLimit: 8,
    callback(v) {
      return opt.xFmt(v);
    },
  };
  if (opt.xStep) xTicks.stepSize = opt.xStep;

  return new window.Chart(canvas, {
    type: 'line',
    data: { datasets },
    plugins: [crosshair],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion() ? false : { duration: 700, easing: 'easeOutCubic' },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { right: 12, top: 6 } },
      scales: {
        x: {
          type: 'linear',
          min: opt.xMin,
          max: opt.xMax,
          grid: { display: false },
          border: { color: grid },
          ticks: xTicks,
        },
        y: {
          grid: { color: grid },
          border: { display: false },
          ticks: {
            color: ink2,
            maxTicksLimit: 6,
            callback(v) {
              return num(v / 1e6, 2);
            },
          },
          title: { display: true, text: 'triệu đồng', color: ink2, font: { size: 11 } },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#12111a',
          titleColor: cssVar('--ink'),
          bodyColor: ink2,
          footerColor: ink2,
          borderColor: 'rgba(252,203,224,.35)',
          borderWidth: 1,
          padding: 10,
          boxPadding: 4,
          usePointStyle: true,
          callbacks: {
            title(items) {
              return opt.tipTitle(items[0].parsed.x);
            },
            label(it) {
              if (document.body.classList.contains('privacy-on')) {
                return ` ${it.dataset.label}: •••• đ`;
              }
              return ` ${it.dataset.label}: ${vnd(it.parsed.y)} đ`;
            },
            footer: opt.tipFooter
              ? (items) => (document.body.classList.contains('privacy-on') ? '' : opt.tipFooter(items))
              : undefined,
          },
        },
      },
    },
  });
}

export function barChart(canvas, opt) {
  const ink2 = cssVar('--ink-2');
  const grid = cssVar('--grid');
  return new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels: opt.labels,
      datasets: opt.datasets.map((d) => ({
        label: d.label,
        data: d.data,
        backgroundColor: d.hatch ? hatch(d.color) : d.color,
        borderColor: d.color,
        borderWidth: 1,
        borderRadius: 3,
        maxBarThickness: 22,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion() ? false : { duration: 700, easing: 'easeOutCubic' },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { right: 8, top: 6 } },
      scales: {
        x: {
          grid: { display: false },
          border: { color: grid },
          ticks: { color: ink2, maxRotation: 0, autoSkip: true, maxTicksLimit: 16 },
        },
        y: {
          beginAtZero: true,
          grid: { color: grid },
          border: { display: false },
          ticks: {
            color: ink2,
            maxTicksLimit: 6,
            callback(v) {
              return num(v / 1e6, 2);
            },
          },
          title: { display: true, text: 'triệu đồng', color: ink2, font: { size: 11 } },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#12111a',
          titleColor: cssVar('--ink'),
          bodyColor: ink2,
          borderColor: 'rgba(252,203,224,.35)',
          borderWidth: 1,
          padding: 10,
          boxPadding: 4,
          callbacks: {
            title(items) {
              return opt.tipTitle ? opt.tipTitle(items[0].dataIndex) : items[0].label;
            },
            label(it) {
              if (document.body.classList.contains('privacy-on')) {
                return ` ${it.dataset.label}: •••• đ`;
              }
              return ` ${it.dataset.label}: ${vnd(it.parsed.y)} đ`;
            },
          },
        },
      },
    },
  });
}
