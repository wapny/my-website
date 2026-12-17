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
     2a. Portrait — breaks into small squares under the cursor
        The portrait never moves. Over it, a ≈172 px circle around the
        cursor falls apart into small square fragments with thin gaps
        (more in the middle, closing up towards the rim), through which
        the hero background shows. It is a mask (see .is-shatter): the
        circle follows the cursor directly, and wherever it has left the
        photo is whole again at once — no trail. Touch devices: none.
     ------------------------------------------------------------------ */
  function initShatter() {
    var card = document.querySelector('.portrait__card');
    var ext = document.querySelector('.venice-ext__raccord');
    var hero = card && card.closest('.hero');
    if (!card || !hero) return;
    var parts = ext ? [card, ext] : [card];

    var D = 172;                         // circle diameter, px
    var CELL = 8;                        // one fragment + its gap, px
    var GAP = 2.2;                       // widest gap, in the middle, px
    var tiles = '';
    var x = 0, y = 0, raf = 0, on = false, active = false;

    // The tile pattern, drawn once: opaque outside the circle; inside it,
    // a grid of squares that shrink (and now and then drop out) towards
    // the centre, each nudged a little — a picture coming apart.
    function makeTiles() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var c = document.createElement('canvas');
      c.width = c.height = Math.round(D * dpr);
      var g = c.getContext('2d');
      if (!g) return '';
      g.scale(dpr, dpr);
      g.fillStyle = '#000';
      g.fillRect(0, 0, D, D);
      var R = D / 2, n = Math.ceil(D / CELL), off = (D - n * CELL) / 2;
      var seed = 20261217;
      function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      for (var j = 0; j < n; j++) {
        for (var i = 0; i < n; i++) {
          var x0 = off + i * CELL, y0 = off + j * CELL;
          var dx = x0 + CELL / 2 - R, dy = y0 + CELL / 2 - R;
          var r = Math.sqrt(dx * dx + dy * dy);
          var r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd();
          if (r >= R) continue;
          // 0 at the rim → 1 from 65 % of the radius inwards
          var t = clamp((1 - r / R) / 0.35, 0, 1);
          var f = t * t * (3 - 2 * t);
          g.clearRect(x0, y0, CELL, CELL);
          if (r1 < 0.06 * f * f) continue;   // now and then a missing fragment
          var s = CELL - GAP * f * (0.7 + 0.6 * r2);
          var jx = (r3 - 0.5) * GAP * f * 0.7;
          var jy = (r4 - 0.5) * GAP * f * 0.7;
          g.fillRect(x0 + (CELL - s) / 2 + jx, y0 + (CELL - s) / 2 + jy, s, s);
        }
      }
      try { return 'url("' + c.toDataURL('image/png') + '")'; } catch (e) { return ''; }
    }

    // Is the cursor over the photo: the card, or the visible (right) part
    // of the attached Venice piece?
    function over(cx, cy) {
      var r = card.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return true;
      if (!ext) return false;
      var e = ext.getBoundingClientRect();
      return e.width > 0 && cx >= e.left + e.width * 0.45 && cx <= e.right && cy >= e.top && cy <= e.bottom;
    }

    function place() {
      raf = 0;
      if (!on) return;
      for (var i = 0; i < parts.length; i++) {
        var el = parts[i];
        var r = el.getBoundingClientRect();
        var w = el.offsetWidth;
        if (!w) continue;
        var k = r.width / w;             // the hero shrinks a little while covered
        var lx = (x - r.left) / k, ly = (y - r.top) / k;
        var s = el.style;
        s.setProperty('--sx', lx.toFixed(1) + 'px');
        s.setProperty('--sy', ly.toFixed(1) + 'px');
        s.setProperty('--stx', (lx - D / 2).toFixed(1) + 'px');
        s.setProperty('--sty', (ly - D / 2).toFixed(1) + 'px');
      }
    }
    function show() {
      if (on) return;
      on = true;
      parts.forEach(function (el) {
        el.style.setProperty('--sh-tiles', tiles);
        el.style.setProperty('--sd', D + 'px');
        el.style.setProperty('--sr', (D / 2 - 1) + 'px');
      });
      place();
      parts.forEach(function (el) { el.classList.add('is-shatter'); });
    }
    function hide() {
      if (!on) return;
      on = false;
      parts.forEach(function (el) { el.classList.remove('is-shatter'); });
    }

    function onMove(e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      if (!over(x, y)) { hide(); return; }
      if (!on) { show(); return; }
      if (!raf) raf = requestAnimationFrame(place);
    }

    // the page scrolls under a still cursor: keep the circle under it
    function onScroll() {
      if (!on) return;
      if (!over(x, y)) { hide(); return; }
      if (!raf) raf = requestAnimationFrame(place);
    }

    function update() {
      var want = finePointer.matches && !reducedMotion.matches;
      if (want === active) return;
      active = want;
      if (want) {
        if (!tiles) tiles = makeTiles();
        if (!tiles) { active = false; return; }
        hero.addEventListener('pointermove', onMove, { passive: true });
        hero.addEventListener('pointerleave', hide);
        window.addEventListener('blur', hide);
        window.addEventListener('scroll', onScroll, { passive: true });
      } else {
        hero.removeEventListener('pointermove', onMove);
        hero.removeEventListener('pointerleave', hide);
        window.removeEventListener('blur', hide);
        window.removeEventListener('scroll', onScroll);
        hide();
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
  initShatter();
  initRipples();
  initLayers();
  initForm();
})();
