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
     2a. Portrait — a window with a little depth and a soft light on it
        Over the photo (desktop pointers only, after the hero entrance):
        - the framed photo tilts a little towards the cursor (≤1.5°
          around the vertical axis, ≤1.1° around the horizontal one);
        - inside the frame the picture shifts a few px the other way, so
          the window seems to have depth (the whole picture together: the
          face layer moves with it, nothing is animated on its own);
        - a faint, wide reflection — like light on water — follows the
          cursor inside the frame, and fades out near the face.
        The architectural piece laid over the photo's left edge (Venice
        extension) moves exactly like the photo, so their seam stays whole.
        The cursor is smoothed; when it leaves, everything settles back to
        rest in ≈0.9 s. At rest nothing moves. Touch devices and reduced
        motion: none.
     ------------------------------------------------------------------ */
  function initPortrait() {
    var portrait = document.querySelector('.portrait');
    var card = portrait && portrait.querySelector('.portrait__card');
    var base = card && card.querySelector(':scope > .portrait__img');
    var head = card && card.querySelector('.portrait__head');
    var raccord = document.querySelector('.venice-ext__raccord');
    var stones = raccord && raccord.querySelector('img');
    if (!card || !base || !head) return;

    var TILT_Y = 1.5, TILT_X = 1.1;     // degrees
    var SHIFT = 4;                       // px, the picture inside the frame
    var PERSP = 1100;                    // px
    var FOLLOW = 0.11, SETTLE = 0.2;     // s: smoothing while over / settling back
    // the face (card px at 1440 wide, Figma): the light keeps off it
    var FACE_X = 251, FACE_Y = 212, FACE_R = 150;

    var glint = document.createElement('div');
    glint.className = 'portrait__glint';
    glint.setAttribute('aria-hidden', 'true');
    card.appendChild(glint);

    var enabled = false, over = false, raf = 0, lastT = 0;
    var tx = 0, ty = 0, tl = 0;          // targets: cursor −1…1, light 0…1
    var x = 0, y = 0, l = 0;             // smoothed
    var gx = 0.5, gy = 0.5, rect = null;

    function canRun() { return finePointer.matches && !reducedMotion.matches; }

    function onMove(e) {
      if (!enabled || !canRun()) return;
      rect = card.getBoundingClientRect();
      var u = (e.clientX - rect.left) / rect.width, v = (e.clientY - rect.top) / rect.height;
      if (u < 0 || u > 1 || v < 0 || v > 1) { leave(); return; }
      over = true;
      tx = u * 2 - 1; ty = v * 2 - 1;
      // the light is a little fainter near the face, gone right over it
      var dx = u * 463 - FACE_X, dy = v * 666 - FACE_Y;
      var d = Math.sqrt(dx * dx + dy * dy) / FACE_R;
      tl = clamp((d - 0.55) / 0.6, 0, 1);
      start();
    }
    function leave() {
      if (!over) return;
      over = false; tx = 0; ty = 0; tl = 0;
      start();
    }

    function start() {
      if (!raf) { lastT = 0; raf = requestAnimationFrame(tick); }
    }
    function tick(now) {
      raf = 0;
      var dt = lastT ? Math.min((now - lastT) / 1000, 0.05) : 0.016;
      lastT = now;
      var k = 1 - Math.exp(-dt / (over ? FOLLOW : SETTLE));
      x += (tx - x) * k; y += (ty - y) * k; l += (tl - l) * k;
      if (over) { gx += ((tx + 1) / 2 - gx) * k; gy += ((ty + 1) / 2 - gy) * k; }
      apply();
      var still = Math.abs(tx - x) < 0.001 && Math.abs(ty - y) < 0.001 && Math.abs(tl - l) < 0.002;
      if (still && !over) { x = y = l = 0; apply(); return; }
      raf = requestAnimationFrame(tick);
    }

    function apply() {
      var rot = 'perspective(' + PERSP + 'px) rotateX(' + (-y * TILT_X).toFixed(3) + 'deg) rotateY(' + (x * TILT_Y).toFixed(3) + 'deg)';
      var sx = (-x * SHIFT).toFixed(2), sy = (-y * SHIFT).toFixed(2);
      var shift = 'translate(' + sx + 'px, ' + sy + 'px)';
      var rest = !x && !y;
      card.style.transform = rest ? '' : rot;
      base.style.transform = head.style.transform = rest ? '' : shift;
      if (raccord) {
        // the same movement, about the same point (the centre of the photo)
        raccord.style.transformOrigin = originX.toFixed(1) + 'px ' + originY.toFixed(1) + 'px';
        raccord.style.transform = rest ? '' : rot;
        if (stones) stones.style.transform = rest ? '' : shift;
      }
      glint.style.opacity = (l * 0.9).toFixed(3);
      glint.style.setProperty('--gx', (gx * 100).toFixed(2) + '%');
      glint.style.setProperty('--gy', (gy * 100).toFixed(2) + '%');
    }

    // where the photo's centre lies in the raccord's own box, measured at rest
    var originX = 0, originY = 0;
    function measure() {
      if (!raccord || x || y) return;
      var c = card.getBoundingClientRect(), r = raccord.getBoundingClientRect();
      var k = raccord.offsetWidth ? r.width / raccord.offsetWidth : 1;   // the hero may be scaled
      originX = (c.left + c.width / 2 - r.left) / k;
      originY = (c.top + c.height / 2 - r.top) / k;
    }

    function enable() {
      if (enabled) return;
      enabled = true;
      measure();
      card.addEventListener('mouseenter', measure);
      card.addEventListener('mousemove', onMove);
      card.addEventListener('mouseleave', leave);
      window.addEventListener('resize', function () { if (!x && !y) measure(); });
    }

    // only once the hero entrance is over (the portrait arrives ≈3.8 s in)
    if (root.classList.contains('intro-on')) {
      document.addEventListener('wapny:hero-enter', function () { setTimeout(enable, 4200); });
    } else {
      enable();
    }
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
  initPortrait();
  initRipples();
  initLayers();
  initForm();
})();
