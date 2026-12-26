/* Alfred Shingai — the hero scene and the page-transition rain. No libraries.
   Hand-rolled WebGL2 points plus one 2D overlay canvas.

   The scene tells the site's idea in one move. Three thousand points assemble
   into the AS monogram (identity). As you scroll they disperse: the bright ones
   land on real market prices, one point per record (noise), the rest thin out
   to a haze. Further on, everything settles onto a least-squares trend line
   (signal). A cursor or a finger pushes the points aside and they drift back.

   Discipline: nothing runs under prefers-reduced-motion or without WebGL2 (the
   static mark in the HTML stays); frames are drawn only while the hero is on
   screen, during a transition, or while the pointer is stirring the points;
   the tab being hidden stops the loop; phones draw fewer points at a lower
   pixel ratio. Debug on a real machine with sessionStorage.setItem('bg-force','1'). */
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FORCE = false;
  try { FORCE = sessionStorage.getItem('bg-force') === '1'; } catch (e) {}
  if (reduce && !FORCE) return;

  var hero = document.querySelector('[data-hero]');
  var token = function (name) { return getComputedStyle(doc).getPropertyValue(name).trim(); };

  var scene = document.createElement('canvas');
  scene.className = 'bg-scene';
  scene.setAttribute('aria-hidden', 'true');
  var rain = document.createElement('canvas');
  rain.className = 'bg-rain';
  rain.setAttribute('aria-hidden', 'true');
  document.body.prepend(rain);

  var rctx = rain.getContext('2d');
  var gl = null;
  if (hero) {
    var probe = document.createElement('canvas'), hasGL = false;
    try { hasGL = !!probe.getContext('webgl2'); } catch (e) {}
    if (hasGL) {
      document.body.prepend(scene);
      gl = scene.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
    }
  }
  if (!rctx) { rain.remove(); return; }
  if (gl) doc.classList.add('scene-on');

  var cores = navigator.hardwareConcurrency || 8;
  var memory = navigator.deviceMemory || 8;
  var modest = cores < 4 || memory < 4;

  var raf = 0, running = false, last = 0, frames = 0;
  var mode = 'idle';                 // rain: 'in' | 'out' | 'idle'
  var rainStart = 0, rainSeed = 1, pendingHref = null;
  var heroSeen = true, drawn = false;

  /* ---------- tiny matrix kit (column-major) ---------- */

  function m4Perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), out = new Float32Array(16);
    out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf; out[11] = -1; out[14] = 2 * far * near * nf;
    return out;
  }
  function m4LookAt(eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    var out = new Float32Array(16);
    out[0] = xx; out[1] = yx; out[2] = zx;
    out[4] = xy; out[5] = yy; out[6] = zy;
    out[8] = xz; out[9] = yz; out[10] = zz;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }
  function rgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }

  /* ---------- the digit rain (2D overlay): entry on load, exit before an internal link ---------- */

  var CELL = 24, cols = 0, rows = 0, rainDpr = 1, rainBg = '#000', rainInk = '#888';
  function hash(i, j, s) {
    var x = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function layoutRain() {
    rainDpr = Math.min(window.devicePixelRatio || 1, modest ? 1 : 1.5);
    rain.width = Math.ceil(innerWidth * rainDpr);
    rain.height = Math.ceil(innerHeight * rainDpr);
    rctx.setTransform(rainDpr, 0, 0, rainDpr, 0, 0);
    cols = Math.ceil(innerWidth / CELL) + 1;
    rows = Math.ceil(innerHeight / CELL) + 1;
  }
  // a cell's cover over progress p: entry lifts it, exit lays it back down
  function cover(p, h) {
    return Math.max(0, Math.min(1, 1 - (p - h * 0.55) / 0.25));
  }
  function drawRain(now) {
    var t = (now - rainStart) / 1000;
    var p = Math.min(t / (mode === 'in' ? 1.6 : 0.5), 1);
    rctx.clearRect(0, 0, innerWidth, innerHeight);
    if (p >= 1) {
      if (mode === 'out' && pendingHref) {
        var href = pendingHref;
        pendingHref = null; mode = 'idle';
        window.location.href = href;
        return;
      }
      mode = 'idle';
      return;
    }
    var flick = Math.floor(now / 140);
    rctx.font = '700 ' + Math.round(CELL * 0.5) + "px 'Space Mono', monospace";
    rctx.textAlign = 'center';
    rctx.textBaseline = 'middle';
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        var h = hash(i, j, rainSeed);
        var a = mode === 'in' ? cover(p, h) : cover(1 - p, h);
        if (a <= 0.001) continue;
        rctx.globalAlpha = a;
        rctx.fillStyle = rainBg;
        rctx.fillRect(i * CELL, j * CELL, CELL + 1, CELL + 1);
        if (a > 0.12 && hash(i + 7, j + 3, rainSeed) > 0.45) {
          rctx.globalAlpha = a * 0.8;
          rctx.fillStyle = rainInk;
          rctx.fillText(hash(i, j, rainSeed * 13 + flick) > 0.5 ? '0' : '1', i * CELL + CELL / 2, j * CELL + CELL / 2);
        }
      }
    }
    rctx.globalAlpha = 1;
  }
  function startRain(which) {
    mode = which;
    rainSeed = Math.random() * 100;
    rainStart = performance.now();
    wake();
  }

  /* ---------- the scene ---------- */

  var FOV = 0.62, DIST = 9;
  var N = 0, count = 0, dpr = 1, w = 0, h = 0, upp = 1;
  var ext = { x: 10, y: 6, z: 2 };
  var markPos = [0, 0, 0], markScale = 2, cloudY = 0;
  var fitA = 0.5, fitB = 0.1, real = false;
  var ptProg, lineProg, vao, lineVao, buffers = {}, loc = {}, lineBuf, lineCount = 0;
  var P = new Float32Array(16);
  // eased values; *Target holds where they are going
  var S = { morph: 0, morphTarget: 0, intro: 0, push: 0, px: 0, py: 0, tx: 99, ty: 99, parx: 0, pary: 0 };

  function makeProgram(vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  function locations(program, names) {
    var out = {};
    names.forEach(function (n) { out[n] = gl.getUniformLocation(program, n); });
    return out;
  }

  function initGL() {
    ptProg = makeProgram(
      '#version 300 es\n' +
      'layout(location=0) in vec2 aMark;' +
      'layout(location=1) in vec3 aNoise;' +
      'layout(location=2) in vec3 aSignal;' +
      'layout(location=3) in vec2 aSeedDust;' +
      'uniform mat4 uP; uniform mat4 uV;' +
      'uniform float uMorph; uniform float uIntro; uniform float uTime;' +
      'uniform vec3 uMarkPos; uniform float uMarkScale;' +
      'uniform vec3 uPointer; uniform float uPush;' +
      'uniform float uSize; uniform float uDpr;' +
      'uniform vec3 uColorMark; uniform vec3 uColorNoise; uniform vec3 uColorSignal;' +
      'out vec3 vColor; out float vAlpha;' +
      'const float PI = 3.14159265;' +
      'float hash(float n){ return fract(sin(n) * 43758.5453); }' +
      'void main(){' +
      '  float s = aSeedDust.x; float dust = aSeedDust.y;' +
      '  float w1 = smoothstep(0.0, 1.0, clamp((uMorph - s * 0.4) / 0.6, 0.0, 1.0));' +
      '  float w2 = smoothstep(0.0, 1.0, clamp((uMorph - 1.0 - s * 0.4) / 0.6, 0.0, 1.0));' +
      '  vec3 mark = uMarkPos + vec3(aMark * uMarkScale, (fract(s * 13.7) - 0.5) * 0.06);' +
      '  vec3 p = mix(mark, aNoise, w1);' +
      '  p = mix(p, aSignal, w2);' +
      // spread on the way, so the swarm reads as one move
      '  float trip = sin(w1 * PI) + sin(w2 * PI);' +
      '  p += vec3(sin(s * 61.0), cos(s * 47.0), sin(s * 29.0)) * trip * (0.35 + dust * 0.5);' +
      '  p += vec3(sin(uTime * 0.7 + s * 40.0), cos(uTime * 0.5 + s * 23.0), sin(uTime * 0.3 + s * 71.0)) * (0.014 + dust * 0.03);' +
      // load: assemble from a scattered shell
      '  float k = smoothstep(0.0, 1.0, clamp((uIntro - s * 0.5) / 0.5, 0.0, 1.0));' +
      '  vec3 from = vec3(hash(s + 0.1) - 0.5, hash(s + 0.2) - 0.5, hash(s + 0.3) - 0.5) * vec3(18.0, 11.0, 7.0);' +
      '  p = mix(from, p, k);' +
      '  vec2 d = p.xy - uPointer.xy;' +
      '  float dist = length(d);' +
      '  float push = uPush * (1.0 - smoothstep(0.0, 1.5, dist));' +
      '  p.xy += d / max(dist, 0.001) * push * 1.1;' +
      '  vec4 mv = uV * vec4(p, 1.0);' +
      '  gl_Position = uP * mv;' +
      '  float depth = 9.0 / max(-mv.z, 0.1);' +
      '  gl_PointSize = uSize * uDpr * depth * (0.6 + 0.7 * fract(s * 7.0)) * (1.0 - dust * 0.3 * w1) * (1.0 + (1.0 - dust) * 0.55 * w1) * (1.0 + push * 0.8) * (1.0 - w2 * 0.3);' +
      // a data point is brighter than the haze around it; the signal turns everything gold
      '  vec3 col = mix(mix(uColorMark, uColorNoise, w1), uColorSignal, w2);' +
      '  vColor = mix(col, uColorMark, (1.0 - dust) * 0.6 * w1 * (1.0 - w2));' +
      '  vAlpha = mix(mix(0.95, 0.95 - dust * 0.52, w1), 0.95 - dust * 0.42, w2) * (0.5 + 0.5 * k) * (1.0 - w2 * 0.2);' +
      '}',
      '#version 300 es\n' +
      'precision mediump float;' +
      'in vec3 vColor; in float vAlpha;' +
      'uniform float uAlpha; uniform float uSoft;' +
      'out vec4 o;' +
      'void main(){' +
      '  float r = length(gl_PointCoord - 0.5);' +
      // soft disc: 1 at the centre, 0 at the rim (edges in rising order: reversed edges are undefined in GLSL)
      '  float a = 1.0 - smoothstep(0.5 - uSoft, 0.5, r);' +
      '  o = vec4(vColor, a * vAlpha * uAlpha);' +
      '}'
    );
    loc = locations(ptProg, ['uP', 'uV', 'uMorph', 'uIntro', 'uTime', 'uMarkPos', 'uMarkScale', 'uPointer', 'uPush', 'uSize', 'uDpr', 'uColorMark', 'uColorNoise', 'uColorSignal', 'uAlpha', 'uSoft']);
    lineProg = makeProgram(
      '#version 300 es\nlayout(location=0) in vec3 aPos; uniform mat4 uP; uniform mat4 uV; void main(){ gl_Position = uP * (uV * vec4(aPos, 1.0)); }',
      '#version 300 es\nprecision mediump float; uniform vec4 uColor; out vec4 o; void main(){ o = uColor; }'
    );
    loc.lineP = gl.getUniformLocation(lineProg, 'uP');
    loc.lineV = gl.getUniformLocation(lineProg, 'uV');
    loc.lineColor = gl.getUniformLocation(lineProg, 'uColor');
    gl.enable(gl.BLEND);
  }

  function bufferAttribute(vao, index, data) {
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, data.length / count, gl.FLOAT, false, 0, 0);
    return b;
  }

  // Marks, prices and the fit: everything is laid out from the viewport, so this reruns on resize.
  function buildField() {
    var mono = window.HERO_MONOGRAM;
    if (!mono || !mono.n) return false;
    N = Math.min(mono.n, innerWidth < 700 ? 1200 : innerWidth < 1100 ? 2200 : mono.n);
    if (modest) N = Math.min(N, 1100);
    count = N;
    // the caption says how many points there really are on this screen
    var tally = document.querySelector('[data-points]');
    if (tally) tally.textContent = N.toLocaleString('en-US');

    var bin = atob(mono.data), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var marks = new Int16Array(bytes.buffer);

    var src = window.HERO_PRICES;
    var rows = src && Array.isArray(src.rows) ? src.rows : [];
    rows = rows.filter(function (r) { return r && isFinite(r[1]) && r[1] > 0 && typeof r[2] === 'string'; });
    real = rows.length > 0;
    if (!real) {
      var cite = hero.querySelector('[data-stage="b"] cite');
      if (cite) cite.textContent = 'illustrative sample';
    }
    var days = [], markets = [], sorted = [];
    rows.forEach(function (r) {
      if (days.indexOf(r[2]) < 0) days.push(r[2]);
      if (markets.indexOf(r[0]) < 0) markets.push(r[0]);
      sorted.push(r[1]);
    });
    days.sort(); markets.sort(); sorted.sort(function (a, b) { return a - b; });
    var q = function (f) { return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))] : 0; };
    var lo = q(0.05), hi = Math.max(q(0.95), lo * 1.0001);
    var norm = function (v) { return Math.max(-0.1, Math.min(1.1, (v - lo) / (hi - lo))); };

    // least squares of price on time, in normalised units
    fitA = 0.55; fitB = 0.1;
    if (real && days.length > 1) {
      var sx = 0, sy = 0, sxx = 0, sxy = 0;
      rows.forEach(function (r) {
        var x = days.indexOf(r[2]) / (days.length - 1), y = norm(r[1]);
        sx += x; sy += y; sxx += x * x; sxy += x * y;
      });
      var n = rows.length, den = n * sxx - sx * sx;
      fitB = den ? (n * sxy - sx * sy) / den : 0;
      fitA = (sy - fitB * sx) / n;
    }
    var cy = cloudY;                                   // the noise is centred where the mark stood
    var fitY = function (t) { return cy + (fitA + fitB * t - 0.5) * ext.y; };

    var noise = new Float32Array(N * 3), signal = new Float32Array(N * 3), meta = new Float32Array(N * 2), mk = new Float32Array(N * 2);
    for (var k = 0; k < N; k++) {
      var m = k * 2, v = k * 3;
      mk[m] = marks[m] / 10000; mk[m + 1] = marks[m + 1] / 10000;
      var s1 = hash(k, 1, 3), s2 = hash(k, 2, 5), s3 = hash(k, 3, 7), s4 = hash(k, 4, 11);
      var t, p, z, dust;
      if (real) {
        var r = rows[k % rows.length];                 // [market, price, "YYYY-MM-DD"]
        dust = k < rows.length ? 0 : 1;
        t = days.indexOf(r[2]) / Math.max(1, days.length - 1);
        p = norm(r[1]);
        z = markets.indexOf(r[0]) / Math.max(1, markets.length - 1);
      } else {
        dust = k < 260 ? 0 : 1;
        t = s1; p = Math.max(0, Math.min(1, fitA + fitB * s1 + (s2 + s3 - 1) * 0.22)); z = s4;
      }
      // the haze keeps close to the records it came from
      noise[v] = (t - 0.5) * ext.x + (dust ? (s2 - 0.5) * 0.06 * ext.x : 0);
      noise[v + 1] = cy + (p - 0.5) * ext.y + (dust ? (s3 - 0.5) * 0.26 * ext.y : 0);
      noise[v + 2] = (z - 0.5) * ext.z + (dust ? (s4 - 0.5) * 1.4 * ext.z : 0);
      signal[v] = noise[v];
      signal[v + 1] = fitY(t) + (dust ? (s3 - 0.5) * 0.12 * ext.y : (s2 - 0.5) * 0.03 * ext.y);
      signal[v + 2] = (z - 0.5) * ext.z * (dust ? 0.3 : 0.1) + (dust ? (s4 - 0.5) * 0.5 : 0);
      meta[m] = s1; meta[m + 1] = dust;
    }

    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffers.mark = bufferAttribute(vao, 0, mk);
    buffers.noise = bufferAttribute(vao, 1, noise);
    buffers.signal = bufferAttribute(vao, 2, signal);
    buffers.meta = bufferAttribute(vao, 3, meta);

    // trend line and axes, as thin quads (WebGL lines are 1px everywhere)
    var strip = [];
    function quad(x0, y0, x1, y1, th) {
      var dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      var nx = -dy / l * th, ny = dx / l * th;
      strip.push(x0 - nx, y0 - ny, 0, x0 + nx, y0 + ny, 0, x1 - nx, y1 - ny, 0, x1 + nx, y1 + ny, 0);
    }
    quad(-ext.x / 2, fitY(0), ext.x / 2, fitY(1), 0.014);
    var base = cy - ext.y / 2 - 0.22, left = -ext.x / 2 - 0.22;
    quad(left, base, ext.x / 2, base, 0.004);
    quad(left, base, left, cy + ext.y / 2, 0.004);
    lineVao = gl.createVertexArray();
    gl.bindVertexArray(lineVao);
    lineBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    lineCount = strip.length / 3;
    return true;
  }

  function layout() {
    w = innerWidth; h = innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, modest ? 1 : 1.5);
    scene.width = Math.round(w * dpr);
    scene.height = Math.round(h * dpr);
    gl.viewport(0, 0, scene.width, scene.height);
    P = m4Perspective(FOV, w / h, 0.1, 60);
    upp = 2 * Math.tan(FOV / 2) * DIST / h;          // world units per CSS pixel at z = 0
    ext.x = w * upp * 1.12;
    ext.y = h * upp * 0.66;
    ext.z = ext.x * 0.22;
    cloudY = 0;
    if (w < 700) {
      // phones: the mark stands in the band between the words and the caption;
      // the noise then spreads over the whole stage, which by then is empty
      var copy = hero && hero.querySelector('.hero-copy'), cap = hero && hero.querySelector('.hero-caption');
      var top = h * 0.52, bottom = h * 0.86;
      if (copy && cap) { top = copy.offsetTop + copy.offsetHeight; bottom = cap.offsetTop; }
      bottom = Math.max(bottom, top + 96);
      markPos = [0, (h / 2 - (top + bottom) / 2) * upp, 0];
      markScale = Math.min((bottom - top) * 0.46, w * 0.24) * upp;
    } else {
      markPos = [w * 0.22 * upp, 0, 0];
      markScale = Math.min(w * 0.15, h * 0.29) * upp;
    }
    buildField();
  }

  function readTheme() {
    rainBg = token('--bg') || '#070d19';
    rainInk = token('--scene-noise') || '#6f86a8';
    if (gl) {
      gl.enable(gl.BLEND);
      if (doc.classList.contains('light-mode')) {
        // alpha must add as alpha: with SRC_ALPHA on both it would be squared, and the
        // soft points would composite paler than their colour
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      } else gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    }
  }

  // the assembly runs on the clock, not on frame count, so a throttled tab still lands
  var introAt = performance.now() + 900;
  function step(now, dt) {
    S.morph += (S.morphTarget - S.morph) * Math.min(1, dt * 6);
    S.intro = Math.max(0, Math.min(1, (now - introAt) / 2200));
    if (S.intro >= 1 && hero) hero.classList.add('intro-done');
    S.push *= Math.exp(-dt * 3.2);
    S.px += (S.tx - S.px) * Math.min(1, dt * 9);
    S.py += (S.ty - S.py) * Math.min(1, dt * 9);
    S.parx += ((S.px / Math.max(1, w) - 0.5) * 0.6 - S.parx) * Math.min(1, dt * 2);
    S.pary += ((S.py / Math.max(1, h) - 0.5) * -0.35 - S.pary) * Math.min(1, dt * 2);
  }

  function drawScene(t) {
    var V = m4LookAt([Math.sin(t * 0.11) * 0.3 + S.parx, Math.cos(t * 0.09) * 0.16 + S.pary, DIST], [0, 0, 0], [0, 1, 0]);
    var light = doc.classList.contains('light-mode');
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(ptProg);
    gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(loc.uP, false, P);
    gl.uniformMatrix4fv(loc.uV, false, V);
    gl.uniform1f(loc.uMorph, S.morph);
    gl.uniform1f(loc.uIntro, S.intro);
    gl.uniform1f(loc.uTime, t);
    gl.uniform3fv(loc.uMarkPos, markPos);
    gl.uniform1f(loc.uMarkScale, markScale);
    gl.uniform3f(loc.uPointer, (S.px - w / 2) * upp, -(S.py - h / 2) * upp, 0);
    gl.uniform1f(loc.uPush, S.push);
    gl.uniform1f(loc.uSize, (w < 700 ? 2.5 : 3.1) * Math.sqrt(3200 / count));
    gl.uniform1f(loc.uDpr, dpr);
    gl.uniform3fv(loc.uColorMark, rgb(token('--scene-mark') || '#f4f7fa'));
    gl.uniform3fv(loc.uColorNoise, rgb(token('--scene-noise') || '#6f86a8'));
    gl.uniform3fv(loc.uColorSignal, rgb(token('--scene-signal') || '#f0bd4e'));
    gl.uniform1f(loc.uAlpha, light ? 0.85 : 1);
    gl.uniform1f(loc.uSoft, light ? 0.28 : 0.42);
    gl.drawArrays(gl.POINTS, 0, count);

    // the trend and the axes arrive with the signal
    var w1 = Math.max(0, Math.min(1, S.morph)), w2 = Math.max(0, Math.min(1, S.morph - 1));
    gl.useProgram(lineProg);
    gl.bindVertexArray(lineVao);
    gl.uniformMatrix4fv(loc.lineP, false, P);
    gl.uniformMatrix4fv(loc.lineV, false, V);
    var axis = rgb(token('--scene-axis') || '#3a4c6b');
    gl.uniform4f(loc.lineColor, axis[0], axis[1], axis[2], w1 * 0.9);
    gl.drawArrays(gl.TRIANGLE_STRIP, 4, lineCount - 4);
    if (w2 > 0.001) {
      var sig = rgb(token('--scene-signal') || '#f0bd4e');
      gl.uniform4f(loc.lineColor, sig[0], sig[1], sig[2], w2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
  }

  /* ---------- loop ---------- */

  function wake() {
    if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function frame(now) {
    raf = 0;
    if (document.hidden) { running = false; return; }
    // a frame's timestamp can precede the moment the loop was woken, so clamp both ends
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = Math.max(last, now);
    frames++;
    if (mode !== 'idle') drawRain(now);
    if (gl) {
      step(now, dt);
      drawScene(now / 1000);
      // the still mark steps aside only once the scene has really drawn
      if (!drawn) { drawn = true; doc.classList.add('scene-drawn'); }
    }
    var busy = mode !== 'idle' || (gl && (heroSeen || S.push > 0.01 || S.intro < 1 || FORCE));
    if (busy) raf = requestAnimationFrame(frame);
    else running = false;
  }

  function onScroll() {
    if (!hero) return;
    var max = hero.offsetHeight - innerHeight;
    var p = max > 0 ? Math.max(0, Math.min(1, (window.scrollY || doc.scrollTop) / max)) : 0;
    hero.style.setProperty('--hero-p', p.toFixed(4));
    // mark holds, gives way to noise, then settles on the signal
    S.morphTarget = p < 0.1 ? 0 : p < 0.48 ? (p - 0.1) / 0.38 : p < 0.58 ? 1 : Math.min(2, 1 + (p - 0.58) / 0.34);
    hero.setAttribute('data-stage', p < 0.3 ? 'a' : p < 0.6 ? 'b' : 'c');
    wake();
  }

  /* ---------- wiring ---------- */

  layoutRain();
  readTheme();
  if (gl) {
    try {
      initGL();
      layout();
      scene.classList.add('on');
    } catch (err) {
      if (raf) cancelAnimationFrame(raf);
      scene.remove();
      gl = null;
      doc.classList.remove('scene-on');
      if (FORCE) console.warn('[scene] init failed:', err);
    }
  }
  if (FORCE && gl) {
    // debug handle, only with sessionStorage bg-force=1:
    //   window.__scene.stats()      points, frames, progress, gl error
    //   window.__scene.set(morph)   jump the scene to a stage (0 mark, 1 noise, 2 signal)
    window.__scene = {
      stats: function () { return { points: count, frames: frames, morph: +S.morph.toFixed(3), intro: +S.intro.toFixed(3), error: gl.getError(), blend: [gl.getParameter(gl.BLEND_SRC_RGB), gl.getParameter(gl.BLEND_DST_RGB)], light: doc.classList.contains('light-mode') }; },
      set: function (morph) { S.intro = 1; S.morph = S.morphTarget = morph; drawScene(performance.now() / 1000); return morph; }
    };
    console.warn('[scene] forced: window.__scene is available');
  }

  if (hero) {
    if ('IntersectionObserver' in window) {
      heroSeen = false;
      // the scene leaves with its hero: the fixed canvas fades out once the hero is gone
      new IntersectionObserver(function (entries) {
        heroSeen = entries[0].isIntersecting;
        scene.classList.toggle('on', heroSeen);
        if (heroSeen) wake();
      }, { rootMargin: '80px 0px 0px 0px' }).observe(hero);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    var lastMove = 0;
    window.addEventListener('pointermove', function (e) {
      var now = performance.now(), moved = lastMove ? Math.hypot(e.clientX - S.tx, e.clientY - S.ty) : 0;
      lastMove = now;
      S.tx = e.clientX; S.ty = e.clientY;
      S.push = Math.min(1, S.push + moved / 90);
      wake();
    }, { passive: true });
  }

  var resize = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resize);
    resize = setTimeout(function () { layoutRain(); if (gl) { layout(); wake(); } onScroll(); }, 120);
  });
  // the copy changes height once the real fonts arrive, so the band is measured again
  if (gl && document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (gl) { layout(); wake(); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });

  // the ground changes with the theme
  if ('MutationObserver' in window) {
    new MutationObserver(function () { readTheme(); wake(); }).observe(doc, { attributes: true, attributeFilter: ['class'] });
  }

  // dissolve into digits before following an internal link
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a || e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== '_self') return;
    if (a.hasAttribute('download')) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#') return;
    var url;
    try { url = new URL(href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    if (url.href === location.href || url.pathname === location.pathname) return;
    e.preventDefault();
    pendingHref = url.href;
    startRain('out');
  });

  startRain('in');
})();
