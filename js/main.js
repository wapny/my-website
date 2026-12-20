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
     2a. Portrait — a living surface under water
        The portrait never moves. While the cursor moves over it, it is as
        if a sheet of clear water lay on the photo and the cursor ran
        through it: waves spread from its path across the whole composite
        picture and bend what lies under them — the features and the
        background swim and refract, with a little light on the crests —
        and the water right at the cursor draws the picture along with it,
        so it flows after the movement. When the cursor stops or leaves,
        the water calms and the photo comes back sharp, cleanly, in about
        1.5 s. Over the face the bending is softer, so it stays readable.

        How: one WebGL canvas over the whole composite portrait (the card,
        its masked face layer and the attached Venice piece on the left,
        redrawn once into a texture exactly as the page shows them). On a
        coarse grid (8 px cells) the CPU runs a damped wave equation — the
        cursor presses soft dents into it along its path — and a small drag
        field. The shader looks the picture up through the slope of the
        water plus the drag, and lights the slope a little. Where the water
        is flat the canvas shows the picture exactly as the page does; once
        all is calm it is hidden and the page itself shows. Touch devices and
        reduced motion: none.
     ------------------------------------------------------------------ */
  function initSmear() {
    var card = document.querySelector('.portrait__card');
    var head = card && card.querySelector('.portrait__head');
    var ext = document.querySelector('.venice-ext__raccord');
    var host = card && card.closest('.hero__inner');
    var hero = card && card.closest('.hero');
    if (!card || !host || !hero) return;

    var G = 8;                           // grid cell, px
    var PAD = 64;                        // room around the portrait, px
    var M = 22;                          // longest displacement, px
    var RD = 26;                         // radius of a dent, px
    var DENT = 0.45;                     // dent depth per px of cursor travel
    var HMAX = 20;                       // deepest the water may be pressed
    var REFR = 3.4;                      // px of displacement per unit of slope
    var DAMP = 0.955;                    // wave damping per step
    var RIM = 6;                         // cells of still water at the rim (no echoes)
    var STEP = 1 / 60;                   // wave step, s
    var R = 72, DRAG = 0.35, DM = 22;    // the pull right at the cursor: radius, share, max px
    var TAU = 0.35;                      // the pull settles, s
    var FACE_SOFT = 0.7;                 // share of the bending taken away over the face
    var BG = [248 / 255, 250 / 255, 253 / 255];   // --c-hero-bg

    var canvas = null, gl = null, prog = null, texImg = null, texField = null;
    var box = null, cbox = null, nx = 0, ny = 0, off = null, tmp = null, bytes = null;
    var hc = null, hp = null, hs = null, hb = null, face = null, damp = null, acc = 0;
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
      cbox = c;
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
      '  vec2 o = (f.rg * 2. - 1.) * m / size;' +
      // the picture seen through the water: mostly sharp, a touch softened
      '  vec4 c = tap(v - o) * .6 + tap(v - o * .97) * .2 + tap(v - o * 1.03) * .2;' +
      '  vec4 c0 = tap(v);' +
      '  float a0 = c0.a;' +
      // where the bent look-up falls outside the picture, keep the picture as it is
      '  c += c0 * (1. - c.a);' +
      '  vec3 rgb = c.rgb + bg * (1. - c.a);' +
      // light on the slopes: crests a little brighter, troughs a little deeper
      '  float lt = f.a * 2. - 1.;' +
      '  rgb = lt > 0. ? mix(rgb, vec3(1.), lt * .2) : rgb * (1. + lt * .14);' +
      '  float a = a0;' +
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

    // (re)build the picture and the grids — when the water starts from rest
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
      hc = new Float32Array(nx * ny);
      hp = new Float32Array(nx * ny);
      hs = new Float32Array(nx * ny);
      hb = new Float32Array(nx * ny);
      // where the face is (as face-mask.svg places it): bend it less there
      face = new Float32Array(nx * ny);
      var fx = cbox.x - box.x + 0.5422 * cbox.w, fy = cbox.y - box.y + 0.3183 * cbox.h;
      var rx = 0.19 * cbox.w, ry = 0.15 * cbox.h;
      for (var j = 0; j < ny; j++) {
        for (var i = 0; i < nx; i++) {
          var ex = ((i + 0.5) * G - fx) / rx, ey = ((j + 0.5) * G - fy) / ry;
          var d = Math.sqrt(ex * ex + ey * ey);
          face[j * nx + i] = d < 1 ? 1 : d > 1.7 ? 0 : 1 - (d - 1) / 0.7;
        }
      }
      // the water calms towards the rim, so waves fade out there instead of echoing
      damp = new Float32Array(nx * ny);
      for (var jj = 0; jj < ny; jj++) {
        for (var ii = 0; ii < nx; ii++) {
          var e = Math.min(ii, jj, nx - 1 - ii, ny - 1 - jj) / RIM;
          damp[jj * nx + ii] = DAMP * (e >= 1 ? 1 : 0.82 + 0.18 * e);
        }
      }
      acc = 0;
    }

    // bilinear read of the drag grid at (x, y) px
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

    // the water right at the cursor (at cx, cy, moving by dx, dy) carries
    // the picture a little way along: offset(x) ← offset(x − d·w) + d·w
    function drag(cx, cy, dx, dy) {
      var i0 = Math.max(0, Math.floor((cx - R) / G)), i1 = Math.min(nx - 1, Math.ceil((cx + R) / G));
      var j0 = Math.max(0, Math.floor((cy - R) / G)), j1 = Math.min(ny - 1, Math.ceil((cy + R) / G));
      var a = Math.max(0, j0 - 1) * nx * 2, b = Math.min(ny, j1 + 2) * nx * 2;
      tmp.set(off.subarray(a, b), a);
      for (var j = j0; j <= j1; j++) {
        for (var i = i0; i <= i1; i++) {
          var x = (i + 0.5) * G, y = (j + 0.5) * G;
          var q = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (R * R);
          if (q >= 1) continue;
          var w = (1 - q) * (1 - q) * DRAG;
          var mx = dx * w, my = dy * w;
          sample(tmp, x - mx, y - my, smp);
          var ox = smp[0] + mx, oy = smp[1] + my;
          var len = Math.sqrt(ox * ox + oy * oy);
          if (len > DM) { ox *= DM / len; oy *= DM / len; }
          var n = (j * nx + i) * 2;
          off[n] = ox; off[n + 1] = oy;
        }
      }
    }

    // a soft dent in the water at (cx, cy) px, with the water it pushes
    // aside as a low rim around it — no water is lost, so the picture as a
    // whole never shifts, only bends locally
    function dent(cx, cy, depth) {
      var r = RD / G, reach = Math.ceil(r * 4.6);
      var ci = cx / G - 0.5, cj = cy / G - 0.5;
      var i0 = Math.max(1, Math.floor(ci - reach)), i1 = Math.min(nx - 2, Math.ceil(ci + reach));
      var j0 = Math.max(1, Math.floor(cj - reach)), j1 = Math.min(ny - 2, Math.ceil(cj + reach));
      for (var j = j0; j <= j1; j++) {
        for (var i = i0; i <= i1; i++) {
          var q = ((i - ci) * (i - ci) + (j - cj) * (j - cj)) / (r * r);
          if (q > 21) continue;
          var n = j * nx + i;
          var room = 1 - Math.min(1, Math.abs(hc[n]) / HMAX);   // softer as it deepens
          hc[n] -= depth * (Math.exp(-q) - 0.25 * Math.exp(-q / 4)) * room;
        }
      }
    }

    // one step of the damped wave equation (the rim stays still)
    function wave() {
      for (var j = 1; j < ny - 1; j++) {
        for (var i = 1, n = j * nx + 1; i < nx - 1; i++, n++) {
          hp[n] = ((hc[n - 1] + hc[n + 1] + hc[n - nx] + hc[n + nx]) * 0.5 - hp[n]) * damp[n];
        }
      }
      var t = hc; hc = hp; hp = t;
    }

    // a smooth copy of the water ([1 2 1] both ways), for clean slopes
    function smooth() {
      var j, i, n;
      for (j = 0; j < ny; j++) {
        for (i = 1, n = j * nx + 1; i < nx - 1; i++, n++) hb[n] = (hc[n - 1] + 2 * hc[n] + hc[n + 1]) * 0.25;
      }
      for (j = 1; j < ny - 1; j++) {
        for (i = 0, n = j * nx; i < nx; i++, n++) hs[n] = (hb[n - nx] + 2 * hb[n] + hb[n + nx]) * 0.25;
      }
    }

    function frame(now) {
      raf = 0;
      var dt = lastT ? Math.min((now - lastT) / 1000, 0.1) : 0.016;
      lastT = now;
      acc += dt;
      var steps = 0;
      while (acc >= STEP && steps < 4) { wave(); acc -= STEP; steps++; }
      if (steps === 4) acc = 0;
      smooth();
      var decay = Math.exp(-dt / TAU), max = 0, hmax = 0;
      for (var j = 0, n = 0; j < ny; j++) {
        for (var i = 0; i < nx; i++, n++) {
          var o = n * 2, p = n * 4;
          var ox = off[o] * decay, oy = off[o + 1] * decay;
          off[o] = ox; off[o + 1] = oy;
          var sx = i > 0 && i < nx - 1 ? (hs[n + 1] - hs[n - 1]) * 0.5 : 0;
          var sy = j > 0 && j < ny - 1 ? (hs[n + nx] - hs[n - nx]) * 0.5 : 0;
          var f = 1 - FACE_SOFT * face[n];
          var tx = (ox + sx * REFR) * f, ty = (oy + sy * REFR) * f;
          var len = Math.sqrt(tx * tx + ty * ty);
          if (len > M) { tx *= M / len; ty *= M / len; len = M; }
          if (len > max) max = len;
          var ah = Math.abs(hc[n]);
          if (ah > hmax) hmax = ah;
          var lt = clamp(-(sx * 0.6 + sy * 0.8) / 7, -1, 1) * f;
          bytes[p] = clamp(Math.round((0.5 + tx / (2 * M)) * 255), 0, 255);
          bytes[p + 1] = clamp(Math.round((0.5 + ty / (2 * M)) * 255), 0, 255);
          bytes[p + 2] = 255;            // the whole canvas shows while the water moves
          bytes[p + 3] = clamp(Math.round((0.5 + lt * 0.5) * 255), 0, 255);
        }
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texField);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nx, ny, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (max > 0.25 || hmax > 2) {
        raf = requestAnimationFrame(frame);
      } else {                           // calm: back to the page itself
        off.fill(0); hc.fill(0); hp.fill(0);
        canvas.style.visibility = 'hidden';
        visible = false;
        lastT = 0;
      }
    }

    // the portrait and the Venice piece have finished floating in (the
    // canvas is placed where they are when the water starts)
    function settled() {
      var els = [card.closest('.portrait'), ext && ext.closest('.venice-ext')];
      for (var i = 0; i < els.length; i++) {
        var a = els[i] && els[i].getAnimations ? els[i].getAnimations() : [];
        for (var j = 0; j < a.length; j++) if (a[j].playState === 'running') return false;
      }
      return true;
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
      if (!visible && !settled()) return;
      if (!setup()) return;
      if (!visible) { build(); canvas.style.visibility = 'visible'; visible = true; }
      var h = k();
      var x = (e.clientX - h.r.left) / h.s - box.x, y = (e.clientY - h.r.top) / h.s - box.y;
      if (hasLast) {
        var dx = x - lastX, dy = y - lastY;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var steps = Math.min(12, Math.ceil(dist / 6));
        for (var s = 1; s <= steps; s++) {
          var px = lastX + dx * (s - 1) / steps, py = lastY + dy * (s - 1) / steps;
          drag(px, py, dx / steps, dy / steps);
          dent(px, py, DENT * Math.min(dist / steps, 10));
        }
      }
      lastX = x; lastY = y; hasLast = true;
      if (!raf) raf = requestAnimationFrame(frame);
    }
    function onLeave() { hasLast = false; }
    // the layout changed under the water: calm it at once (it is rebuilt
    // where the portrait now is on the next stroke)
    function onResize() {
      if (!visible) return;
      if (raf) cancelAnimationFrame(raf);
      raf = 0; lastT = 0; hasLast = false;
      off.fill(0); hc.fill(0); hp.fill(0);
      canvas.style.visibility = 'hidden';
      visible = false;
    }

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
        window.addEventListener('resize', onResize);
      } else {
        hero.removeEventListener('pointermove', onMove);
        hero.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('resize', onResize);
        onResize();
        hasLast = false;
        if (off) { off.fill(0); hc.fill(0); hp.fill(0); }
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

    // the lines' colour: a deeper, darker blue than the Figma #6488AB
    // (same opacities and width, so they stay fine and light)
    var LINE = '#2C5A92';
    Array.prototype.forEach.call(svg.querySelectorAll('stop'), function (s) { s.setAttribute('stop-color', LINE); });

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

    /* Right after the intro: one soft water glint runs over the field — a
       wide band, light blue at its edges and deep blue in the middle, that
       passes diagonally from the top left to the bottom right, so the
       lines light up one after another as if a thin stream ran over them,
       then they are back to their calm blue. Drawn on fine copies of the
       lines (same shape and motion as the lines, read each frame), stroked
       with a moving gradient; removed when it has passed. */
    function glint() {
      if (reducedMotion.matches) return;
      var NS = 'http://www.w3.org/2000/svg';
      var DELAY = 250, DUR = 1700;
      var DX = 1440, DY = 500;                       // direction of the run
      var LEN = Math.sqrt(DX * DX + DY * DY);
      var ux = DX / LEN, uy = DY / LEN;
      var defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(NS, 'defs'), svg.firstChild);
      var grad = document.createElementNS(NS, 'linearGradient');
      grad.setAttribute('id', 'ripplesGlint');
      grad.setAttribute('gradientUnits', 'userSpaceOnUse');
      grad.setAttribute('x1', 0); grad.setAttribute('y1', 0);
      grad.setAttribute('x2', DX); grad.setAttribute('y2', DY);
      [[0, '#8EC1EE', 0], [.39, '#8EC1EE', 0], [.46, '#8EC1EE', .5], [.5, '#123F7C', .78],
       [.54, '#8EC1EE', .5], [.61, '#8EC1EE', 0], [1, '#8EC1EE', 0]].forEach(function (s) {
        var st = document.createElementNS(NS, 'stop');
        st.setAttribute('offset', s[0]); st.setAttribute('stop-color', s[1]); st.setAttribute('stop-opacity', s[2]);
        grad.appendChild(st);
      });
      defs.appendChild(grad);
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('fill', 'none');
      g.setAttribute('stroke', 'url(#ripplesGlint)');
      g.setAttribute('stroke-width', '1.4');
      g.setAttribute('stroke-linecap', 'round');
      var copies = lines.map(function (l) {
        var p = document.createElementNS(NS, 'path');
        p.setAttribute('d', l.el.getAttribute('d'));
        g.appendChild(p);
        return p;
      });
      svg.appendChild(g);
      // the band's middle (at half the gradient) runs from before the field's
      // top-left corner to beyond its bottom-right one
      var mid = LEN / 2, far = 1440 * ux + 930 * uy, from = -mid - 220, to = far - mid + 220;
      var start = 0;
      function step(now) {
        if (!start) start = now;
        var t = now - start - DELAY;
        if (t < 0) { requestAnimationFrame(step); return; }
        var k = Math.min(1, t / DUR);
        var e = k * k * (3 - 2 * k);                 // soft start and end
        var s = from + (to - from) * e;
        grad.setAttribute('gradientTransform', 'translate(' + (ux * s).toFixed(1) + ' ' + (uy * s).toFixed(1) + ')');
        for (var i = 0; i < lines.length; i++) {     // follow the lines as they are now
          var src = lines[i].el, c = copies[i];
          var d = src.getAttribute('d');
          if (c.getAttribute('d') !== d) c.setAttribute('d', d);
          c.style.transformOrigin = src.style.transformOrigin;
          c.style.transform = src.style.transform;
        }
        if (k < 1) requestAnimationFrame(step);
        else { svg.removeChild(g); defs.removeChild(grad); }
      }
      requestAnimationFrame(step);
    }
    document.addEventListener('wapny:hero-enter', glint);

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
        The edge of the layer is real surf: 31 frames of an overhead shot
        of waves running up a sandy beach (assets/surf, see SOURCE.txt),
        turned to greyscale — dark water, white foam — with the sand cut
        away so the hero shows through. Only a thin strip (about 94px on a
        desktop) is shown: the ragged leading edge of the foam with dark
        water close behind it. The frame on show is picked from
        the scroll position alone (neighbouring frames are cross-faded),
        so scrolling down the foam washes up over the hero, scrolling up it
        runs back in reverse, and when the scroll stops the water stops.
        The strip shows, already in full, as soon as its top enters the
        viewport, before the layer's black does (both ways), and leaves the
        screen with the hero once the layer is in place. Reduced motion: no surf.
     ------------------------------------------------------------------ */
  function initLayers() {
    var page = document.querySelector('.page');
    var contact = document.getElementById('contact');
    if (!page || !contact) return;

    var canvas = contact.querySelector('.contact__shore');
    var ctx = canvas && canvas.getContext && canvas.getContext('2d');
    // 61 frames, 1/8 s apart, from the 1080p clip: a band of rows around the
    // foam's leading edge, which lies on row EDGE in every frame
    var N = 61, FW = 1440, FH = 240, EDGE = 90;
    var frames = [], ready = 0, requested = false;
    var W = 0, H = 0, dpr = 1, shown = false, last = '';
    // pieces laid across the width: source rows per strip height, piece width
    // and where each piece is cut from (frame px), and how many moments
    var SPAN = 220, PIECE = 840, CUT = [0, 600, 300, 495, 90], TILES = 3, GAP = 8;
    var buf = document.createElement('canvas'), bg = buf.getContext('2d');

    function smooth(a, b, t) {
      var x = clamp((t - a) / (b - a), 0, 1);
      return x * x * (3 - 2 * x);
    }

    function load() {
      if (requested || !ctx) return;
      requested = true;
      for (var i = 0; i < N; i++) {
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () { ready++; if (ready === N) { last = ''; onScroll(); } };
        img.src = 'assets/surf/f' + (i < 10 ? '0' : '') + i + '.webp';
        frames.push(img);
      }
    }

    function resize() {
      W = contact.clientWidth;
      H = Math.round(clamp(W * 0.065, 44, 100));    // a thin edge of water, px
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.top = -(H - 2) + 'px';           // overlaps the layer by 2px
      canvas.style.height = H + 'px';
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      buf.width = Math.ceil(PIECE * H / SPAN * dpr) + 2;
      buf.height = canvas.height;
      last = '';
    }

    function hide() {
      if (shown) { canvas.style.visibility = 'hidden'; shown = false; }
    }
    function show() {
      if (!shown) { canvas.style.visibility = 'visible'; shown = true; }
    }

    function draw(p, near) {
      if (ready < N || !near || p >= 1) { hide(); return; }
      // the water is there in full from the first pixel of the transition
      var run = smooth(0, 0.92, p);
      var key = W + ':' + run.toFixed(4);
      if (key === last) { show(); return; }
      last = key;

      // the frames are scaled down evenly (never squashed) to fit the thin
      // strip. Across the width, pieces of them are laid side by side, each
      // cut from a different part of the frame and a different moment of
      // the clip (nothing repeats), their foam edges lined up, the seams
      // blended.
      var s = H / SPAN, cw = PIECE, dw = cw * s, dh = FH * s;
      var ov = dw * 0.12, stepX = dw - ov;
      var n = Math.ceil((W + ov) / stepX) + 1;
      var edge = (0.5 - 0.16 * smooth(0.05, 0.95, p)) * H;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingQuality = bg.imageSmoothingQuality = 'high';
      var dy = edge - EDGE * s;
      for (var k = 0; k < n; k++) {
        var f = run * (N - 1 - GAP * (TILES - 1)) + GAP * (k % TILES);
        var i0 = Math.floor(f), i1 = Math.min(i0 + 1, N - 1);
        // only a short blend between neighbouring frames: no doubled foam
        var t = smooth(0.25, 0.75, f - i0);
        var sx = CUT[k % CUT.length];
        bg.setTransform(dpr, 0, 0, dpr, 0, 0);
        bg.globalCompositeOperation = 'source-over';
        bg.clearRect(0, 0, dw + 1, H);
        bg.globalCompositeOperation = 'lighter';  // exact cross-fade of the two frames
        bg.globalAlpha = 1 - t;
        bg.drawImage(frames[i0], sx, 0, cw, FH, 0, dy, dw, dh);
        if (t > 0.001) { bg.globalAlpha = t; bg.drawImage(frames[i1], sx, 0, cw, FH, 0, dy, dw, dh); }
        bg.globalAlpha = 1;
        bg.globalCompositeOperation = 'destination-out';
        if (k > 0) {                               // feather the seam with the piece before
          var fl = bg.createLinearGradient(0, 0, ov, 0);
          fl.addColorStop(0, 'rgba(0,0,0,1)'); fl.addColorStop(1, 'rgba(0,0,0,0)');
          bg.fillStyle = fl; bg.fillRect(0, 0, ov, H);
        }
        ctx.drawImage(buf, 0, 0, Math.ceil(dw * dpr), buf.height, -ov * 0.6 + k * stepX, 0, Math.ceil(dw * dpr) / dpr, H);
      }
      // the top rows of the frames (where foam reaching up the sand is cut
      // off) fade out; the foam along the edge itself stays solid
      var t0 = dy + 4 * s, t1 = dy + 30 * s;
      var top = ctx.createLinearGradient(0, t0, 0, t1);
      top.addColorStop(0, 'rgba(0,0,0,1)');
      top.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = top;
      if (t1 > 0) ctx.fillRect(0, 0, W, t1);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0b0b0b';                    // the last pixels: plain black
      ctx.fillRect(0, H - 3, W, 3);
      show();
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
        if (top < vh * 4) load();                  // fetch the frames well before the layer nears
        if (contact.clientWidth !== W) resize();
        // the strip sits just above the layer: it shows as soon as any of it
        // enters the viewport, before the layer's black does
        draw(p, top - H + 2 < vh);                 // straight from the scroll position
      } else hide();
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(measure); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { W = 0; onScroll(); });
    window.addEventListener('load', load);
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
