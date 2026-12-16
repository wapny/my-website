/* WAPNY — home page interactions. No dependencies. */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

  /* ------------------------------------------------------------------
     1. Intro — plays once per browser session (see inline script in <head>)
        ≈5 s: calm water, a field of repeated "wapny" surfaces on it,
        a smooth swell travels through the field, then it all dissolves
        into the hero. One clock drives everything, so a skip can happen
        at any time.
     ------------------------------------------------------------------ */
  function initIntro() {
    var intro = document.getElementById('intro');
    if (!intro || !root.classList.contains('intro-on')) return;

    var reduce = reducedMotion.matches;
    var TOTAL = 5000;                   // full timeline, ms
    var FADE = reduce ? 300 : 420;      // skip / calm fade-out (matches CSS)
    var SKIP_EVENTS = ['click', 'keydown', 'wheel', 'touchstart'];

    var water = intro.querySelector('.intro__water');
    var base = intro.querySelector('.intro__layer--base');
    var glint = intro.querySelector('.intro__layer--glint');
    var soft = intro.querySelector('.intro__layer--soft');
    var light = intro.querySelector('.intro__light');
    var canvas = document.getElementById('introField');
    var ctx = canvas && canvas.getContext && canvas.getContext('2d');

    var finished = false, raf = 0, t0 = 0, timer = 0;

    try { sessionStorage.setItem('wapny:intro-seen', '1'); } catch (e) {}

    function cleanup() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      root.classList.remove('intro-on', 'intro-leaving');
      intro.remove();
      SKIP_EVENTS.forEach(function (t) { window.removeEventListener(t, skip); });
      window.removeEventListener('resize', onResize);
    }
    // skip (or the end of the calm version): a short fade straight to the hero
    function finish() {
      if (finished) return;
      finished = true;
      intro.classList.add('is-leaving');
      root.classList.add('intro-leaving');
      setTimeout(cleanup, FADE);
    }
    function skip() { finish(); }

    // Any interaction skips the intro — never hold the visitor.
    SKIP_EVENTS.forEach(function (t) { window.addEventListener(t, skip, { passive: true }); });

    function smooth(a, b, t) {
      var x = clamp((t - a) / (b - a), 0, 1);
      return x * x * (3 - 2 * x);
    }
    function n(v) { return v.toFixed(3); }
    var TAU = Math.PI * 2;

    /* --- the field of words ------------------------------------------ */
    var WORD = 'wapny';
    var FONT = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    var ANGLE = 28 * Math.PI / 180;     // the swell runs from top-left to bottom-right
    var CA = Math.cos(ANGLE), SA = Math.sin(ANGLE);
    // ink of the intro, a little lighter towards the crest of the swell
    var PALETTE = [];
    for (var p = 0; p <= 8; p++) {
      var k = p / 8;
      PALETTE.push('rgb(' + Math.round(14 + 34 * k) + ',' + Math.round(36 + 66 * k) + ',' + Math.round(51 + 82 * k) + ')');
    }

    var W = 0, H = 0, D = 1, dpr = 1, fs = 14, words = [], dirty = true;
    function onResize() { dirty = true; }
    window.addEventListener('resize', onResize);

    // a tidy brick grid of words, with a fixed per-word depth for volume
    function layout() {
      dirty = false;
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      fs = clamp(W / 100, 11, 17);
      D = W * CA + H * SA;
      var cellW = fs * (.6 * WORD.length + 1.7);   // monospace: ≈ .6em per glyph
      var rowH = fs * 2.05;
      var cols = Math.ceil(W / cellW) + 3, rows = Math.ceil(H / rowH) + 3;
      words = [];
      for (var r = -1; r < rows - 1; r++) {
        for (var c = -1; c < cols - 1; c++) {
          var x = (c + .5 + (r & 1) * .5) * cellW;
          var y = (r + .5) * rowH;
          var h = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
          var depth = h - Math.floor(h);              // 0…1, stable per word
          words.push({
            x: x, y: y, u: (x * CA + y * SA) / D,
            depth: depth,
            bold: depth > .82
          });
        }
      }
    }

    // height of the swell at a point (−1…1) and its slope along the swell
    var wave = { h: 0, slope: 0 };
    function swellAt(u, v, t) {
      // a travelling packet that crosses the field once (0.7–4.1 s) …
      var c = -.3 + 1.6 * smooth(700, 4100, t);
      var g = (u - c) / .34;
      var P = Math.exp(-g * g);
      var ph = TAU * (u / .26) - t * .0042;
      // … over a gentle, slower undulation that keeps the field alive
      var ph2 = TAU * (u / .55 + v * .35) - t * .0021;
      wave.h = P * Math.sin(ph) + .28 * Math.sin(ph2);
      wave.slope = P * Math.cos(ph) * 1.2 + .14 * Math.cos(ph2);
      return wave;
    }

    function drawField(t, still) {
      if (dirty) layout();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var A = fs * 1.35;                // displacement of the swell, px
      for (var pass = 0; pass < 2; pass++) {
        ctx.font = (pass ? 500 : 400) + ' ' + fs.toFixed(2) + 'px ' + FONT;
        for (var i = 0; i < words.length; i++) {
          var w = words[i];
          if (w.bold !== !!pass) continue;
          var alpha = .3 + .42 * w.depth, x = w.x, y = w.y, rot = 0, sc = 1, h = 0;
          if (!still) {
            // surfaces along the direction of the swell, leaves the same way
            var on = smooth(250 + 900 * w.u, 850 + 900 * w.u, t);
            var off = 1 - smooth(3500 + 650 * w.u, 4200 + 650 * w.u, t);
            alpha *= on * off;
            if (alpha < .01) continue;
            var s = swellAt(w.u, w.y / H, t);
            h = s.h;
            // orbital motion: up and forward on the crest, rows bend with it
            x += A * .45 * CA * h;
            y += -A * h + A * .3 * SA * s.slope;
            rot = clamp(-.11 * s.slope, -.16, .16);
            sc = 1 + .1 * h;
            alpha *= .78 + .3 * h;
          }
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.fillStyle = PALETTE[Math.round(clamp((h + 1) * 4, 0, 8))];
          var co = Math.cos(rot) * sc * dpr, si = Math.sin(rot) * sc * dpr;
          ctx.setTransform(co, si, -si, co, x * dpr, y * dpr);
          ctx.fillText(WORD, 0, 0);
        }
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      if (!t0) t0 = now;
      var t = now - t0;

      // the swell at the centre of the screen, to lift the water with it
      var mid = swellAt(.5, .5, t).h * smooth(500, 1500, t);

      /* water (unchanged look): fades in, drifts and shimmers */
      water.style.opacity = n(smooth(0, 1000, t));
      water.style.transform = 'translate3d(0,' + n(-.5 * mid) + '%,0) scale(' + n(1.04 - .04 * smooth(0, 1600, t)) + ')';

      var s = t / 1000;
      base.style.transform = 'translate3d(' +
        n(-1.6 * Math.sin(s * TAU / 14)) + '%,' + n(1.1 * Math.sin(s * TAU / 11 + 1)) + '%,0) scale(1.02)';
      glint.style.transform = 'scaleX(-1) translate3d(' +
        n(2.4 * Math.sin(s * TAU / 9 + 2)) + '%,' + n(-1.6 * Math.sin(s * TAU / 12)) + '%,0) scale(1.12)';
      glint.style.opacity = n(.28 + .1 * Math.sin(s * TAU / 4.6));
      soft.style.transform = 'rotate(180deg) translate3d(' +
        n(1.8 * Math.sin(s * TAU / 16 + 3)) + '%,' + n(1.4 * Math.sin(s * TAU / 13 + 2)) + '%,0) scale(1.35)';
      light.style.transform = 'translate3d(' +
        n(-14 * Math.cos(s * TAU / 12)) + 'vw,' + n(-8 * Math.sin(s * TAU / 10) + 3 * mid) + 'vh,0)';
      light.style.opacity = n(.45 + .25 * Math.sin(s * TAU / 5.5 + 1));

      /* the word field */
      if (ctx) drawField(t, false);

      // the whole intro dissolves into the hero underneath
      intro.style.opacity = n(1 - smooth(4000, 5000, t));

      if (t >= TOTAL) { finished = true; cleanup(); return; }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      intro.classList.add('is-playing');
      if (reduce) {
        // calm version: a still frame of the water and the word field, then a short fade
        intro.classList.add('is-calm');
        if (ctx) drawField(0, true);
        timer = setTimeout(finish, 700);
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    // Wait briefly for the monospace font so the words don't swap mid-animation.
    if (document.fonts && document.fonts.load) {
      var started = false;
      var go = function () { if (!started) { started = true; start(); } };
      Promise.all([
        document.fonts.load('400 16px "IBM Plex Mono"', WORD),
        document.fonts.load('500 16px "IBM Plex Mono"', WORD)
      ]).then(go, go);
      setTimeout(go, 450);
    } else {
      start();
    }
  }

  /* ------------------------------------------------------------------
     2a. Portrait — the head gently follows the cursor
     ------------------------------------------------------------------ */
  function initHead() {
    var head = document.getElementById('portraitHead');
    if (!head) return;

    var MAX_X = 4.5, MAX_Y = 2.5, MAX_R = 3.2; // design px / degrees
    var cur = { x: 0, y: 0, r: 0 };
    var tgt = { x: 0, y: 0, r: 0 };
    var raf = 0;
    var active = false;

    function apply() {
      head.style.setProperty('--hx', cur.x.toFixed(3));
      head.style.setProperty('--hy', cur.y.toFixed(3));
      head.style.setProperty('--hr', cur.r.toFixed(3));
    }

    function tick() {
      var k = 0.075;
      cur.x += (tgt.x - cur.x) * k;
      cur.y += (tgt.y - cur.y) * k;
      cur.r += (tgt.r - cur.r) * k;
      apply();
      if (Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) + Math.abs(tgt.r - cur.r) > 0.002) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }

    function onMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var card = head.getBoundingClientRect();
      // head centre ≈ centre of the face mask (183+68, 134+78 in a 463×666 card)
      var cx = card.left + card.width * (251 / 463);
      var cy = card.top + card.height * (212 / 666);
      // normalise against the viewport; ease towards the edges
      var nx = clamp((e.clientX - cx) / (window.innerWidth * 0.55), -1, 1);
      var ny = clamp((e.clientY - cy) / (window.innerHeight * 0.6), -1, 1);
      nx = Math.sin(nx * Math.PI / 2);
      ny = Math.sin(ny * Math.PI / 2);
      tgt.x = nx * MAX_X;
      tgt.y = ny * MAX_Y;
      tgt.r = nx * MAX_R;
      kick();
    }
    function neutral() { tgt.x = tgt.y = tgt.r = 0; kick(); }

    function update() {
      var want = finePointer.matches && !reducedMotion.matches;
      if (want === active) return;
      active = want;
      if (want) {
        window.addEventListener('pointermove', onMove, { passive: true });
        document.addEventListener('pointerleave', neutral);
        window.addEventListener('blur', neutral);
      } else {
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerleave', neutral);
        window.removeEventListener('blur', neutral);
        neutral();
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
  }

  /* ------------------------------------------------------------------
     3. Layered transition — Contact rises over the sticky hero
     ------------------------------------------------------------------ */
  function initLayers() {
    var page = document.querySelector('.page');
    var contact = document.getElementById('contact');
    if (!page || !contact) return;

    var ticking = false;
    function measure() {
      ticking = false;
      var top = contact.getBoundingClientRect().top;
      var vh = window.innerHeight;
      var p = clamp(1 - top / vh, 0, 1);
      page.style.setProperty('--cover', p.toFixed(4));
      if (p > 0.12) contact.classList.add('is-in');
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
  initHead();
  initRipples();
  initLayers();
  initForm();
})();
