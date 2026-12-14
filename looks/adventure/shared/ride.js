// One scroll listener for the whole page. Each look registers what moves with ride.on(fn);
// fn(y, v) runs once per frame while the page scrolls (y = scrollY, v = px moved since last frame)
// and must only write style.transform / style.opacity: every size it needs is measured in
// ride.measure(fn), which runs at start and on resize, never inside a frame.
// Under prefers-reduced-motion nothing is registered and nothing moves (the head script never set .motion).
(() => {
  const motion = document.documentElement.classList.contains('motion');
  const frames = [], measures = [];
  let vh = innerHeight, last = scrollY, queued = false, idle = 0;
  const ride = (window.ride = {
    motion,
    get vh() { return vh; },
    on(fn) { if (motion) frames.push(fn); },
    measure(fn) { if (motion) { measures.push(fn); fn(vh); } },
    // offset of an element from the top of the page, read once (layout read, so never in a frame)
    top(el) { let t = 0; for (let n = el; n; n = n.offsetParent) t += n.offsetTop; return t; },
    kick() { if (!queued) { queued = true; requestAnimationFrame(frame); } },
  });
  // fade/slide-in for [data-reveal]; with reduced motion they are simply there
  if (motion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -12% 0px' });
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
  } else document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('in'));
  if (!motion) return;

  function frame() {
    queued = false;
    const y = scrollY, v = y - last;
    last = y;
    for (const f of frames) f(y, v);
    // keep going a few frames after scrolling stops so things that ease (speed, lean) settle
    if (v !== 0) idle = 0; else idle++;
    if (idle < 40) ride.kick();
  }
  addEventListener('scroll', ride.kick, { passive: true });
  // re-measure when the window or the page height changes (fonts, images, an opened FAQ answer)
  let rz;
  const again = () => { clearTimeout(rz); rz = setTimeout(() => { vh = innerHeight; for (const m of measures) m(vh); idle = 0; ride.kick(); }, 120); };
  addEventListener('resize', again);
  if ('ResizeObserver' in window) new ResizeObserver(again).observe(document.body);
  addEventListener('load', () => { for (const m of measures) m(vh); ride.kick(); });
  ride.kick();
})();
