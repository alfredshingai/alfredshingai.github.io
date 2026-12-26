/* Alfred Shingai — the small drawings beside each project.
   Each one is drawn from the project's own facts: a real price series, a real map,
   a real method. Anything not taken from data says so in its caption. Static SVG,
   in the HTML's place without script-side effects; with GSAP the strokes draw and
   the marks pop as each drawing scrolls in. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var animated = !!window.gsap && !!window.ScrollTrigger && !reduce;
  var W = 260, H = 150;

  function make(host) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('focusable', 'false');
    host.appendChild(svg);
    return svg;
  }
  function add(svg, name, attrs, text) {
    var el = document.createElementNS(NS, name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (text) el.textContent = text;
    svg.appendChild(el);
    return el;
  }
  function caption(host, text) {
    var c = document.createElement('figcaption');
    c.className = 'gfx-cap mono';
    c.textContent = text;
    host.appendChild(c);
  }
  function fmt(value) { return Number(value).toFixed(2); }

  /* SokoData: the real national average of maize meal, one point a month */
  function soko(host) {
    var data = window.HERO_PRICES;
    if (!data || !data.series) { host.remove(); return; }
    var rows = data.series.rows, svg = make(host);
    var values = rows.map(function (r) { return r[1]; });
    var lo = Math.min.apply(null, values), hi = Math.max.apply(null, values);
    var x = function (i) { return 14 + i / (rows.length - 1) * (W - 30); };
    var y = function (v) { return 112 - (v - lo) / Math.max(1e-9, hi - lo) * 84; };
    var line = rows.map(function (r, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r[1]).toFixed(1); }).join(' ');
    add(svg, 'path', { class: 'area', d: line + ' L' + x(rows.length - 1).toFixed(1) + ' 112 L' + x(0).toFixed(1) + ' 112 Z' });
    add(svg, 'line', { class: 'rule', x1: 14, x2: W - 16, y1: 112, y2: 112 });
    add(svg, 'path', { class: 'signal draw', d: line, pathLength: 1 });
    var last = rows[rows.length - 1];
    add(svg, 'circle', { class: 'fill-signal pop', cx: x(rows.length - 1), cy: y(last[1]), r: 3 });
    add(svg, 'text', { class: 'strong', x: W - 16, y: y(last[1]) - 9, 'text-anchor': 'end' }, fmt(last[1]) + ' USD/kg');
    add(svg, 'text', { x: 14, y: 128 }, rows[0][0]);
    add(svg, 'text', { x: W - 16, y: 128, 'text-anchor': 'end' }, last[0]);
    caption(host, 'national average, monthly · WFP via HDX');
  }

  /* Crisis Baseline Kit: the continent it covers */
  function cbk(host) {
    var data = window.AFRICA;
    if (!data) { host.remove(); return; }
    var svg = make(host), k = 1.95;
    var px = function (lon) { return (lon + 19.5) * k + 48; };
    var py = function (lat) { return (37.8 - lat) * k + 1; };
    var d = '';
    data.countries.forEach(function (c) {
      c.rings.forEach(function (ring) {
        d += ring.map(function (p, i) { return (i ? 'L' : 'M') + px(p[0]).toFixed(1) + ' ' + py(p[1]).toFixed(1); }).join(' ') + 'Z';
      });
    });
    add(svg, 'path', { class: 'ink draw', d: d, pathLength: 1, 'stroke-linejoin': 'round' });
    data.dots.forEach(function (dot) {
      var home = dot[0] === 'ZWE';
      add(svg, 'circle', { class: 'fill-signal pop', cx: px(dot[3]), cy: py(dot[2]), r: home ? 3 : 1.7 });
    });
    caption(host, 'Natural Earth · 54 countries');
  }

  /* Who Builds Africa: how one claim is sourced */
  function wba(host) {
    var svg = make(host), bw = 62, bh = 30, by = 38;
    var boxes = ['source', 'passage', 'claim'];
    boxes.forEach(function (label, i) {
      var x = 6 + i * 86;
      add(svg, 'rect', { class: 'ink pop', x: x, y: by, width: bw, height: bh, rx: 5 });
      add(svg, 'text', { class: 'strong', x: x + bw / 2, y: by + 19, 'text-anchor': 'middle' }, label);
      if (i) add(svg, 'path', { class: 'signal draw', d: 'M' + (x - 21) + ' 53 H' + (x - 4) + ' M' + (x - 8) + ' 49.5 L' + (x - 4) + ' 53 L' + (x - 8) + ' 56.5', pathLength: 1 });
    });
    // the claim is only as good as what stands behind it
    add(svg, 'path', { class: 'signal draw', d: 'M205 68 V86', pathLength: 1 });
    add(svg, 'rect', { class: 'fill-signal pop', x: 153, y: 88, width: 104, height: 18, rx: 9 });
    add(svg, 'text', { class: 'on-signal', x: 205, y: 100.5, 'text-anchor': 'middle' }, 'evidence strength');
    caption(host, 'every claim, traced to its source');
  }

  /* StatLab Zim: what the lab does to a column. Illustrative sample, said so. */
  function statlab(host) {
    var svg = make(host);
    var seed = 7, rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    var bins = new Array(15).fill(0);
    for (var i = 0; i < 220; i++) {
      var u = rnd() || 1e-6, v = rnd() || 1e-6, z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      var b = Math.floor((z + 3.75) / 0.5);
      if (b >= 0 && b < 15) bins[b]++;
    }
    var top = Math.max.apply(null, bins), x0 = 12, bw = (W - 24) / 15;
    bins.forEach(function (n, j) {
      var hgt = n / top * 78;
      add(svg, 'rect', { class: 'fill-noise pop', x: x0 + j * bw + 1.5, y: 112 - hgt, width: bw - 3, height: hgt, rx: 1.5 });
    });
    var curve = '';
    for (var t = 0; t <= 60; t++) {
      var zz = -3.75 + t / 60 * 7.5;
      var yy = 112 - Math.exp(-zz * zz / 2) * 82;
      curve += (t ? 'L' : 'M') + (x0 + (zz + 3.75) / 0.5 * bw).toFixed(1) + ' ' + yy.toFixed(1);
    }
    add(svg, 'line', { class: 'rule', x1: x0, x2: W - 12, y1: 112, y2: 112 });
    add(svg, 'path', { class: 'signal draw', d: curve, pathLength: 1 });
    add(svg, 'text', { x: W / 2, y: 128, 'text-anchor': 'middle' }, 'x̄ = 0 · σ = 1');
    caption(host, 'illustrative sample');
  }

  /* Fundo: documents in, study material out, reviewed on the SM-2 schedule */
  function fundo(host) {
    var svg = make(host), x = 8, gap = 29;
    ['documents', 'notes', 'cards', 'quizzes'].forEach(function (label, i) {
      add(svg, 'text', { class: 'big', x: x, y: 44 }, label);
      var w = label.length * 6;                      // Space Mono at 10px
      if (i < 3) add(svg, 'path', { class: 'signal draw', d: 'M' + (x + w + 4) + ' 40.5 H' + (x + w + gap - 4) + ' M' + (x + w + gap - 8) + ' 37 L' + (x + w + gap - 4) + ' 40.5 L' + (x + w + gap - 8) + ' 44', pathLength: 1 });
      x += w + gap;
    });
    // the review gaps grow: one day, six days, then each interval times the easiness factor
    add(svg, 'line', { class: 'rule', x1: 8, x2: W - 8, y1: 92, y2: 92 });
    [['1 day', 14, 'start'], ['6 days', 92, 'middle'], ['× EF', 196, 'middle']].forEach(function (t) {
      add(svg, 'circle', { class: 'fill-signal pop', cx: t[1], cy: 92, r: 2.6 });
      add(svg, 'text', { class: 'strong', x: t[1], y: 110, 'text-anchor': t[2] }, t[0]);
    });
    add(svg, 'text', { x: W - 8, y: 136, 'text-anchor': 'end' }, 'each review pushes the next one further');
    caption(host, 'SM-2 spaced repetition');
  }

  /* mini-polaris: three tasks, each built the same way */
  function polaris(host) {
    var svg = make(host);
    var cols = [148, 196, 242], names = ['starter', 'fixtures', 'rubric'];
    var rows = ['statlab crash', 'ziG false spikes', 'source-less claim'];
    cols.forEach(function (cx, j) { add(svg, 'text', { x: cx, y: 24, 'text-anchor': 'middle' }, names[j]); });
    rows.forEach(function (label, i) {
      var cy = 48 + i * 30;
      add(svg, 'text', { class: 'strong', x: 0, y: cy + 3.5 }, label);
      cols.forEach(function (cx) {
        add(svg, 'rect', { class: 'ink pop', x: cx - 10, y: cy - 10, width: 20, height: 20, rx: 4 });
        add(svg, 'path', { class: 'signal draw', d: 'M' + (cx - 5.5) + ' ' + (cy + 1) + ' L' + (cx - 1.5) + ' ' + (cy + 5) + ' L' + (cx + 5.5) + ' ' + (cy - 5), pathLength: 1 });
      });
    });
    caption(host, '3 tasks · 0–100 rubric · graded in CI');
  }

  var DRAWINGS = { soko: soko, cbk: cbk, wba: wba, statlab: statlab, fundo: fundo, polaris: polaris };
  document.querySelectorAll('.gfx[data-gfx]').forEach(function (host) {
    var draw = DRAWINGS[host.getAttribute('data-gfx')];
    if (draw) draw(host);
    if (!animated || !host.firstChild) return;
    var strokes = host.querySelectorAll('.draw'), pops = host.querySelectorAll('.pop');
    if (strokes.length) gsap.set(strokes, { strokeDasharray: 1, strokeDashoffset: 1 });
    if (pops.length) gsap.set(pops, { transformOrigin: '50% 50%', scale: 0 });
    ScrollTrigger.create({
      trigger: host, start: 'top 88%', once: true,
      onEnter: function () {
        var tl = gsap.timeline();
        if (strokes.length) tl.to(strokes, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', stagger: 0.08 }, 0);
        if (pops.length) tl.to(pops, { scale: 1, duration: 0.45, ease: 'power2.out', stagger: { each: 0.03, from: 'start' } }, 0.1);
      }
    });
  });
  if (window.ScrollTrigger && document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
