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
        ≈7 s: calm water fades in → a swell travels through the word twice
        → water and letters dissolve into the hero.
        One clock drives everything, so a skip can happen at any time.
     ------------------------------------------------------------------ */
  function initIntro() {
    var intro = document.getElementById('intro');
    if (!intro || !root.classList.contains('intro-on')) return;

    var reduce = reducedMotion.matches;
    var TOTAL = 7000;                   // full timeline, ms
    var FADE = reduce ? 300 : 420;      // skip / calm fade-out (matches CSS)
    var SKIP_EVENTS = ['click', 'keydown', 'wheel', 'touchstart'];

    var water = intro.querySelector('.intro__water');
    var base = intro.querySelector('.intro__layer--base');
    var glint = intro.querySelector('.intro__layer--glint');
    var soft = intro.querySelector('.intro__layer--soft');
    var light = intro.querySelector('.intro__light');
    var glyphs = Array.prototype.map.call(intro.querySelectorAll('.intro__letter'), function (l) {
      return l.querySelector('.intro__glyph');
    });

    var finished = false, raf = 0, t0 = 0, timer = 0;

    try { sessionStorage.setItem('wapny:intro-seen', '1'); } catch (e) {}

    function cleanup() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      root.classList.remove('intro-on', 'intro-leaving');
      intro.remove();
      SKIP_EVENTS.forEach(function (t) { window.removeEventListener(t, skip); });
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

    // The word rides one travelling swell: at its crest W, A are low,
    // P is at the centre and N, Y are high. The swell passes twice.
    var SWELL = 2700;                   // ms per pass
    var LAG = Math.PI / 4;              // phase step from one letter to the next
    var AMP = .26;                      // em

    function frame(now) {
      if (!t0) t0 = now;
      var t = now - t0;

      // phase: the first crest (pose above) at 2.3 s, the second at 5 s
      var theta = Math.PI / 2 + TAU * (t - 2300) / SWELL;
      var env = smooth(1200, 2300, t) * (1 - smooth(5200, 6400, t));
      var swell = env * Math.sin(theta - 2 * LAG);   // the swell under P, for the water
      var out = smooth(5600, 7000, t);               // final dissolve

      /* water: fades in, drifts and shimmers; lifts gently with the swell */
      water.style.opacity = n(smooth(0, 1200, t) * (1 - out));
      water.style.transform = 'translate3d(0,' + n(-.5 * swell) + '%,0) scale(' + n(1.04 - .04 * smooth(0, 1600, t) + .03 * out) + ')';

      var s = t / 1000;
      base.style.transform = 'translate3d(' +
        n(-1.6 * Math.sin(s * TAU / 14)) + '%,' + n(1.1 * Math.sin(s * TAU / 11 + 1)) + '%,0) scale(1.02)';
      glint.style.transform = 'scaleX(-1) translate3d(' +
        n(2.4 * Math.sin(s * TAU / 9 + 2)) + '%,' + n(-1.6 * Math.sin(s * TAU / 12)) + '%,0) scale(1.12)';
      glint.style.opacity = n(.28 + .1 * Math.sin(s * TAU / 4.6));
      soft.style.transform = 'rotate(180deg) translate3d(' +
        n(1.8 * Math.sin(s * TAU / 16 + 3)) + '%,' + n(1.4 * Math.sin(s * TAU / 13 + 2)) + '%,0) scale(1.35)';
      light.style.transform = 'translate3d(' +
        n(-14 * Math.cos(s * TAU / 12)) + 'vw,' + n(-8 * Math.sin(s * TAU / 10) + 3 * swell) + 'vh,0)';
      light.style.opacity = n(.45 + .25 * Math.sin(s * TAU / 5.5 + 1));

      /* letters: one continuous travelling wave through the word */
      var fadeL = smooth(5600, 6700, t);
      for (var i = 0; i < glyphs.length; i++) {
        var ph = theta - i * LAG;
        var y = AMP * env * Math.sin(ph) - .12 * fadeL;     // em, + is down
        var r = -2.2 * env * Math.cos(ph);                  // follows the slope of the swell
        glyphs[i].style.transform = 'translate3d(0,' + y.toFixed(4) + 'em,0) rotate(' + n(r) + 'deg)';
        if (fadeL > 0) {
          glyphs[i].style.opacity = n(1 - fadeL);
          glyphs[i].style.filter = 'blur(' + n(4 * fadeL) + 'px)';
        }
      }

      // the whole intro dissolves into the hero underneath
      if (out > 0) intro.style.opacity = n(1 - smooth(6000, 7000, t));

      if (t >= TOTAL) { finished = true; cleanup(); return; }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      intro.classList.add('is-playing');
      if (reduce) {
        // calm version: a still frame of the water and letters, then a short fade
        intro.classList.add('is-calm');
        timer = setTimeout(finish, 700);
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    // Wait briefly for the display font so letters don't swap mid-animation.
    if (document.fonts && document.fonts.load) {
      var started = false;
      var go = function () { if (!started) { started = true; start(); } };
      document.fonts.load('500 100px "Cormorant Garamond"', 'WAPNY').then(go, go);
      setTimeout(go, 350);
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
