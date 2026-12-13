/*
  Screenshot helper for the RideX looks. Does nothing on a normal visit.
  Load it first, in <head>, without defer:  <script src="../shared/shot.js"></script>

  URL params (combine them):
    ?vh=900              fix the hero height: sets --hero-h on <html> (pages use height: var(--hero-h, 100svh))
    ?still               end state: every [data-reveal] gets .in, every animation jumps to its end
    ?t=600               freeze every animation at 600 ms (hero frames)
    ?reveal=%23course    bring #course to the top of the viewport (by shifting <body> up, not scrolling) and
                         give it and its [data-reveal] children .in; &t=400 freezes their animations at 400 ms;
                         &offset=80 leaves 80 px above it
    ?hover=.btn,.card    add .is-hover to those elements (pages style :hover and .is-hover the same)
    ?measure             write the page height to <html data-h="...">

  Pages must: drive motion with CSS animations or element.animate() (so document.getAnimations() sees it),
  skip their own IntersectionObserver when window.SHOT is set, and mark reveal blocks with data-reveal.
  When everything is in place this sets <html data-shot="ready">.
*/
(function () {
  var q = new URLSearchParams(location.search);
  var keys = ['vh', 'still', 't', 'reveal', 'hover', 'measure'];
  var on = keys.some(function (k) { return q.has(k); });
  window.SHOT = on ? q : null;
  if (!on) return;

  var root = document.documentElement;
  root.classList.add('shot');
  if (q.get('vh')) root.style.setProperty('--hero-h', parseInt(q.get('vh'), 10) + 'px');
  // Smooth scrolling would make scrollTo asynchronous.
  root.style.scrollBehavior = 'auto';

  // Wait n frames. Headless Chrome may not paint while it builds a DOM dump, so a timer backs up rAF.
  function frames(n) {
    return new Promise(function (res) {
      (function step(i) {
        if (i <= 0) return res();
        var done = false;
        function next() { if (done) return; done = true; step(i - 1); }
        requestAnimationFrame(next); setTimeout(next, 34);
      })(n);
    });
  }
  function loaded() {
    return new Promise(function (res) {
      if (document.readyState === 'complete') res(); else addEventListener('load', res, { once: true });
    });
  }
  function freeze(list, t) {
    list.forEach(function (a) { try { a.pause(); a.currentTime = t; } catch (e) {} });
  }
  function finishAll(list) {
    list.forEach(function (a) {
      try { a.finish(); } catch (e) {
        // Infinite loops cannot finish: hold them at a calm point.
        try { a.pause(); a.currentTime = 1200; } catch (e2) {}
      }
    });
  }
  function inside(el, a) {
    var tgt = a.effect && a.effect.target;
    return tgt && (el === tgt || el.contains(tgt));
  }

  Promise.all([loaded(), document.fonts ? document.fonts.ready : null]).then(function () {
    return frames(3);
  }).then(function () {
    var t = q.has('t') ? parseFloat(q.get('t')) : null;
    var revealSel = q.get('reveal');
    var target = revealSel ? document.querySelector(revealSel) : null;

    if (q.get('hover')) {
      q.get('hover').split(',').forEach(function (s) {
        document.querySelectorAll(s.trim()).forEach(function (el) { el.classList.add('is-hover'); });
      });
    }

    if (q.has('still')) {
      document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('in'); });
    }

    if (target) {
      // Hero and every other block: settled. Only the target is revealed fresh.
      document.querySelectorAll('[data-reveal]').forEach(function (el) {
        if (el !== target && !target.contains(el)) el.classList.add('in');
      });
      getComputedStyle(document.body).opacity;
      finishAll(document.getAnimations());
      // Headless Chrome screenshots come out blank after a scroll, so shift the page up instead of scrolling.
      var y = target.getBoundingClientRect().top + scrollY - (parseInt(q.get('offset') || '0', 10));
      scrollTo(0, 0);
      var body = document.body;
      if (getComputedStyle(body).position === 'static') body.style.position = 'relative';
      body.style.top = (-y) + 'px';
      var els = [target].concat([].slice.call(target.querySelectorAll('[data-reveal]')));
      els.forEach(function (el) { if (el.hasAttribute('data-reveal')) el.classList.add('in'); });
      getComputedStyle(target).opacity; // apply styles so the new animations exist
      return frames(2).then(function () {
        var mine = document.getAnimations().filter(function (a) { return inside(target, a); });
        if (t !== null) freeze(mine, t); else finishAll(mine);
        // Animations outside the target (scroll-linked, ambient) stay calm.
        finishAll(document.getAnimations().filter(function (a) { return !inside(target, a) && a.playState === 'running'; }));
      });
    }

    return frames(2).then(function () {
      if (t !== null) freeze(document.getAnimations(), t);
      else if (q.has('still') || q.has('hover')) finishAll(document.getAnimations());
    });
  }).then(function () {
    return frames(2);
  }).then(function () {
    if (q.has('measure')) root.setAttribute('data-h', String(Math.ceil(document.documentElement.scrollHeight)));
    root.setAttribute('data-shot', 'ready');
  });
})();
