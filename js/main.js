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
        ≈7 s: wave floods in → letters ride the swell → whirlpool → hero.
        Everything is driven from one clock, so a skip can happen at any time.
     ------------------------------------------------------------------ */
  function initIntro() {
    var intro = document.getElementById('intro');
    if (!intro || !root.classList.contains('intro-on')) return;

    var reduce = reducedMotion.matches;
    var TOTAL = 7000;                   // full timeline, ms
    var FADE = reduce ? 300 : 420;      // skip / calm fade-out (matches CSS)
    var SKIP_EVENTS = ['click', 'keydown', 'wheel', 'touchstart'];

    var flood = intro.querySelector('.intro__flood');
    var sea = intro.querySelector('.intro__sea');
    var waters = intro.querySelectorAll('.intro__water');
    var shine = intro.querySelector('.intro__shine');
    var crest = intro.querySelector('.intro__crest');
    var swirl = intro.querySelector('.intro__swirl');
    var eye = intro.querySelector('.intro__eye');
    var letters = Array.prototype.slice.call(intro.querySelectorAll('.intro__letter'));
    var glyphs = letters.map(function (l) { return l.querySelector('.intro__glyph'); });

    var finished = false, raf = 0, t0 = 0, timer = 0;
    var flooded = false, centers = null;

    try { sessionStorage.setItem('wapny:intro-seen', '1'); } catch (e) {}

    function cleanup() {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      root.classList.remove('intro-on', 'intro-leaving');
      intro.remove();
      SKIP_EVENTS.forEach(function (t) { window.removeEventListener(t, skip); });
      window.removeEventListener('resize', onResize);
    }
    // skip (or the calm version ending): a short fade straight to the hero
    function finish() {
      if (finished) return;
      finished = true;
      intro.classList.add('is-leaving');
      root.classList.add('intro-leaving');
      setTimeout(cleanup, FADE);
    }
    function skip() { finish(); }
    function onResize() { centers = null; }

    // Any interaction skips the intro — never hold the visitor.
    SKIP_EVENTS.forEach(function (t) { window.addEventListener(t, skip, { passive: true }); });
    window.addEventListener('resize', onResize);

    /* --- helpers --- */
    function lin(a, b, t) { return clamp((t - a) / (b - a), 0, 1); }
    function smooth(a, b, t) { var x = lin(a, b, t); return x * x * (3 - 2 * x); }
    function inOutCubic(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
    function f(n) { return n.toFixed(2); }

    /* --- static drawings --- */
    crest.innerHTML =
      '<defs><filter id="introCrestBlur" x="-5%" y="-60%" width="110%" height="220%">' +
      '<feGaussianBlur stdDeviation="7"/></filter></defs>' +
      '<path transform="translate(0 18)" fill="none" stroke="rgba(14,60,88,.18)" stroke-width="30" filter="url(#introCrestBlur)"/>' +
      '<path fill="none" stroke="rgba(255,255,255,.75)" stroke-width="18" filter="url(#introCrestBlur)"/>' +
      '<path fill="none" stroke="rgba(255,255,255,.95)" stroke-width="2.2" stroke-linecap="round"/>';
    var crestPaths = crest.querySelectorAll('path');

    // spiral currents: log spirals that look like they flow inwards as the svg turns clockwise
    (function drawSwirl() {
      var ARMS = 5, out = '';
      for (var k = 0; k < ARMS; k++) {
        var d = '';
        for (var th = 0; th <= Math.PI * 3.4; th += 0.12) {
          var r = 98 * Math.exp(-0.26 * th);
          var a = k * 2 * Math.PI / ARMS + th;
          d += (d ? 'L' : 'M') + f(r * Math.cos(a)) + ' ' + f(r * Math.sin(a));
        }
        out += '<path d="' + d + '" stroke-width="2.4" opacity=".22"/>' +
               '<path d="' + d + '" stroke-width=".7" opacity=".7"/>';
      }
      swirl.innerHTML = out;
    })();

    /* --- 1. the wave front: y of the water edge at x --- */
    function edgeY(x, t, W, H, p) {
      var u = x / W;
      var base = H * (1.25 - 1.55 * p);
      var tilt = (u - .35) * H * .38 * (1 - p);          // rolls in from the bottom-left
      var amp = H * .05 * (1 - .4 * p);
      return base + tilt + amp * Math.sin(u * 7.5 - t * .0042) +
             amp * .38 * Math.sin(u * 19 + t * .0063);
    }

    function measureCenters(W, H) {
      centers = letters.map(function (l) {
        var r = l.getBoundingClientRect();
        return { x: r.left + r.width / 2 - W / 2, y: r.top + r.height / 2 - H / 2 };
      });
    }

    // the swell travels along the diagonal: W, A go down · P stays · N, Y rise
    var SLOPE = [1, .55, 0, -.55, -1];

    function frame(now) {
      if (!t0) t0 = now;
      var t = now - t0;
      var W = window.innerWidth, H = window.innerHeight;

      /* 1. flood (0–1.5 s) */
      if (!flooded) {
        var p = smooth(0, 1500, t);
        if (p >= 1) {
          flooded = true;
          flood.style.clipPath = 'none';
          crest.style.display = 'none';
        } else {
          var poly = [], line = '', N = 40;
          for (var i = 0; i <= N; i++) {
            var x = W * i / N, y = edgeY(x, t, W, H, p);
            poly.push(f(x) + 'px ' + f(y) + 'px');
            line += (i ? 'L' : 'M') + f(x) + ' ' + f(y);
          }
          poly.push(W + 'px ' + (H + 60) + 'px', '0px ' + (H + 60) + 'px');
          flood.style.clipPath = 'polygon(' + poly.join(',') + ')';
          crest.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
          for (var c = 0; c < crestPaths.length; c++) crestPaths[c].setAttribute('d', line);
          crest.style.opacity = f(smooth(0, 250, t) * (1 - smooth(1150, 1500, t)));
        }
      }

      /* 2. swell (≈1.3–5.8 s) */
      var env = smooth(1300, 2700, t) * (1 - smooth(5000, 5800, t));
      var g = .5 - .5 * Math.cos(2 * Math.PI * (t - 1300) / 2000);   // two passing swells
      var tilt = env * (.25 + .75 * g);
      var phi = (t - 1300) * 2 * Math.PI / 1250;

      /* 3. whirlpool (5–6.5 s) and dissolve (to 7 s) */
      var e = lin(5000, 6500, t), es = inOutCubic(e);
      var m = smooth(5350, 6950, t);

      // water: carried up by the wave, rocks with the swell, then turns
      var lift = H * .14 * (1 - smooth(0, 1500, t));
      var rockX = W * .006 * env * Math.cos(phi * .5);
      var rockY = H * .012 * env * Math.sin(phi * .5);
      var seaScale = 1 - .3 * es;
      sea.style.transform = 'translate3d(' + f(rockX) + 'px,' + f(lift + rockY) + 'px,0)' +
        ' rotate(' + f(200 * Math.pow(e, 1.7)) + 'deg) scale(' + f(seaScale) + ')';
      var q = t / TOTAL;
      waters[1].style.transform = 'scale(' + f(1 + .04 * q) + ') translate3d(' + f(-1.2 * q) + '%,' + f(.7 * q) + '%,0)';
      waters[0].style.transform = 'scale(1.18) rotate(180deg) translate3d(' + f(-2 * q) + '%,' + f(-1.1 * q) + '%,0)';

      // while the water turns, its texture fades out towards a circle so its
      // (viewport-sized) edges never show
      var halfDiag = Math.hypot(W, H) / 2;
      if (e > 0) {
        var k = smooth(0, .3, e);
        var rIn = halfDiag * 1.05 * (1 - k) + Math.min(W, H) * .42 * k;
        var rOut = rIn + Math.min(W, H) * .1 * k + 1;
        var wm = 'radial-gradient(circle at 50% 50%, #000 ' + f(rIn) + 'px, rgba(0,0,0,0) ' + f(rOut) + 'px)';
        for (var w = 0; w < waters.length; w++) {
          waters[w].style.webkitMaskImage = wm;
          waters[w].style.maskImage = wm;
        }
      }

      // light band sweeping with each swell
      var sp = 0, so = 0;
      if (t > 1400 && t < 3100) { sp = lin(1400, 3100, t); so = Math.sin(Math.PI * sp); }
      else if (t > 3300 && t < 5100) { sp = lin(3300, 5100, t); so = Math.sin(Math.PI * sp); }
      shine.style.opacity = f(so);
      shine.style.transform = 'translate3d(' + f(-55 + 110 * sp) + '%,0,0)';

      // spiral currents and the light eye
      swirl.style.opacity = f(.6 * smooth(5000, 5700, t) * (1 - smooth(6200, 6900, t)));
      swirl.style.transform = 'rotate(' + f(430 * Math.pow(e, 1.3)) + 'deg) scale(' + f(1.15 - .65 * es) + ')';
      eye.style.opacity = f(.9 * smooth(5200, 6000, t) * (1 - smooth(6500, 7000, t)));
      eye.style.transform = 'scale(' + f(1.25 - .85 * es) + ')';

      // letters: the swell, then the spiral pull towards the centre
      if (e > 0 && !centers) measureCenters(W, H);
      for (var j = 0; j < glyphs.length; j++) {
        var ph = phi - j * .9;
        var wy = .32 * SLOPE[j] * tilt + .1 * env * Math.sin(ph);   // em
        var wx = .07 * env * Math.cos(ph);                          // em
        var wr = -7 * tilt + 4 * env * Math.cos(ph);                // deg
        var tf = '';
        if (e > 0) {
          var cxy = centers[j];
          var r0 = Math.hypot(cxy.x, cxy.y), a0 = Math.atan2(cxy.y, cxy.x);
          var spin = Math.pow(e, 1.4) * Math.PI * (1.1 + .9 * (1 - Math.min(r0 / halfDiag, 1)));
          var r = r0 * Math.pow(1 - es, 1.1);
          var tx = r * Math.cos(a0 + spin) - cxy.x, ty = r * Math.sin(a0 + spin) - cxy.y;
          tf = 'translate3d(' + f(tx) + 'px,' + f(ty) + 'px,0) rotate(' + f(spin * 40) + 'deg) ';
          glyphs[j].style.opacity = f(1 - smooth(.5, .92, e));
          glyphs[j].style.filter = e > .3 ? 'blur(' + f(5 * smooth(.3, 1, e)) + 'px)' : '';
        }
        glyphs[j].style.transform = tf + 'translate(' + wx.toFixed(4) + 'em,' + wy.toFixed(4) + 'em) rotate(' +
          f(wr) + 'deg) scale(' + f(1 - .75 * es) + ')';
      }

      // the whirlpool dissolves from the edges inwards, uncovering the hero
      if (m > 0) {
        var inner = halfDiag * 1.02 * Math.pow(1 - m, 1.6);
        var outer = halfDiag * 1.3 * Math.pow(1 - m, .9);
        var mask = 'radial-gradient(circle at 50% 50%, #000 ' + f(inner) + 'px, rgba(0,0,0,0) ' + f(outer + .5) + 'px)';
        intro.style.webkitMaskImage = mask;
        intro.style.maskImage = mask;
        intro.style.background = 'transparent';
        intro.style.opacity = f(1 - smooth(6500, 7000, t));
      }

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
