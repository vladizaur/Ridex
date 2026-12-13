(function () {
  var root = document.documentElement;
  root.classList.add('js');

  /* Route geometry: the red line is measured from the real layout, so it always
     starts under the headline and ends exactly on the pin. */
  var hero = document.getElementById('hero');
  var svg = hero.querySelector('.route');
  var line = svg.querySelector('.route-line');
  var origin = svg.querySelector('.route-origin');
  var casing = line.cloneNode(true);
  casing.setAttribute('class', 'route-case');
  svg.insertBefore(casing, line);
  var fig = hero.querySelector('.hero-photo');
  var pin = hero.querySelector('.pin');
  var h1 = hero.querySelector('h1');
  var mq = window.matchMedia('(max-width: 900px)');

  function layout() {
    var hr = hero.getBoundingClientRect();
    var fr = fig.getBoundingClientRect();
    var tr = h1.getBoundingClientRect();
    var W = hr.width, H = hr.height;
    var px = fr.left - hr.left + pin.offsetLeft;
    var py = fr.top - hr.top + pin.offsetTop;
    var mobile = mq.matches;
    var gx = mobile ? 14 : Math.max(16, tr.left - hr.left - 36);
    var sy = tr.top - hr.top + (mobile ? 16 : 20);
    var r = 40;
    var runY = mobile ? Math.min(py + 56, fr.bottom - hr.top - 18)
                      : Math.min(py + 64, H - 30);
    var up = runY < sy;
    var cy = up ? runY + r : runY - r;
    var span = px - gx;
    var d = 'M' + gx + ' ' + sy +
      ' L' + gx + ' ' + cy +
      ' Q' + gx + ' ' + runY + ' ' + (gx + r) + ' ' + runY +
      ' C' + (gx + r + span * 0.38) + ' ' + runY + ' ' + (px - span * 0.22) + ' ' + (py + (runY - py) * 0.55) + ' ' + px + ' ' + py;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    line.setAttribute('d', d);
    casing.setAttribute('d', d);
    origin.setAttribute('cx', gx);
    origin.setAttribute('cy', sy);
  }
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('load', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  if (mq.addEventListener) mq.addEventListener('change', layout);

  /* Reveal blocks once, when they enter the viewport. */
  function show(el) {
    el.classList.add('in');
    el.querySelectorAll('[data-reveal]').forEach(function (c) { c.classList.add('in'); });
  }
  if (window.SHOT) return;
  var blocks = document.querySelectorAll('section[data-reveal]');
  if (!('IntersectionObserver' in window)) { blocks.forEach(show); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { show(e.target); io.unobserve(e.target); }
    });
  }, { threshold: 0.25 });
  blocks.forEach(function (b) { io.observe(b); });
})();
