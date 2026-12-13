// Motion for look A · Pe traseu. The CSS in src/styles/motion.css does all the moving;
// this file only measures the hero route and marks what has come into view.
// With prefers-reduced-motion on, the CSS shows everything at once and nothing here animates.

/* ---------- hero route: the red line runs from the headline to the Zărnești pin ---------- */
function heroRoute() {
  const hero = document.getElementById('hero');
  if (!hero) return;
  const svg = hero.querySelector<SVGSVGElement>('.route');
  const line = hero.querySelector<SVGPathElement>('.route-line');
  const origin = hero.querySelector<SVGCircleElement>('.route-origin');
  const fig = hero.querySelector<HTMLElement>('.hero-photo');
  const pin = hero.querySelector<HTMLElement>('.pin');
  const h1 = hero.querySelector<HTMLElement>('h1');
  if (!svg || !line || !origin || !fig || !pin || !h1) return;

  const casing = line.cloneNode(true) as SVGPathElement;
  casing.setAttribute('class', 'route-case');
  svg.insertBefore(casing, line);
  const mq = matchMedia('(max-width: 900px)');

  const layout = () => {
    const hr = hero.getBoundingClientRect();
    const fr = fig.getBoundingClientRect();
    const tr = h1.getBoundingClientRect();
    const W = hr.width, H = hr.height, mobile = mq.matches;
    const px = fr.left - hr.left + pin.offsetLeft;
    const py = fr.top - hr.top + pin.offsetTop;
    const gx = mobile ? 14 : Math.max(16, tr.left - hr.left - 36);
    const sy = tr.top - hr.top + (mobile ? 16 : 20);
    const r = 40;
    const runY = mobile ? Math.min(py + 56, fr.bottom - hr.top - 18) : Math.min(py + 64, H - 30);
    const up = runY < sy;
    const cy = up ? runY + r : runY - r;
    const span = px - gx;
    const d = 'M' + gx + ' ' + sy + ' L' + gx + ' ' + cy + ' Q' + gx + ' ' + runY + ' ' + (gx + r) + ' ' + runY +
      ' C' + (gx + r + span * 0.38) + ' ' + runY + ' ' + (px - span * 0.22) + ' ' + (py + (runY - py) * 0.55) + ' ' + px + ' ' + py;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    line.setAttribute('d', d);
    casing.setAttribute('d', d);
    origin.setAttribute('cx', String(gx));
    origin.setAttribute('cy', String(sy));
  };

  layout();
  addEventListener('resize', layout);
  addEventListener('load', layout);
  document.fonts?.ready.then(layout);
  mq.addEventListener('change', layout);
}

/* ---------- reveals: each [data-reveal] root comes in once, when it scrolls into view ----------
   A root is a [data-reveal] with no [data-reveal] above it; the CSS staggers what is inside it.
   data-reveal="load" is above the fold and runs from the first paint, in CSS only. */
function reveals() {
  const roots = [...document.querySelectorAll<HTMLElement>('[data-reveal]')].filter(
    (el) => el.dataset.reveal !== 'load' && !el.parentElement?.closest('[data-reveal]'),
  );
  const show = (el: Element) => el.classList.add('in');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    roots.forEach(show);
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { show(e.target); io.unobserve(e.target); }
    }
  }, { threshold: 0, rootMargin: '0px 0px -12% 0px' });
  roots.forEach((el) => io.observe(el));
}

heroRoute();
reveals();
