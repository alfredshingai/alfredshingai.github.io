/* Alfred Shingai — the cleaning pipeline.
   Nine raw rows and five states: raw, trim, type, dedupe, chart. One number, p,
   runs from 0 to 4 and everything on screen is a pure function of it, so the demo
   can play forward, jump back or hold still and look the same each time.
   Without GSAP, or with reduced motion, the steps switch instantly — and reduced
   motion starts on the finished chart. The data is an illustrative sample. */
(function () {
  'use strict';
  var root = document.querySelector('[data-pipeline]');
  if (!root) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = !!window.gsap;

  var HEAD = ['market', 'commodity', 'price', 'date', ''];
  // per step: nine entries of { c: [market, commodity, price, date], why }, or null once the row is gone
  var raw = [
    { c: ['Harare ', 'Maize ', '1250', '2026-01-04'], why: 'trailing space' },
    { c: ['harare', 'maize', '1250', '04/01/2026'], why: 'duplicate' },
    { c: ['HARARE', 'Maize', '', '2026-01-04'], why: 'blank price' },
    { c: ['Bulawayo', 'Maize', '1280', '05/01/2026'], why: 'slash date' },
    { c: ['', 'Maize', '1250', '2026-01-04'], why: 'blank market' },
    { c: ['Mutare ', 'beans', '2,100', '2026-01-05'], why: 'text price' },
    { c: ['Harare', 'Maize ', '1350', '2026-01-05'], why: '' },
    { c: [' Gweru', 'Maize', '1300', '2026-01-04'], why: 'leading space' },
    { c: ['mutare', 'Beans', '2100', '2026-01-05'], why: 'duplicate' }
  ];
  var trim = [
    { c: ['Harare', 'Maize', '1250', '2026-01-04'], why: '' },
    { c: ['Harare', 'Maize', '1250', '04/01/2026'], why: 'slash date' },
    { c: ['Harare', 'Maize', '', '2026-01-04'], why: 'blank price' },
    { c: ['Bulawayo', 'Maize', '1280', '05/01/2026'], why: 'slash date' },
    { c: ['', 'Maize', '1250', '2026-01-04'], why: 'blank market' },
    { c: ['Mutare', 'Beans', '2,100', '2026-01-05'], why: 'text price' },
    { c: ['Harare', 'Maize', '1350', '2026-01-05'], why: '' },
    { c: ['Gweru', 'Maize', '1300', '2026-01-04'], why: '' },
    { c: ['Mutare', 'Beans', '2100', '2026-01-05'], why: 'duplicate' }
  ];
  var type = [
    trim[0],
    { c: ['Harare', 'Maize', '1250', '2026-01-04'], why: 'duplicate' },
    trim[2],
    { c: ['Bulawayo', 'Maize', '1280', '2026-01-05'], why: '' },
    trim[4],
    { c: ['Mutare', 'Beans', '2100', '2026-01-05'], why: '' },
    trim[6], trim[7], trim[8]
  ];
  var clean = [type[0], null, null, type[3], null, type[5], type[6], type[7], null];
  var STATES = [raw, trim, type, clean, clean];
  var CHROME = [
    { badge: '2 duplicates · 2 incomplete · 3 formats', ok: false, note: 'nine rows as they arrived. illustrative sample.' },
    { badge: '2 duplicates · 2 incomplete · 2 formats', ok: false, note: 'stripped stray spaces and fixed case' },
    { badge: '2 duplicates · 2 incomplete', ok: false, note: 'parsed “2,100” to 2100 and 04/01/2026 to 2026-01-04 (day first, as Zimbabwe writes it)' },
    { badge: '5 rows · 0 issues', ok: true, note: 'dropped two duplicates and two incomplete rows' },
    { badge: '5 rows · 0 issues', ok: true, note: 'five clean rows, plotted; the dashed line is their mean' }
  ];

  var buttons = [].slice.call(root.querySelectorAll('[data-step]'));
  var badge = root.querySelector('[data-badge]');
  var note = root.querySelector('[data-note]');
  var play = root.querySelector('[data-play]');
  var view = root.querySelector('.pipe-view');
  var grid = null, rows = [], bars = [], chart = null;

  function cell(role, cls) {
    var el = document.createElement('span');
    el.setAttribute('role', role);
    if (cls) el.className = cls;
    return el;
  }
  function build() {
    grid = document.createElement('div');
    grid.className = 'pipe-grid';
    grid.setAttribute('role', 'table');
    grid.setAttribute('aria-label', 'maize_prices_raw.csv');
    var head = cell('row');
    head.style.borderBottom = '0';
    HEAD.forEach(function (name) { var th = cell('columnheader'); th.textContent = name; head.appendChild(th); });
    grid.appendChild(head);
    raw.forEach(function (state) {
      var row = cell('row');
      var cells = [];
      for (var i = 0; i < 5; i++) {
        var td = cell('cell', i === 2 ? 'num' : i === 4 ? 'why' : '');
        // filled before measuring: an empty cell is only as tall as its padding
        td.textContent = i < 4 ? state.c[i] : state.why;
        row.appendChild(td); cells.push(td);
      }
      grid.appendChild(row);
      rows.push({ el: row, cells: cells, h: 0 });
    });
    var table = root.querySelector('.pipe-table');
    if (table) table.remove();
    view.insertBefore(grid, view.firstChild);
    measure();
  }
  function measure() {
    rows.forEach(function (row) {
      row.el.style.height = '';
      row.h = row.el.offsetHeight;
    });
  }

  // the last step: latest maize price per market, in the cleaned table.
  // Drawn in CSS pixels, so the type stays the same size on a phone and a desktop.
  function buildChart() {
    var data = [['Harare', 1350], ['Gweru', 1300], ['Bulawayo', 1280]];
    var mean = Math.round(data.reduce(function (s, d) { return s + d[1]; }, 0) / data.length);
    var NS = 'http://www.w3.org/2000/svg';
    chart = root.querySelector('[data-chart]');
    var vw = Math.max(240, chart.clientWidth || 360), vh = Math.max(190, chart.clientHeight || 200);
    chart.setAttribute('viewBox', '0 0 ' + vw + ' ' + vh);
    chart.replaceChildren();
    bars = [];
    function el(name, attrs, text) {
      var node = document.createElementNS(NS, name);
      for (var k in attrs) node.setAttribute(k, attrs[k]);
      if (text) node.textContent = text;
      chart.appendChild(node);
      return node;
    }
    var top = Math.max(0, (vh - 190) / 2), x0 = Math.min(86, vw * 0.28), span = vw - x0 - 78, max = 1500;
    el('text', { x: 0, y: top + 14 }, 'latest maize price per market');
    data.forEach(function (d, i) {
      var y = top + 34 + i * 44, w = d[1] / max * span;
      el('text', { x: 0, y: y + 15 }, d[0]);
      bars.push(el('rect', { class: 'bar', x: x0, y: y, width: w, height: 22, rx: 3 }));
      el('text', { class: 'val', x: x0 + w + 8, y: y + 15 }, d[1].toLocaleString('en-US'));
    });
    var mx = x0 + mean / max * span;
    el('line', { class: 'mean', x1: mx, x2: mx, y1: top + 22, y2: top + 164 });
    el('text', { x: mx, y: top + 186, 'text-anchor': 'middle' }, 'mean ' + mean.toLocaleString('en-US'));
  }

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function isBad(value, column, step) {
    if (value === '') return true;
    if (column === 2) return step < 2 && !/^\d+(\.\d+)?$/.test(value);
    if (column === 3) return step < 2 && !/^\d{4}-\d{2}-\d{2}$/.test(value);
    return step === 0 && value !== value.trim();
  }

  var S = { p: 0 };
  function apply(p) {
    p = Math.max(0, Math.min(4, p));
    var k = Math.min(3, Math.floor(p)), f = p - k;
    var swapped = f >= 0.4;
    rows.forEach(function (row, i) {
      var now = STATES[k][i], next = STATES[Math.min(4, k + 1)][i];
      var keep = next ? 1 : 1 - clamp01((f - 0.4) / 0.55);
      var shown = now && keep > 0;
      row.el.style.display = shown ? '' : 'none';
      if (!shown) return;
      row.el.style.height = (row.h * keep).toFixed(1) + 'px';
      row.el.style.opacity = keep.toFixed(2);
      var cur = swapped && next ? next : now;
      for (var c = 0; c < 4; c++) {
        var value = cur.c[c], td = row.cells[c];
        var changes = next && next.c[c] !== now.c[c];
        td.textContent = value === '' ? '—' : value;
        td.classList.toggle('hot', changes && f > 0.03 && f < 0.72);
        td.classList.toggle('warn', isBad(value, c, swapped ? k + 1 : k));
      }
      row.cells[4].textContent = cur.why;
      row.cells[4].classList.toggle('ok', !cur.why && k >= 3);
    });
    // the chart rises as the table steps aside
    var c = clamp01(p - 3);
    grid.style.opacity = (1 - clamp01((c - 0.3) / 0.35)).toFixed(2);
    chart.style.opacity = clamp01((c - 0.45) / 0.2).toFixed(2);
    bars.forEach(function (bar, i) { bar.style.transform = 'scaleX(' + clamp01((c - 0.5 - i * 0.1) / 0.35).toFixed(3) + ')'; });

    var at = swapped ? k + 1 : k;
    buttons.forEach(function (b, i) { b.setAttribute('aria-selected', String(i === at)); });
    badge.textContent = CHROME[at].badge;
    badge.classList.toggle('ok', CHROME[at].ok);
    note.textContent = CHROME[at].note;
    play.textContent = p > 3.99 ? 'replay' : 'play';
  }

  var playing = null;
  function goTo(target, user) {
    if (playing) playing.kill();
    if (!hasGsap || reduce) { S.p = target; apply(S.p); return; }
    var full = target > S.p && target - S.p > 3.5;
    playing = gsap.to(S, {
      p: target,
      duration: full ? 5.6 : Math.max(0.3, Math.abs(target - S.p) * 0.75),
      ease: full ? 'power1.inOut' : 'power2.inOut',
      overwrite: true,
      onUpdate: function () { apply(S.p); }
    });
  }

  build();
  buildChart();
  S.p = reduce || !hasGsap ? 4 : 0;
  apply(S.p);

  buttons.forEach(function (button, i) {
    button.addEventListener('click', function () { goTo(i, true); });
    button.addEventListener('keydown', function (e) {
      var to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
      if (to < 0 || to >= buttons.length) return;
      e.preventDefault();
      buttons[to].focus();
      goTo(to, true);
    });
  });
  play.addEventListener('click', function () {
    if (S.p > 3.99) { if (playing) playing.kill(); S.p = 0; apply(0); }
    goTo(4, true);
  });

  // plays itself once, when most of it has scrolled into view
  if (!reduce && hasGsap && 'IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      seen.disconnect();
      if (S.p === 0) goTo(4, false);
    }, { threshold: 0.55 });
    seen.observe(root);
  }

  var resize = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resize);
    resize = setTimeout(function () { measure(); buildChart(); apply(S.p); }, 150);
  });
})();
