/* WAPNY — home page interactions. No dependencies. */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

  /* ------------------------------------------------------------------
     1. Intro — plays on every full page load (see inline script in <head>)
        ≈5 s: calm water fades in, a softly blurred WAPNY rises into view,
        slowly comes into focus, rests, goes soft again and fades out,
        and the intro dissolves into the hero.
        The whole timeline is CSS (transform / opacity on the compositor);
        JS only starts it, handles a skip and removes the intro at the end.
     ------------------------------------------------------------------ */
  function initIntro() {
    var intro = document.getElementById('intro');
    if (!intro || !root.classList.contains('intro-on')) return;

    var reduce = reducedMotion.matches;
    var TOTAL = 5000;                   // matches the CSS timeline
    var FADE = reduce ? 300 : 420;      // skip / calm fade-out (matches CSS)
    var SKIP_EVENTS = ['click', 'keydown', 'wheel', 'touchstart'];
    var finished = false, timer = 0;

    function cleanup() {
      clearTimeout(timer);
      root.classList.remove('intro-on', 'intro-leaving');
      root.classList.add('hero-enter');   // stripes flow first, then the content floats in (CSS delays)
      try { document.dispatchEvent(new CustomEvent('wapny:hero-enter')); } catch (e) {}
      intro.remove();
      SKIP_EVENTS.forEach(function (t) { window.removeEventListener(t, skip); });
    }
    // skip (or the end of the calm version): fade from wherever the intro is now
    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      intro.style.opacity = getComputedStyle(intro).opacity;   // freeze the current value
      intro.classList.add('is-leaving');                       // stops the CSS timeline
      void intro.offsetWidth;                                   // commit it before fading
      intro.style.opacity = '0';
      root.classList.add('intro-leaving');
      setTimeout(cleanup, FADE);
    }
    function skip() { finish(); }

    // Any interaction skips the intro — never hold the visitor.
    SKIP_EVENTS.forEach(function (t) { window.addEventListener(t, skip, { passive: true }); });

    function start() {
      if (finished) return;
      if (reduce) {
        // calm version: a still frame of the water and WAPNY, then a short fade
        intro.classList.add('is-calm');
        timer = setTimeout(finish, 700);
        return;
      }
      intro.classList.add('is-playing');
      timer = setTimeout(function () { finished = true; cleanup(); }, TOTAL);
    }

    // Wait briefly for the display font so the word doesn't swap mid-animation.
    if (document.fonts && document.fonts.load) {
      var started = false;
      var go = function () { if (!started) { started = true; start(); } };
      document.fonts.load('500 100px "Cormorant Garamond"', 'WAPNY').then(go, go);
      setTimeout(go, 450);
    } else {
      start();
    }
  }

  /* ------------------------------------------------------------------
     1b. Accordion — the hover effect of every link and button with text
        Each text of a link or a button (not icons or aria-hidden parts)
        is split into letters (see .acc in CSS). On each new hover — or
        keyboard focus — the letters open out from the centre and close
        back, once; the animation always plays to its end, so leaving
        early never makes the letters jump. Links and buttons added later
        are split too (MutationObserver). Touch devices: no effect.
     ------------------------------------------------------------------ */
  function initAccordion() {
    var SEL = 'a[href], button, [role="button"], summary';
    var SKIP = { SCRIPT: 1, STYLE: 1, SVG: 1, svg: 1, TEXTAREA: 1, SELECT: 1, OPTION: 1 };
    var DUR = 1250, STAGGER = 180;       // ms; matches the CSS animation

    function skipped(node, host) {
      for (var el = node.parentNode; el && el !== host.parentNode; el = el.parentNode) {
        if (el.nodeType !== 1) continue;
        if (SKIP[el.nodeName] || el.getAttribute('aria-hidden') === 'true') return true;
        if (el.classList && el.classList.contains('acc')) return true;
      }
      return false;
    }

    // "Start a project" → hidden whole text + letters placed around the centre
    function split(t, host) {
      var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t.nodeValue);
      if (!m || !m[2]) return;
      var chars = Array.from ? Array.from(m[2]) : m[2].split('');
      var c = (chars.length - 1) / 2;
      var acc = document.createElement('span');
      acc.className = 'acc';
      var sr = document.createElement('span');
      sr.className = 'acc__sr';
      sr.textContent = m[2];
      var vis = document.createElement('span');
      vis.setAttribute('aria-hidden', 'true');
      chars.forEach(function (ch, i) {
        if (/\s/.test(ch)) { vis.appendChild(document.createTextNode(ch)); return; }
        var l = document.createElement('span');
        l.className = 'acc__l';
        l.textContent = ch;
        var d = i - c;
        l.style.setProperty('--a', d.toFixed(2));
        l.style.setProperty('--ad', (c ? Math.abs(d) / c * STAGGER : 0).toFixed(0) + 'ms');
        vis.appendChild(l);
      });
      acc.appendChild(sr);
      acc.appendChild(vis);
      var parent = t.parentNode;
      if (m[1]) parent.insertBefore(document.createTextNode(m[1]), t);
      parent.insertBefore(acc, t);
      if (m[3]) parent.insertBefore(document.createTextNode(m[3]), t);
      parent.removeChild(t);
    }

    function play(host) {
      if (host._accPlaying || !finePointer.matches || reducedMotion.matches) return;
      host._accPlaying = true;
      host.classList.remove('is-acc');
      void host.offsetWidth;             // restart cleanly
      host.classList.add('is-acc');
      setTimeout(function () {
        host.classList.remove('is-acc');
        host._accPlaying = false;
      }, DUR + STAGGER + 60);
    }

    function wrap(host) {
      if (host.closest('[aria-hidden="true"]')) return;
      var walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, null, false);
      var list = [], t;
      while ((t = walker.nextNode())) {
        if (/\S/.test(t.nodeValue) && !skipped(t, host)) list.push(t);
      }
      list.forEach(function (n) { split(n, host); });
      if (!host._acc && host.querySelector('.acc')) {
        host._acc = true;
        host.classList.add('acc-host');
        host.addEventListener('mouseenter', function () { play(host); });
        host.addEventListener('focus', function () {
          var kb = true;
          try { kb = host.matches(':focus-visible'); } catch (e) {}
          if (kb) play(host);
        });
      }
    }

    function scan() {
      Array.prototype.forEach.call(document.querySelectorAll(SEL), wrap);
    }
    scan();

    // later links and buttons (or new text in them) get it as well
    if (window.MutationObserver) {
      var pending = false;
      new MutationObserver(function (records) {
        if (pending) return;
        for (var i = 0; i < records.length; i++) {
          if (records[i].addedNodes.length) {
            pending = true;
            requestAnimationFrame(function () { pending = false; scan(); });
            return;
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  /* ------------------------------------------------------------------
     2a. Portrait — smearing wet paint under the cursor
        The portrait never moves. While the cursor moves over it, the paint
        in a ≈172 px circle is dragged along with it, stretched and mixed
        in the direction of the stroke, like a finger on a wet painting;
        then it settles back by itself in ≈1.8 s. Nothing is added while
        the mouse rests, and nothing stays.

        How: one WebGL canvas over the whole composite portrait (the card,
        its masked face layer and the attached Venice piece on the left,
        redrawn once into a texture exactly as the page shows them). A
        coarse grid of offsets (8 px cells) is "smudged" by each mouse step
        on the CPU and fades out exponentially; the shader draws the
        picture through those offsets, with a few taps along each one to
        mix the colours like paint. Where the offsets are zero the canvas
        is transparent and the page itself shows. Touch devices: none.
     ------------------------------------------------------------------ */
  function initSmear() {
    var card = document.querySelector('.portrait__card');
    var head = card && card.querySelector('.portrait__head');
    var ext = document.querySelector('.venice-ext__raccord');
    var host = card && card.closest('.hero__inner');
    var hero = card && card.closest('.hero');
    if (!card || !host || !hero) return;

    var R = 86;                          // brush radius, px (≈172 px circle)
    var G = 8;                           // offset grid cell, px
    var PAD = 64;                        // room around the portrait, px
    var M = 44;                          // longest stretch, px
    var STRENGTH = 0.8;                  // how much of a stroke drags the paint
    var TAU = 0.4;                       // settling time constant, s (≈1.8 s to rest)
    var BG = [248 / 255, 250 / 255, 253 / 255];   // --c-hero-bg

    var canvas = null, gl = null, prog = null, texImg = null, texField = null;
    var box = null, nx = 0, ny = 0, off = null, tmp = null, bytes = null;
    var lastX = 0, lastY = 0, hasLast = false, raf = 0, lastT = 0;
    var visible = false, active = false, ready = false, failed = false;

    function k() { var r = host.getBoundingClientRect(); return { r: r, s: r.width / (host.offsetWidth || r.width || 1) }; }
    function localRect(el, h) {
      var r = el.getBoundingClientRect();
      return { x: (r.left - h.r.left) / h.s, y: (r.top - h.r.top) / h.s, w: r.width / h.s, h: r.height / h.s };
    }

    // --- the composite portrait, drawn as the page shows it ------------
    function drawComposite(dpr) {
      var h = k();
      var c = localRect(card, h);
      var e = ext && ext.offsetWidth ? localRect(ext, h) : null;
      var x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h;
      if (e) { x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x + e.w); y1 = Math.max(y1, e.y + e.h); }
      x0 -= PAD; y0 -= PAD;
      nx = Math.ceil((x1 + PAD - x0) / G); ny = Math.ceil((y1 + PAD - y0) / G);
      box = { x: x0, y: y0, w: nx * G, h: ny * G };

      var cv = document.createElement('canvas');
      cv.width = Math.round(box.w * dpr); cv.height = Math.round(box.h * dpr);
      var g = cv.getContext('2d');
      g.scale(dpr, dpr);
      g.translate(-box.x, -box.y);
      var imgs = card.querySelectorAll('img');
      // card: the photo, then the face retouch inside its soft ellipse
      g.save();
      g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip();
      g.drawImage(imgs[0], c.x - 0.3645 * c.w, c.y - 0.5296 * c.h, 1.4677 * c.w, 1.8136 * c.h);
      if (head && imgs[1]) {
        var f = layer(c.w, c.h, dpr, function (lg) {
          lg.drawImage(imgs[1], -0.3645 * c.w, -0.5296 * c.h, 1.4677 * c.w, 1.8136 * c.h);
          // face-mask.svg: radial, opaque to 58 %, clear at the rim
          var mw = 0.2937 * c.w, mh = 0.2342 * c.h;
          lg.globalCompositeOperation = 'destination-in';
          lg.translate(0.3953 * c.w + mw / 2, 0.2012 * c.h + mh / 2);
          lg.scale(mw / 2, mh / 2);
          var grad = lg.createRadialGradient(0, 0, 0, 0, 0, 1);
          grad.addColorStop(0, '#fff'); grad.addColorStop(0.58, '#fff'); grad.addColorStop(1, 'rgba(255,255,255,0)');
          lg.fillStyle = grad;
          lg.fillRect(-1, -1, 2, 2);
        });
        g.drawImage(f, c.x, c.y, c.w, c.h);
      }
      g.restore();
      // the attached Venice piece: its photo under the columns mask
      var stones = ext && ext.querySelector('img');
      var maskImg = ext && ext._smearMask;
      if (e && stones && maskImg && maskImg.complete && maskImg.naturalWidth) {
        var s = layer(e.w, e.h, dpr, function (lg) {
          lg.drawImage(stones, -0.011 * e.w, -0.8118 * e.h, 2.9353 * e.w, 2.7801 * e.h);
          lg.globalCompositeOperation = 'destination-in';
          lg.drawImage(maskImg, 0, 0, e.w, e.h);
        });
        g.drawImage(s, e.x, e.y, e.w, e.h);
      }
      return cv;
    }
    function layer(w, h, dpr, paint) {
      var cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
      var lg = cv.getContext('2d');
      lg.scale(dpr, dpr);
      paint(lg);
      return cv;
    }

    // --- WebGL -----------------------------------------------------------
    var VS = 'attribute vec2 p; varying vec2 v;' +
      'void main(){ v = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }';
    var FS = 'precision mediump float; varying vec2 v;' +
      'uniform sampler2D img, field; uniform vec2 size; uniform float m; uniform vec3 bg;' +
      'vec4 tap(vec2 u){ vec4 c = texture2D(img, u); return vec4(c.rgb * c.a, c.a); }' +
      'void main(){' +
      '  vec4 f = texture2D(field, v);' +
      '  float w = f.b;' +
      '  if (w < .004) { gl_FragColor = vec4(0.); return; }' +
      '  vec2 o = (f.rg * 2. - 1.) * m / size;' +
      // several taps along the stroke: the colours are pulled out and mixed
      '  vec4 c = tap(v - o) * .34 + tap(v - o * .8) * .24 + tap(v - o * .6) * .18 + tap(v - o * .4) * .14 + tap(v - o * .2) * .10;' +
      '  float a0 = texture2D(img, v).a;' +
      '  vec3 rgb = c.rgb + bg * (1. - c.a);' +
      '  float a = w * max(a0, c.a);' +
      '  gl_FragColor = vec4(rgb * a, a);' +
      '}';

    function setup() {
      if (ready || failed) return ready;
      canvas = document.createElement('canvas');
      canvas.className = 'portrait-smear';
      canvas.setAttribute('aria-hidden', 'true');
      gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }) ||
           canvas.getContext('experimental-webgl');
      if (!gl) { failed = true; return false; }
      function sh(type, src) {
        var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
      }
      var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
      if (!vs || !fs) { failed = true; return false; }
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { failed = true; return false; }
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      texImg = mkTex(0); texField = mkTex(1);
      gl.uniform1i(gl.getUniformLocation(prog, 'img'), 0);
      gl.uniform1i(gl.getUniformLocation(prog, 'field'), 1);
      gl.uniform1f(gl.getUniformLocation(prog, 'm'), M);
      gl.uniform3f(gl.getUniformLocation(prog, 'bg'), BG[0], BG[1], BG[2]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      host.appendChild(canvas);
      ready = true;
      return true;
    }
    function mkTex(unit) {
      var t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    // (re)build the picture and the grid — when a stroke starts from rest
    function build() {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var src = drawComposite(dpr);
      canvas.style.left = box.x + 'px';
      canvas.style.top = box.y + 'px';
      canvas.style.width = box.w + 'px';
      canvas.style.height = box.h + 'px';
      canvas.width = src.width; canvas.height = src.height;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texImg);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.uniform2f(gl.getUniformLocation(prog, 'size'), box.w, box.h);
      off = new Float32Array(nx * ny * 2);
      tmp = new Float32Array(nx * ny * 2);
      bytes = new Uint8Array(nx * ny * 4);
    }

    // bilinear read of the offset grid at (x, y) px
    function sample(a, x, y, out) {
      var gx = clamp(x / G - 0.5, 0, nx - 1), gy = clamp(y / G - 0.5, 0, ny - 1);
      var i0 = Math.floor(gx), j0 = Math.floor(gy);
      var i1 = Math.min(i0 + 1, nx - 1), j1 = Math.min(j0 + 1, ny - 1);
      var fx = gx - i0, fy = gy - j0;
      for (var c = 0; c < 2; c++) {
        var a00 = a[(j0 * nx + i0) * 2 + c], a10 = a[(j0 * nx + i1) * 2 + c];
        var a01 = a[(j1 * nx + i0) * 2 + c], a11 = a[(j1 * nx + i1) * 2 + c];
        out[c] = (a00 * (1 - fx) + a10 * fx) * (1 - fy) + (a01 * (1 - fx) + a11 * fx) * fy;
      }
    }
    var smp = [0, 0];

    // one smudge step: the brush at (cx, cy) moves by (dx, dy). The paint
    // under it is carried along: offset(x) ← offset(x − d·w) + d·w.
    function smudge(cx, cy, dx, dy) {
      // copy only the rows under the brush (and one either side) as the source
      var i0 = Math.max(0, Math.floor((cx - R) / G)), i1 = Math.min(nx - 1, Math.ceil((cx + R) / G));
      var j0 = Math.max(0, Math.floor((cy - R) / G)), j1 = Math.min(ny - 1, Math.ceil((cy + R) / G));
      var a = Math.max(0, j0 - 1) * nx * 2, b = Math.min(ny, j1 + 2) * nx * 2;
      tmp.set(off.subarray(a, b), a);
      for (var j = j0; j <= j1; j++) {
        for (var i = i0; i <= i1; i++) {
          var x = (i + 0.5) * G, y = (j + 0.5) * G;
          var q = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (R * R);
          if (q >= 1) continue;
          var w = (1 - q) * (1 - q) * STRENGTH;
          var mx = dx * w, my = dy * w;
          sample(tmp, x - mx, y - my, smp);
          var ox = smp[0] + mx, oy = smp[1] + my;
          var len = Math.sqrt(ox * ox + oy * oy);
          if (len > M) { ox *= M / len; oy *= M / len; }
          var n = (j * nx + i) * 2;
          off[n] = ox; off[n + 1] = oy;
        }
      }
    }

    function frame(now) {
      raf = 0;
      var dt = lastT ? Math.min((now - lastT) / 1000, 0.1) : 0.016;
      lastT = now;
      var decay = Math.exp(-dt / TAU), max = 0;
      for (var n = 0, p = 0; n < off.length; n += 2, p += 4) {
        var ox = off[n] * decay, oy = off[n + 1] * decay;
        off[n] = ox; off[n + 1] = oy;
        var len = Math.sqrt(ox * ox + oy * oy);
        if (len > max) max = len;
        bytes[p] = clamp(Math.round((0.5 + ox / (2 * M)) * 255), 0, 255);
        bytes[p + 1] = clamp(Math.round((0.5 + oy / (2 * M)) * 255), 0, 255);
        bytes[p + 2] = clamp(Math.round(len / 5 * 255), 0, 255);   // visible from ≈0 to 5 px of stretch
        bytes[p + 3] = 255;
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texField);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nx, ny, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (max > 0.25) {
        raf = requestAnimationFrame(frame);
      } else {                           // settled: back to the page itself
        off.fill(0);
        canvas.style.visibility = 'hidden';
        visible = false;
        lastT = 0;
      }
    }

    function over(cx, cy) {
      var r = card.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return true;
      if (!ext) return false;
      var e = ext.getBoundingClientRect();
      return e.width > 0 && cx >= e.left + e.width * 0.45 && cx <= e.right && cy >= e.top && cy <= e.bottom;
    }

    function onMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (root.classList.contains('intro-on')) return;
      if (!over(e.clientX, e.clientY)) { hasLast = false; return; }
      if (!setup()) return;
      if (!visible) { build(); canvas.style.visibility = 'visible'; visible = true; }
      var h = k();
      var x = (e.clientX - h.r.left) / h.s - box.x, y = (e.clientY - h.r.top) / h.s - box.y;
      if (hasLast) {
        var dx = x - lastX, dy = y - lastY;
        var steps = Math.min(12, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 6));
        for (var s = 1; s <= steps; s++) {
          smudge(lastX + dx * (s - 1) / steps, lastY + dy * (s - 1) / steps, dx / steps, dy / steps);
        }
      }
      lastX = x; lastY = y; hasLast = true;
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function onLeave() { hasLast = false; }

    function update() {
      var want = finePointer.matches && !reducedMotion.matches;
      if (want === active) return;
      active = want;
      if (want) {
        if (ext && !ext._smearMask) {      // the columns mask, as an image for the canvas
          var mi = new Image();
          mi.src = 'assets/stones-columns-mask.png';
          ext._smearMask = mi;
        }
        hero.addEventListener('pointermove', onMove, { passive: true });
        hero.addEventListener('pointerleave', onLeave);
      } else {
        hero.removeEventListener('pointermove', onMove);
        hero.removeEventListener('pointerleave', onLeave);
        hasLast = false;
        if (off) off.fill(0);
      }
    }
    update();
    finePointer.addEventListener && finePointer.addEventListener('change', update);
    reducedMotion.addEventListener && reducedMotion.addEventListener('change', update);
  }

  /* ------------------------------------------------------------------
     2b. Hero lines — the Figma ripple paths sway like strings near the cursor
     ------------------------------------------------------------------ */
  function initRipples() {
    var host = document.getElementById('ripples');
    var hero = host && host.closest('.hero');
    if (!host || !window.WAPNY_RIPPLES_SVG) return;

    host.innerHTML = window.WAPNY_RIPPLES_SVG;
    var svg = host.querySelector('svg');
    if (!svg) return;
    svg.removeAttribute('style');
    svg.setAttribute('aria-hidden', 'true');

    var VW = 1440, VH = 930;
    var NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

    // Each path is "M x y C x y x y x y C …" — keep the base coordinates.
    var lines = Array.prototype.map.call(svg.querySelectorAll('path'), function (el) {
      var nums = (el.getAttribute('d').match(NUM) || []).map(Number);
      var minY = Infinity, maxY = -Infinity;
      for (var i = 1; i < nums.length; i += 2) {
        if (nums[i] < minY) minY = nums[i];
        if (nums[i] > maxY) maxY = nums[i];
      }
      return { el: el, base: nums, d0: el.getAttribute('d'), minY: minY, maxY: maxY, dirty: false };
    });

    var SX = 240;          // horizontal reach of the cursor (design px)
    var SY = 115;          // vertical reach
    var SWAY = 13;         // max string oscillation, design px
    var PUSH = 9;          // lines part slightly around the cursor

    var ptr = { x: VW / 2, y: VH / 2 };   // target (svg units)
    var pos = { x: VW / 2, y: VH / 2 };   // smoothed
    var last = null;
    var energy = 0;        // grows with cursor speed, decays over time
    var presence = 0, presenceTarget = 0;
    var t = 0, prev = 0, raf = 0, active = false;

    function build(line) {
      var b = line.base, out = 'M' + b[0] + ' ' + fy(b[0], b[1]);
      for (var i = 2; i < b.length; i += 6) {
        out += 'C' + b[i] + ' ' + fy(b[i], b[i + 1]).toFixed(2) +
               ' ' + b[i + 2] + ' ' + fy(b[i + 2], b[i + 3]).toFixed(2) +
               ' ' + b[i + 4] + ' ' + fy(b[i + 4], b[i + 5]).toFixed(2);
      }
      return out;
    }

    // displaced y for a point of the base drawing
    function fy(x, y) {
      var dx = x - pos.x, dy = y - pos.y;
      var gx = Math.exp(-(dx * dx) / (2 * SX * SX));
      if (gx < 0.004) return y;
      var gy = Math.exp(-(dy * dy) / (2 * SY * SY));
      var sway = SWAY * energy * gx * gy * Math.sin(x * 0.019 - t * 4.2 + y * 0.012);
      var push = PUSH * presence * gx * (dy / SY) * gy;
      return y + sway + push;
    }

    function frame(now) {
      var dt = prev ? Math.min((now - prev) / 1000, 0.05) : 0.016;
      prev = now;
      t += dt;

      pos.x += (ptr.x - pos.x) * 0.1;
      pos.y += (ptr.y - pos.y) * 0.1;
      presence += (presenceTarget - presence) * 0.06;
      energy *= Math.pow(0.35, dt);           // ≈ 65% lost per second

      var reachTop = pos.y - SY * 3.2 - 20, reachBottom = pos.y + SY * 3.2 + 20;
      var calm = energy < 0.003 && presence < 0.003;

      for (var i = 0; i < lines.length; i++) {
        var l = lines[i];
        var near = l.maxY > reachTop && l.minY < reachBottom;
        if (near && !calm) {
          l.el.setAttribute('d', build(l));
          l.dirty = true;
        } else if (l.dirty) {
          l.el.setAttribute('d', l.d0);
          l.dirty = false;
        }
      }

      var settled = calm ||
        (energy < 0.003 && Math.abs(ptr.x - pos.x) < 0.2 && Math.abs(ptr.y - pos.y) < 0.2 &&
         Math.abs(presenceTarget - presence) < 0.003);

      if (settled) { raf = 0; prev = 0; }
      else raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }

    function toSvg(e) {
      var r = svg.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * VH };
    }

    function onMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var p = toSvg(e);
      if (last) {
        var speed = Math.hypot(p.x - last.x, p.y - last.y);
        energy = Math.min(1, energy + speed * 0.0035);
      }
      last = p;
      ptr.x = p.x; ptr.y = p.y;
      presenceTarget = 1;
      kick();
    }
    function onLeave() { presenceTarget = 0; last = null; kick(); }

    function update() {
      var want = finePointer.matches && !reducedMotion.matches;
      if (want === active) return;
      active = want;
      if (want) {
        hero.addEventListener('pointermove', onMove, { passive: true });
        hero.addEventListener('pointerleave', onLeave);
      } else {
        hero.removeEventListener('pointermove', onMove);
        hero.removeEventListener('pointerleave', onLeave);
        energy = 0; presence = presenceTarget = 0;
        lines.forEach(function (l) { if (l.dirty) { l.el.setAttribute('d', l.d0); l.dirty = false; } });
      }
    }
    update();
    finePointer.addEventListener && finePointer.addEventListener('change', update);
    reducedMotion.addEventListener && reducedMotion.addEventListener('change', update);

    /* After the intro: before the content appears, the stripes flow for a
       moment like slow water. Each line moves as a whole (transform only —
       its shape is untouched), with a phase that shifts down the stack, so
       neighbouring lines drift gently relative to one another. */
    function flow() {
      if (reducedMotion.matches) return;
      var DURATION = 3600;               // rises 0–1.2 s, settles 2.2–3.6 s
      var PERIOD = 3800;                 // one slow undulation, ms
      var TAU = Math.PI * 2;
      var start = 0;
      lines.forEach(function (l) {
        l.phase = (l.minY / VH) * TAU * 1.6;
        l.el.style.transformOrigin = (VW / 2) + 'px ' + (VH / 2) + 'px';
      });
      function smooth(a, b, t) {
        var x = clamp((t - a) / (b - a), 0, 1);
        return x * x * (3 - 2 * x);
      }
      function step(now) {
        if (!start) start = now;
        var t = now - start;
        var env = smooth(0, 1200, t) * (1 - smooth(2200, DURATION, t));
        var w = t / PERIOD * TAU;
        for (var i = 0; i < lines.length; i++) {
          var ph = lines[i].phase;
          var y = env * (7 * Math.sin(w - ph) + 2.5 * Math.sin(w * .6 + ph * 1.7));
          var tilt = env * .3 * Math.sin(w * .8 - ph + 1);
          lines[i].el.style.transform = 'translate(0px,' + y.toFixed(2) + 'px) skewY(' + tilt.toFixed(3) + 'deg)';
        }
        if (t < DURATION) requestAnimationFrame(step);
        else lines.forEach(function (l) { l.el.style.transform = ''; });
      }
      requestAnimationFrame(step);
    }
    document.addEventListener('wapny:hero-enter', flow);

    /* The Figma lines fade out (gradient stops ≈ 0) where the photo and the
       nav sit on top of them. While that content is still hidden, those
       gaps would read as white patches — so during the intro and the pause
       the gaps are filled to the lines' usual strength, and each one fades
       back to its original value together with the element above it. */
    var FLOOR = .13;                     // the lines' usual minimum opacity
    var gaps = [];                       // stops that were lifted
    if (root.classList.contains('intro-on')) {
      lines.forEach(function (l) {
        var m = /url\(#([^)]+)\)/.exec(l.el.getAttribute('stroke') || '');
        var grad = m && svg.getElementById ? svg.getElementById(m[1]) : null;
        if (!grad) return;
        Array.prototype.forEach.call(grad.querySelectorAll('stop'), function (stop) {
          var o = parseFloat(stop.getAttribute('stop-opacity'));
          if (isNaN(o) || o >= FLOOR) return;
          var x = (parseFloat(stop.getAttribute('offset')) || 0) * VW;
          gaps.push({ stop: stop, orig: o, x: x, y: lineYAt(l, x), delay: 0 });
          stop.setAttribute('stop-opacity', FLOOR);
        });
      });
    }

    // y of a line near x, from the points of its base drawing
    function lineYAt(l, x) {
      var b = l.base, best = Infinity, y = (l.minY + l.maxY) / 2;
      for (var i = 0; i + 1 < b.length; i += 2) {
        var d = Math.abs(b[i] - x);
        if (d < best) { best = d; y = b[i + 1]; }
      }
      return y;
    }

    function unveil() {
      if (!gaps.length) return;
      // same order and timing as the CSS entrance (.hero-enter, --enter)
      var START = 1200, STEP = 260, DUR = 1300, PAD = 24;
      var parts = [
        ['.site-header__logo', 0], ['.site-header__cta', 1],
        ['.nav-list > li:nth-child(1)', 2], ['.nav-list > li:nth-child(2)', 3],
        ['.nav-list > li:nth-child(3)', 4], ['.portrait', 5], ['.venice-ext', 6]
      ];
      var box = svg.getBoundingClientRect();
      var rects = [];
      parts.forEach(function (p) {
        var el = hero.querySelector(p[0]);
        if (!el || !box.width) return;
        var r = el.getBoundingClientRect();
        if (!r.width) return;
        rects.push({
          l: (r.left - box.left) / box.width * VW - PAD, r: (r.right - box.left) / box.width * VW + PAD,
          t: (r.top - box.top) / box.height * VH - PAD, b: (r.bottom - box.top) / box.height * VH + PAD,
          delay: START + p[1] * STEP
        });
      });
      // each gap follows the element over it (or, near the edges, the closest one)
      gaps.forEach(function (g) {
        var best = Infinity;
        g.delay = START;
        for (var i = 0; i < rects.length; i++) {
          var q = rects[i];
          var dx = Math.max(q.l - g.x, 0, g.x - q.r), dy = Math.max(q.t - g.y, 0, g.y - q.b);
          var d = dx * dx + dy * dy;
          if (d < best) { best = d; g.delay = q.delay; }
        }
      });

      if (reducedMotion.matches) {       // content shows at once: so do the gaps
        gaps.forEach(function (g) { g.stop.setAttribute('stop-opacity', g.orig); });
        return;
      }
      var start = 0, last = 0;
      gaps.forEach(function (g) { last = Math.max(last, g.delay + DUR); });
      function step(now) {
        if (!start) start = now;
        var t = now - start;
        for (var i = 0; i < gaps.length; i++) {
          var g = gaps[i];
          var k = clamp((t - g.delay) / DUR, 0, 1);
          if (k <= 0 || g.done) continue;
          k = 1 - Math.pow(1 - k, 3);    // ease-out, like the content
          g.stop.setAttribute('stop-opacity', (FLOOR + (g.orig - FLOOR) * k).toFixed(4));
          if (k >= 1) g.done = true;
        }
        if (t < last) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    document.addEventListener('wapny:hero-enter', unveil);
  }

  /* ------------------------------------------------------------------
     3. Layered transition — Contact runs up over the sticky hero like
        the sea up a beach
        The layer still slides over the hero with the scroll. Its leading
        edge is drawn on a canvas (.contact__shore): dark water with an
        irregular edge of soft white foam, lace behind it and a few light
        glints on the water, and a thin film of water running ahead.
        Everything is a function of the scroll position alone — the shape
        of the edge, where the foam sits, how far the water has run — so it
        is fully reversible: scrolling down the water washes up over the
        hero, scrolling up it draws back down and the hero reappears; stop
        anywhere and the water stops there. It starts the moment the layer
        appears; once the layer is in place the edge has calmed into a
        straight one and the canvas is hidden. Reduced motion: no shore.
     ------------------------------------------------------------------ */
  function initLayers() {
    var page = document.querySelector('.page');
    var contact = document.getElementById('contact');
    if (!page || !contact) return;

    var canvas = contact.querySelector('.contact__shore');
    var ctx = canvas && canvas.getContext && canvas.getContext('2d');
    var W = 0, BAND = 0, INNER = 30, dpr = 1, shown = false;
    var bubbles = [], clumps = [], glints = [];

    function smooth(a, b, t) {
      var x = clamp((t - a) / (b - a), 0, 1);
      return x * x * (3 - 2 * x);
    }
    function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
    // smooth 1-D value noise, 0…1
    function noise(t) {
      var i = Math.floor(t), f = t - i;
      f = f * f * (3 - 2 * f);
      return hash(i) * (1 - f) + hash(i + 1) * f;
    }
    // the water is there at once, and lies down flat before the layer is in place
    function envelope(p) { return smooth(0, 0.035, p) * (1 - smooth(0.72, 0.97, p)); }

    // fixed sets of foam (seeded, so always the same): bubbles, gathered in
    // patches like real foam; soft clumps right behind the edge; glints
    function seed() {
      bubbles = []; clumps = []; glints = [];
      var nb = Math.round(W / 2.2), nc = Math.round(W / 12), ng = Math.round(W / 36);
      for (var i = 0; i < nb; i++) {
        var depth = Math.pow(hash(i * 3.1 + 1), 2.2);           // most foam right at the edge
        var u = hash(i * 7.7 + 2);
        if (depth > 0.15 && noise(u * W / 70 + 300) < 0.38) continue;   // gaps between patches
        bubbles.push({
          u: u, d: depth,
          r: 1 + 4.6 * hash(i * 1.9 + 3) * (1 - depth * 0.6),
          a: (0.35 + 0.55 * hash(i * 5.3 + 4)) * (1 - depth * 0.5),
          drift: 30 + 70 * hash(i * 2.7 + 5)
        });
      }
      for (var c = 0; c < nc; c++) {
        clumps.push({ u: hash(c * 5.9 + 11), d: 0.5 * Math.pow(hash(c * 2.3 + 12), 3),
                      r: 5 + 7 * hash(c * 8.9 + 13), a: 0.22 + 0.3 * hash(c * 6.7 + 14),
                      drift: 25 + 50 * hash(c * 3.3 + 15) });
      }
      for (var j = 0; j < ng; j++) {
        glints.push({ u: hash(j * 9.1 + 6), d: 0.35 + 0.6 * hash(j * 4.3 + 7),
                      w: 8 + 26 * hash(j * 6.1 + 8), a: 0.06 + 0.14 * hash(j * 3.7 + 9),
                      drift: 20 + 60 * hash(j * 8.3 + 10) });
      }
    }

    function resize() {
      if (!ctx) return;
      W = contact.clientWidth;
      BAND = clamp(W * 0.11, 64, 170);   // how far the water can run up, px
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.style.top = -BAND + 'px';
      canvas.style.height = (BAND + INNER) + 'px';
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round((BAND + INNER) * dpr);
      seed();
    }

    function draw(p) {
      var env = envelope(p);
      if (env < 0.003 || !W) {
        if (shown) { canvas.style.visibility = 'hidden'; shown = false; }
        return;
      }
      var H = BAND + INNER;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // the edge: an irregular line of foam that advances and draws back
      var STEP = 4, n = Math.ceil(W / STEP), edge = new Array(n + 1);
      for (var i = 0; i <= n; i++) {
        var x = i * STEP;
        var h = 0.5 * noise(x / 380 + p * 1.6) +
                0.32 * noise(x / 150 - p * 2.4 + 40) +
                0.18 * noise(x / 55 + p * 5 + 90);
        edge[i] = BAND - env * BAND * (0.14 + 0.82 * h);
      }
      function edgeAt(x) {
        var k = clamp(x / STEP, 0, n), i0 = Math.floor(k), i1 = Math.min(i0 + 1, n);
        return edge[i0] + (edge[i1] - edge[i0]) * (k - i0);
      }
      function trace(offset) {
        ctx.moveTo(0, edge[0] + offset(0));
        for (var i = 1; i <= n; i++) ctx.lineTo(i * STEP, edge[i] + offset(i * STEP));
      }

      // a thin film of water running ahead of the foam over the sand
      ctx.beginPath();
      trace(function (x) { return -(4 + 9 * noise(x / 90 + p * 3 + 7)) * env; });
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.fillStyle = 'rgba(11, 11, 11, .1)';
      ctx.fill();

      // the dark water
      ctx.beginPath();
      trace(function () { return 0; });
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.fillStyle = '#0b0b0b';
      ctx.fill();

      var F = 10 + BAND * 0.3 * env;     // depth of the foam behind the edge
      var foam = smooth(0, 0.25, env);

      // light glints on the water, behind the foam
      ctx.lineCap = 'round';
      for (var g = 0; g < glints.length; g++) {
        var gl = glints[g];
        var gx = ((gl.u * W + p * gl.drift * 3) % W + W) % W;
        var gy = edgeAt(gx) + F + gl.d * (H - edgeAt(gx) - F);
        if (gy > H - 2) continue;
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (gl.a * foam).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(gx - gl.w / 2, gy); ctx.lineTo(gx + gl.w / 2, gy + 1); ctx.stroke();
      }

      // a soft glow of foam along the edge, then the edge itself, broken up
      ctx.lineJoin = 'round';
      ctx.beginPath(); trace(function () { return 3; });
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.16 * foam).toFixed(3) + ')';
      ctx.lineWidth = 12; ctx.stroke();
      ctx.setLineDash([60, 8, 24, 5, 110, 12, 16, 4, 44, 10]);
      ctx.lineDashOffset = -p * 220;
      ctx.beginPath(); trace(function () { return 1; });
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.82 * foam).toFixed(3) + ')';
      ctx.lineWidth = 4; ctx.stroke();
      // lace further back
      ctx.setLineDash([4, 9, 14, 6, 3, 11, 26, 8, 8, 13]);
      ctx.lineDashOffset = p * 140;
      ctx.beginPath(); trace(function (x) { return F * (0.55 + 0.35 * noise(x / 120 - p * 2 + 60)); });
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.32 * foam).toFixed(3) + ')';
      ctx.lineWidth = 1.3; ctx.stroke();
      ctx.setLineDash([]);

      // soft clumps of foam just behind the edge: the white mass of the wave
      for (var q = 0; q < clumps.length; q++) {
        var cl = clumps[q];
        var cx = ((cl.u * W + p * cl.drift) % W + W) % W;
        var cy = edgeAt(cx) + 2 + cl.d * F;
        var cr = cl.r * (0.6 + 0.4 * env);
        var ca = (cl.a * 1.4 * foam).toFixed(3);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1.6, 1);                // flattened along the edge
        var grad = ctx.createRadialGradient(0, 0, 0, 0, 0, cr);
        grad.addColorStop(0, 'rgba(255, 255, 255, ' + ca + ')');
        grad.addColorStop(0.55, 'rgba(255, 255, 255, ' + (ca * 0.6).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(0, 0, cr, 0, 6.2832); ctx.fill();
        ctx.restore();
      }

      // the bubbles of the foam: thick at the edge, thinning out behind it
      for (var b = 0; b < bubbles.length; b++) {
        var bb = bubbles[b];
        var bx = ((bb.u * W + p * bb.drift) % W + W) % W;
        var by = edgeAt(bx) + 1 + bb.d * F;
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (bb.a * foam).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(bx, by, bb.r * (0.6 + 0.4 * env), 0, 6.2832); ctx.fill();
      }

      if (!shown) { canvas.style.visibility = 'visible'; shown = true; }
    }

    var ticking = false;
    function measure() {
      ticking = false;
      var top = contact.getBoundingClientRect().top;
      var vh = window.innerHeight;
      var p = clamp(1 - top / vh, 0, 1);
      page.style.setProperty('--cover', p.toFixed(4));
      if (p > 0.12) contact.classList.add('is-in');
      if (ctx && !reducedMotion.matches) {
        if (contact.clientWidth !== W) resize();
        draw(p);                          // straight from the scroll position
      } else if (shown) {
        canvas.style.visibility = 'hidden'; shown = false;
      }
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(measure); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    measure();
  }

  /* ------------------------------------------------------------------
     Contact form — front-end only for now (no backend yet)
     ------------------------------------------------------------------ */
  function initForm() {
    var form = document.getElementById('inquiryForm');
    var status = document.getElementById('inquiryStatus');
    if (!form || !status) return;
    var original = status.textContent;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        status.textContent = 'Please add your name and a way to reach you.';
        var bad = form.querySelector(':invalid');
        if (bad) bad.focus();
        return;
      }
      status.textContent = 'Thank you — I’ll get back to you soon.';
      form.reset();
      setTimeout(function () { status.textContent = original; }, 6000);
    });
  }

  initIntro();
  initAccordion();
  initSmear();
  initRipples();
  initLayers();
  initForm();
})();
