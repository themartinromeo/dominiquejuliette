/* ==========================================================================
   Dominique Juliette — hand-drawn ivy, stop-motion style.
   - Vines grow beneath key headings when they scroll into view.
   - Animated "on twos": growth steps at 12 fps and lines "boil" between
     three hand-drawn variants, like frame-by-frame animation.
   Drawn on one fixed, click-through canvas. No dependencies.
   To switch it off, remove the vines.js <script> tag from the pages.
   ========================================================================== */
(function () {
  "use strict";
  // Two layers: "back" sits behind the page text and photos (all vines),
  // "front" sits over the page and only carries the parts of the name's ivy
  // that wrap around the front of the letters.
  var back = document.createElement("canvas");
  if (!back.getContext) return;
  var front = document.createElement("canvas");
  back.className = "vines-canvas vines-back"; front.className = "vines-canvas vines-front";
  back.setAttribute("aria-hidden", "true"); front.setAttribute("aria-hidden", "true");
  document.body.insertBefore(back, document.body.firstChild);
  document.body.appendChild(front);
  var bctx = back.getContext("2d"), fctx = front.getContext("2d");
  var ctx = bctx;
  var canvas = back;

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var FPS = 12;                 // stop-motion frame rate
  var BOIL_EVERY = 2;           // change line variant every N frames ("on twos")
  var MAX_SPROUTS = 36;         // cursor vines alive at once
  var SPROUT_LIFE = 3000;       // ms after a cursor vine appears before it starts to fade
  var FADE_MS = 1600;

  var PAL = {
    stem: "#1fa593",
    leaf: ["#28c8b3", "#1fa593", "#5fd9c6", "#23b5a2"],
    line: "#06362f",
    berry: "#f52c9b"
  };
  // deeper ivy for vines under teal text, so the text still stands out
  var PAL_DEEP = { stem: "#127566", leaf: ["#137a6b", "#0f6a5c", "#1b8b74", "#16745f"] };

  var W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    [back, front].forEach(function (c) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + "px"; c.style.height = H + "px";
    });
  }
  resize();

  /* ---------- helpers ---------- */
  var seedN = 1;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function hash(a, b, c) { // deterministic -0.5..0.5
    var s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
    return s - Math.floor(s) - 0.5;
  }

  // Ivy leaf outline (stem at 0,0, pointing up -y), 5 lobes.
  var LEAF = [[0, 0], [-0.18, 0.07], [-0.44, 0.03], [-0.37, -0.17], [-0.64, -0.38], [-0.35, -0.5], [-0.24, -0.72],
              [0, -1.02], [0.24, -0.72], [0.35, -0.5], [0.64, -0.38], [0.37, -0.17], [0.44, 0.03], [0.18, 0.07]];

  /* ---------- vine model ---------- */
  var vines = [];

  function Vine(o) {
    this.id = seedN++;
    this.pts = o.pts;              // [{x,y,a,w}] in page coordinates
    this.shown = o.instant ? this.pts.length : 0;
    this.speed = o.speed || 2;
    this.leaves = o.leaves || [];  // {i, side, size, rot, col, age}
    this.berries = o.berries || [];
    this.children = o.children || []; // {at, vine}
    this.born = performance.now();
    this.life = o.life || 0;       // 0 = forever
    this.alpha = 1;
    this.kind = o.kind;
    this.started = !!o.instant || o.startNow !== false;
    this.dead = false;
    this.minX = Infinity; this.minY = Infinity; this.maxX = -Infinity; this.maxY = -Infinity;
    for (var i = 0; i < this.pts.length; i++) {
      var p = this.pts[i];
      if (p.x < this.minX) this.minX = p.x; if (p.x > this.maxX) this.maxX = p.x;
      if (p.y < this.minY) this.minY = p.y; if (p.y > this.maxY) this.maxY = p.y;
    }
    var pad = 30; this.minX -= pad; this.minY -= pad; this.maxX += pad; this.maxY += pad;
    if (o.instant) { this.leaves.forEach(function (l) { l.age = 99; }); this.berries.forEach(function (b) { b.age = 99; }); }
  }

  var leafPalette = PAL.leaf;
  function addLeaves(pts, every, sizeMin, sizeMax, startAt) {
    var leaves = [], side = Math.random() < 0.5 ? 1 : -1;
    for (var i = startAt || 4; i < pts.length - 1; i += Math.max(2, Math.round(every * rnd(0.7, 1.3)))) {
      side = -side;
      var t = i / pts.length;
      leaves.push({ i: i, side: side, size: rnd(sizeMin, sizeMax) * (1 - t * 0.35), rot: rnd(0.45, 1.05), col: leafPalette[(Math.random() * leafPalette.length) | 0], age: 0 });
    }
    return leaves;
  }

  // A wandering stem (cursor sprouts, branches, tendrils)
  function walker(x, y, ang, n, step, w0, opt) {
    opt = opt || {};
    var pts = [], curv = rnd(-0.06, 0.06), a = ang;
    for (var i = 0; i < n; i++) {
      var t = i / n;
      if (opt.curl && t > 0.7) curv += 0.035 * (opt.curl);
      else { curv += rnd(-0.035, 0.035); curv *= 0.92; }
      a += curv;
      pts.push({ x: x, y: y, a: a, w: Math.max(0.6, w0 * (1 - 0.75 * t)) });
      x += Math.cos(a) * step; y += Math.sin(a) * step;
    }
    return pts;
  }

  // A vine running beneath a line of text
  function underline(x0, y0, len, dir, w0) {
    var step = 4, n = Math.max(12, Math.round(len / step));
    var amp = rnd(3, 6), wl = rnd(110, 170), ph = rnd(0, 6.28), amp2 = rnd(1, 2.5), wl2 = rnd(35, 55);
    var pts = [];
    for (var i = 0; i < n; i++) {
      var d = i * step, t = i / n;
      var x = x0 + d * dir;
      var y = y0 + amp * Math.sin(d / wl * 6.283 + ph) + amp2 * Math.sin(d / wl2 * 6.283);
      pts.push({ x: x, y: y, a: 0, w: Math.max(0.8, w0 * (1 - 0.55 * t)) });
    }
    for (var j = 0; j < n - 1; j++) pts[j].a = Math.atan2(pts[j + 1].y - pts[j].y, pts[j + 1].x - pts[j].x);
    pts[n - 1].a = pts[n - 2].a;
    return pts;
  }

  function makeUnderVine(x0, y0, len, dir, instant, scale, climb) {
    scale = scale || 1; climb = climb || 60;
    var pts = underline(x0, y0, len, dir, 3.4 * scale);
    var lv = addLeaves(pts, 5, 15 * scale, 25 * scale, 3);
    // keep leaves that hang below the line small, so text underneath stays clear
    lv.forEach(function (L) { var d = pts[L.i].a + L.side * (Math.PI / 2 - L.rot); if (Math.sin(d) > 0.2) L.size *= 0.5; });
    var v = new Vine({ pts: pts, speed: 3, kind: "under", instant: instant, leaves: lv });
    // branches + tendrils
    var nb = Math.max(1, Math.round(len / 140));
    for (var b = 0; b < nb; b++) {
      var at = Math.round(rnd(0.15, 0.9) * (pts.length - 1)), p = pts[at];
      var up = Math.random() < 0.5 ? -1 : 1;
      // branches climb up behind the letters
      var ang = -Math.PI / 2 + rnd(-0.65, 0.65);
      var maxN = Math.max(5, Math.round(climb / 5));
      var bp = walker(p.x, p.y, ang, Math.round(rnd(maxN * 0.5, maxN)), 5, 2.2 * scale, { curl: Math.random() < 0.5 ? up : 0 });
      var child = new Vine({ pts: bp, speed: 2, kind: "branch", instant: instant, leaves: addLeaves(bp, 4, 11 * scale, 19 * scale, 3) });
      if (Math.random() < 0.6) child.berries.push({ i: bp.length - 1, n: (2 + Math.random() * 3) | 0, age: instant ? 99 : 0 });
      v.children.push({ at: at, vine: child });
    }
    var nt = Math.max(1, Math.round(len / 220));
    for (var k = 0; k < nt; k++) {
      var at2 = Math.round(rnd(0.2, 0.95) * (pts.length - 1)), q = pts[at2];
      var s = Math.random() < 0.5 ? -1 : 1;
      var tp = walker(q.x, q.y, -Math.PI / 2 + s * 0.5, Math.round(rnd(9, 14)), 3.5, 1.3 * scale, { curl: s * 2.2 });
      v.children.push({ at: at2, vine: new Vine({ pts: tp, speed: 2, kind: "tendril", instant: instant }) });
    }
    return v;
  }

  function makeSprout(x, y) {
    var n = Math.round(rnd(14, 30)), ang = rnd(0, 6.283);
    var pts = walker(x, y, ang, n, 5, rnd(2.2, 3), { curl: Math.random() < 0.45 ? (Math.random() < 0.5 ? -1 : 1) * 1.6 : 0 });
    var v = new Vine({ pts: pts, speed: 2, kind: "sprout", life: SPROUT_LIFE, leaves: addLeaves(pts, 4, 12, 21, 2) });
    if (Math.random() < 0.35) v.berries.push({ i: pts.length - 1, n: (2 + Math.random() * 3) | 0, age: 0 });
    if (Math.random() < 0.5) {
      var at = Math.round(rnd(0.3, 0.7) * (n - 1)), p = pts[at];
      var bp = walker(p.x, p.y, p.a + (Math.random() < 0.5 ? -1 : 1) * rnd(0.6, 1.2), Math.round(rnd(7, 13)), 5, 1.7, {});
      v.children.push({ at: at, vine: new Vine({ pts: bp, speed: 2, kind: "branch", life: SPROUT_LIFE, leaves: addLeaves(bp, 3, 10, 16, 2) }) });
    }
    return v;
  }

  // Ivy for the artist's name: wanders along the base of the letters at random,
  // mostly behind them, now and then crossing in front (with a shadow).
  // Each point has a depth: closer leaves are larger and lighter, further ones
  // smaller and darker, which gives the vine a 3D feel without a regular coil.
  function smoothNoise(nWaves, scale) {
    var w = [];
    for (var k = 0; k < nWaves; k++) w.push({ f: rnd(0.6, 2.2) / scale * (k + 1), p: rnd(0, 6.28), a: 1 / (k + 1) });
    var tot = w.reduce(function (t, q) { return t + q.a; }, 0);
    return function (x) { var v = 0; for (var k = 0; k < w.length; k++) v += w[k].a * Math.sin(x * w[k].f + w[k].p); return v / tot; };
  }
  function makeNameVine(x0, x1, baseY, fs, w0, leafScale, frontChance, instant) {
    var step = 4, n = Math.max(12, Math.round((x1 - x0) / step)), pts = [];
    var wander = smoothNoise(3, fs * 0.9), depthN = smoothNoise(2, fs * 1.6);
    var frontCut = 1 - frontChance * 2;      // higher = fewer front crossings
    for (var i = 0; i < n; i++) {
      var x = x0 + i * step, t = i / n;
      var z = (depthN(x) + 1) / 2;           // 0 = far, 1 = near
      var front = depthN(x) > frontCut;
      var y = baseY + wander(x) * fs * 0.11 - (front ? fs * 0.03 : 0);
      pts.push({ x: x, y: y, a: 0, z: z, front: front, w: Math.max(1, w0 * (0.6 + 0.6 * z) * (0.8 + 0.2 * Math.sin(t * 3.14))) });
    }
    for (var j = 0; j < n - 1; j++) pts[j].a = Math.atan2(pts[j + 1].y - pts[j].y, pts[j + 1].x - pts[j].x);
    pts[n - 1].a = pts[n - 2].a;
    var lv = addLeaves(pts, 4, 11 * leafScale, 19 * leafScale, 2);
    lv.forEach(function (L) {
      var z = pts[L.i].z;
      L.size *= 0.65 + 0.7 * z;
      // leaves hanging downward stay small so the tagline below stays clear
      var d = pts[L.i].a + L.side * (Math.PI / 2 - L.rot);
      if (Math.sin(d) > 0.15) L.size *= 0.5;
      L.col = z > 0.68 ? "#5fd9c6" : z > 0.4 ? PAL.leaf[(Math.random() * 2) | 0] : PAL_DEEP.leaf[(Math.random() * 4) | 0];
    });
    var v = new Vine({ pts: pts, speed: 4, kind: "wrap", instant: instant, leaves: lv });
    // a few shoots climbing up behind the letters, and curling tendrils
    var nb = Math.max(2, Math.round((x1 - x0) / (fs * 2.2)));
    for (var k = 0; k < nb; k++) {
      var at = Math.round(rnd(0.08, 0.92) * (n - 1)), p = pts[at];
      if (p.front) continue;
      var bp = walker(p.x, p.y, -Math.PI / 2 + rnd(-0.7, 0.7), Math.round(rnd(fs * 0.06, fs * 0.13)), 4, w0 * 0.6, { curl: Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) * 1.5 : 0 });
      var ch = new Vine({ pts: bp, speed: 2, kind: "branch", instant: instant, leaves: addLeaves(bp, 4, 8 * leafScale, 14 * leafScale, 2) });
      ch.leaves.forEach(function (L) { L.col = PAL_DEEP.leaf[(Math.random() * 4) | 0]; L.size *= 0.8; });
      if (Math.random() < 0.5) ch.berries.push({ i: bp.length - 1, n: 3, age: instant ? 99 : 0 });
      v.children.push({ at: at, vine: ch });
    }
    for (var m = 0; m < 3; m++) {
      var at2 = Math.round(rnd(0.1, 0.9) * (n - 1)), q = pts[at2], sgn = Math.random() < 0.5 ? -1 : 1;
      if (q.front) continue;
      var tp = walker(q.x, q.y, -Math.PI / 2 + sgn * 1.1, Math.round(rnd(8, 13)), 3, w0 * 0.4, { curl: sgn * 2.2 });
      v.children.push({ at: at2, vine: new Vine({ pts: tp, speed: 2, kind: "tendril", instant: instant }) });
    }
    return v;
  }

  /* ---------- headings that get vines ---------- */
  var TARGETS = ".hero h1, .portfolio-head h2, .cta h2, .page-head h1";
  var underVines = [];

  function textRect(el) {
    var r = document.createRange();
    r.selectNodeContents(el);
    // use the last line of text, so two-line headings get the vine under their final line
    var rects = Array.prototype.filter.call(r.getClientRects(), function (q) { return q.width > 4; });
    var lastTop = rects.length ? rects[rects.length - 1].top : 0;
    var line = rects.filter(function (q) { return Math.abs(q.top - lastTop) < 4; });
    if (!line.length) return el.getBoundingClientRect();
    var L = Math.min.apply(null, line.map(function (q) { return q.left; })), R = Math.max.apply(null, line.map(function (q) { return q.right; }));
    var T = Math.min.apply(null, line.map(function (q) { return q.top; })), B = Math.max.apply(null, line.map(function (q) { return q.bottom; }));
    return { left: L, right: R, top: T, bottom: B, width: R - L, height: B - T };
  }

  function isTeal(el) {
    var last = el.lastElementChild || el;
    var m = (getComputedStyle(last).color || "").match(/\d+/g);
    return m && +m[1] > 150 && +m[0] < 120; // greenish-blue text
  }

  function plantFor(el, instant) {
    var r = textRect(el);
    if (el.matches(".hero h1")) {
      var sx0 = window.scrollX, sy0 = window.scrollY;
      var fs = parseFloat(getComputedStyle(el).fontSize) || r.height;
      var base = r.bottom + sy0 - r.height * 0.25;       // along the base of the letters
      var ls = Math.min(1.25, Math.max(0.75, fs / 105));
      var a = makeNameVine(r.left + sx0 - fs * 0.2, r.right + sx0 + fs * 0.15, base, fs, Math.max(2.2, fs * 0.03), ls, 0.22, instant);
      var b = makeNameVine(r.left + sx0 + fs * 0.4, r.right + sx0 - fs * 0.3, base + fs * 0.04, fs, Math.max(1.4, fs * 0.018), ls * 0.8, 0.12, instant);
      b.leaves = b.leaves.filter(function (_, k) { return k % 2; });
      b.born += 400;
      [a, b].forEach(function (v) { v.shadow = Math.min(1, fs / 130); v.el = el; vines.push(v); underVines.push(v); });
      return;
    }
    var deep = isTeal(el);
    leafPalette = deep ? PAL_DEEP.leaf : PAL.leaf;
    var sx = window.scrollX, sy = window.scrollY;
    var scale = Math.min(1.3, Math.max(0.7, r.height / 75));
    // along the bottom of the letters, so the ivy weaves behind them
    var y = r.bottom + sy - r.height * 0.3;
    var climb = r.height * 0.75;
    var len = Math.min(r.width * 1.05, W - 24);
    var cx = r.left + sx + r.width / 2;
    var vs = [];
    if (r.width > 260) {
      // two vines growing outward from near the centre
      var off = rnd(-20, 20);
      vs.push(makeUnderVine(cx + off, y, len / 2, -1, instant, scale, climb));
      vs.push(makeUnderVine(cx + off, y + rnd(-2, 2), len / 2, 1, instant, scale, climb));
    } else {
      vs.push(makeUnderVine(r.left + sx - 6, y, len, 1, instant, scale, climb));
    }
    leafPalette = PAL.leaf;
    function mark(v) { v.deep = deep; v.children.forEach(function (c) { mark(c.vine); }); }
    vs.forEach(function (v) { mark(v); v.el = el; vines.push(v); underVines.push(v); });
  }

  function plantAll(instant) {
    underVines.forEach(function (v) { v.dead = true; });
    underVines = [];
    var els = document.querySelectorAll(TARGETS);
    if (instant || reduceMotion || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { plantFor(el, true); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { io.unobserve(e.target); setTimeout(function () { plantFor(e.target, false); }, 250); }
      });
    }, { threshold: 0.6 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------- drawing ---------- */
  var frame = 0;
  function J(v, i, amp) { var b = (frame / BOIL_EVERY | 0) % 3; return hash(v.id, i, b) * amp; }

  function drawStem(v, n, want) {
    var pts = v.pts;
    ctx.strokeStyle = v.deep ? PAL_DEEP.stem : PAL.stem;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    var band = 6;
    for (var s = 1; s < n; s += band) {
      var e = Math.min(n, s + band);
      ctx.beginPath();
      var open = false;
      for (var i = s; i < e; i++) {
        var p = pts[i], q = pts[i - 1];
        if (want !== undefined && !!p.front !== want) { open = false; continue; }
        if (!open) { ctx.moveTo(q.x + J(v, i - 1, 1.4), q.y + J(v, i + 49, 1.4)); open = true; }
        ctx.lineTo(p.x + J(v, i, 1.4), p.y + J(v, i + 50, 1.4));
      }
      ctx.lineWidth = pts[s].w;
      ctx.stroke();
    }
  }

  function drawLeaf(v, L, k) {
    var p = v.pts[L.i];
    var grow = Math.min(1, [0, 0.35, 0.6, 0.85, 1][Math.min(4, L.age)] || 1);
    if (grow <= 0) return;
    var sz = L.size * grow;
    var ang = p.a + L.side * (Math.PI / 2 - L.rot) + Math.PI / 2 + J(v, 300 + k, 0.12);
    // petiole
    var px = p.x + Math.cos(ang - Math.PI / 2) * sz * 0.45, py = p.y + Math.sin(ang - Math.PI / 2) * sz * 0.45;
    ctx.strokeStyle = v.deep ? PAL_DEEP.stem : PAL.stem; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(px, py); ctx.stroke();
    ctx.save();
    ctx.translate(px, py); ctx.rotate(ang); ctx.scale(sz, sz);
    ctx.beginPath();
    var n = LEAF.length;
    for (var i = 0; i <= n; i++) {
      var a = LEAF[i % n], b = LEAF[(i + 1) % n];
      var ax = a[0] + J(v, 400 + k * 20 + i, 0.07), ay = a[1] + J(v, 700 + k * 20 + i, 0.07);
      var bx = b[0], by = b[1];
      var mx = (ax + bx) / 2, my = (ay + by) / 2;
      if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(ax, ay, mx, my);
    }
    ctx.closePath();
    ctx.fillStyle = L.col; ctx.fill();
    ctx.lineWidth = Math.min(1.6, sz * 0.1) / sz; ctx.strokeStyle = PAL.line; ctx.stroke();
    // veins
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(J(v, 900 + k, 0.08), -0.85);
    ctx.moveTo(0, -0.12); ctx.lineTo(-0.5, -0.36);
    ctx.moveTo(0, -0.12); ctx.lineTo(0.5, -0.36);
    ctx.lineWidth = Math.min(1.1, sz * 0.07) / sz; ctx.stroke();
    ctx.restore();
  }

  function drawBerries(v, B, k) {
    var p = v.pts[Math.min(B.i, v.pts.length - 1)];
    var g = Math.min(1, B.age / 3);
    for (var j = 0; j < B.n; j++) {
      var ang = j * 2.1 + v.id, rr = 6 * (j ? 1 : 0);
      var x = p.x + Math.cos(ang) * rr + J(v, 1000 + k * 9 + j, 1), y = p.y + Math.sin(ang) * rr + J(v, 1100 + k * 9 + j, 1);
      ctx.beginPath(); ctx.arc(x, y, 3.4 * g, 0, 6.283);
      ctx.fillStyle = PAL.berry; ctx.fill();
      ctx.lineWidth = 0.9; ctx.strokeStyle = PAL.line; ctx.stroke();
    }
  }

  function visible(v, sx, sy) {
    return !(v.maxX < sx || v.minX > sx + W || v.maxY < sy || v.minY > sy + H);
  }

  // layer: "back" or "front". Only wrap vines put anything on the front layer.
  function drawVine(v, sx, sy, layer) {
    if (v.shown < 2 && !v.children.length) return;
    var isWrap = v.kind === "wrap";
    if (!isWrap && layer === "front") return;
    var n = Math.min(v.pts.length, Math.floor(v.shown));
    ctx.globalAlpha = v.alpha;
    if (visible(v, sx, sy) && n >= 2) {
      var want = isWrap ? layer === "front" : undefined;
      if (isWrap && want) {   // the part in front of the letters casts a soft shadow on them
        var sh = v.shadow || 1;
        ctx.shadowColor = "rgba(0, 0, 0, " + (0.3 + 0.25 * sh) + ")"; ctx.shadowBlur = 5 * sh; ctx.shadowOffsetX = 1 * sh; ctx.shadowOffsetY = 3 * sh;
      }
      drawStem(v, n, want);
      for (var k = 0; k < v.leaves.length; k++) {
        var L = v.leaves[k];
        if (L.i < n && (!isWrap || !!v.pts[L.i].front === want)) drawLeaf(v, L, k);
      }
      for (var b = 0; b < v.berries.length; b++) {
        var B = v.berries[b];
        if (B.i < n && (!isWrap || !!v.pts[B.i].front === want)) drawBerries(v, B, b);
      }
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    }
    for (var c = 0; c < v.children.length; c++) {
      var ch = v.children[c];
      if (ch.at < n) { ch.vine.alpha = v.alpha; drawVine(ch.vine, sx, sy, layer); }
    }
  }

  function renderLayer(c, isFront) {
    var sx = window.scrollX, sy = window.scrollY;
    ctx = c;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, back.width, back.height);
    ctx.setTransform(dpr, 0, 0, dpr, -sx * dpr, -sy * dpr);
    for (var i = 0; i < vines.length; i++) drawVine(vines[i], sx, sy, isFront ? "front" : "back");
    ctx.globalAlpha = 1;
  }
  function render() { renderLayer(bctx, false); renderLayer(fctx, true); }

  /* ---------- stepping (12 fps) ---------- */
  function stepVine(v, now) {
    var n = v.pts.length;
    if (v.shown < n) v.shown = Math.min(n, v.shown + v.speed);
    var s = Math.floor(v.shown);
    for (var k = 0; k < v.leaves.length; k++) if (v.leaves[k].i < s && v.leaves[k].age < 5) v.leaves[k].age++;
    for (var b = 0; b < v.berries.length; b++) if (v.berries[b].i < s && v.berries[b].age < 4) v.berries[b].age++;
    for (var c = 0; c < v.children.length; c++) if (v.children[c].at < s) stepVine(v.children[c].vine, now);
    if (v.life) {
      var age = now - v.born;
      if (age > v.life) {
        // fade in visible steps, stop-motion style
        var f = 1 - (age - v.life) / FADE_MS;
        v.alpha = Math.max(0, Math.round(f * 5) / 5);
        if (v.alpha <= 0) v.dead = true;
      }
    }
  }

  var last = 0, lastScroll = -1, lastScrollX = -1, dirty = true;
  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) return;
    var stepDue = !reduceMotion && now - last >= 1000 / FPS;
    if (stepDue) {
      last = now; frame++;
      for (var i = 0; i < vines.length; i++) stepVine(vines[i], now);
      if (vines.some(function (v) { return v.dead; })) vines = vines.filter(function (v) { return !v.dead; });
      dirty = true;
    }
    if (window.scrollY !== lastScroll || window.scrollX !== lastScrollX) { lastScroll = window.scrollY; lastScrollX = window.scrollX; dirty = true; }
    if (dirty) { render(); dirty = false; }
  }

  /* ---------- start ---------- */
  var rt;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      var oldW = W;
      resize();
      // Phones resize the height when the address bar hides: only replant if the width changed
      if (W !== oldW) {
        vines = vines.filter(function (v) { return v.kind === "sprout"; });
        plantAll(true);
      }
      dirty = true;
    }, 200);
  });

  function start() {
    // On the home page, wait for the opening animation to finish before growing
    if (document.documentElement.classList.contains("intro")) {
      document.addEventListener("intro:done", function () { plantAll(false); }, { once: true });
    } else plantAll(false);
    requestAnimationFrame(tick);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else window.addEventListener("load", start);

  // expose a tiny hook for testing
  window.__vines = { count: function () { return vines.length; } };
})();
