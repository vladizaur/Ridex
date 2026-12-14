// Direction A: what moves with the scroll. Sizes are read in ride.measure, frames only write
// transform / opacity (and the HUD text when the leg changes). Nothing here runs under reduced motion.
(() => {
  const r = window.ride;
  if (!r || !r.motion) return;
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const px = (n) => n.toFixed(1);

  // hero: photo slower than the page, contour lines between, words a little faster and fading
  const hero = $('.hero');
  if (hero) {
    const layers = $$('[data-depth]', hero).map((el) => ({ el, d: +el.dataset.depth, ph: el.classList.contains('hero-ph') }));
    const fade = $('[data-fade]', hero);
    let hh = 1;
    r.measure(() => { hh = hero.offsetHeight; });
    r.on((y) => {
      const t = Math.min(y, hh * 1.1);
      for (const l of layers) l.el.style.transform = `translate3d(0,${px(t * l.d)}px,0)${l.ph ? ' scale(1.08)' : ''}`;
      if (fade) fade.style.opacity = Math.max(0, 1 - t / (hh * 0.75)).toFixed(3);
    });
  }

  // the page-long route fills in red as you ride down the page
  const ride = $('.ride'), done = $('.trail-done'), dot = $('.trail-dot');
  if (ride && done) {
    let top = 0, h = 1;
    r.measure(() => { top = r.top(ride); h = ride.offsetHeight; });
    r.on((y) => {
      const p = clamp((y + r.vh * 0.55 - top) / h);
      done.style.transform = `scaleY(${p.toFixed(4)})`;
      dot.style.transform = `translate3d(0,${px(p * h)}px,0)`;
    });
  }

  // a progress pill: which leg / lesson you are on, and how far through
  const pill = (box) => box && { box, n: $('.hud-n b', box), t: $('.hud-t', box), bar: $('.hud-bar b', box), shown: false, i: -1 };
  const showPill = (h, on) => { if (on !== h.shown) { h.box.classList.toggle('show', on); h.shown = on; } };
  const setPill = (h, i, text) => { if (i !== h.i) { h.i = i; h.n.textContent = String(i + 1).padStart(2, '0'); h.t.textContent = text; } };

  // a day on the trail: one sticky photo per leg, a slow push-in while you read it
  const legs = $$('.leg'), scs = $$('.sc'), body = $('.story-body');
  if (legs.length && scs.length && body) {
    const hud = pill($('.hud', body));
    // legs 2..n have data-src: fetch them once the story is on screen, a full leg before the first swap
    const fill = (img) => { if (img.dataset.srcset) img.srcset = img.dataset.srcset; if (img.dataset.src) img.src = img.dataset.src; delete img.dataset.src; delete img.dataset.srcset; };
    new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { scs.forEach(fill); io.disconnect(); } }).observe(body);
    let tops = [], start = 0, end = 1, cur = 0;
    r.measure(() => { tops = legs.map((l) => r.top(l)); start = r.top(body); end = start + body.offsetHeight; });
    setPill(hud, 0, legs[0].dataset.k);
    r.on((y) => {
      const mid = y + r.vh * 0.5;
      let i = 0;
      while (i < tops.length - 1 && mid >= tops[i + 1]) i++;
      if (i !== cur) { scs[cur].classList.remove('on'); scs[i].classList.add('on'); cur = i; }
      setPill(hud, i, legs[i].dataset.k);
      showPill(hud, y + r.vh * 0.6 > start && y + r.vh * 0.6 < end);
      hud.bar.style.transform = `scaleX(${clamp((mid - start) / (end - start)).toFixed(3)})`;
      const next = i + 1 < tops.length ? tops[i + 1] : end;
      scs[i].style.transform = `scale(${(1.12 - 0.12 * clamp((mid - tops[i]) / (next - tops[i]))).toFixed(4)})`;
    });
  }

  // the nine lessons: the route draws itself and a rider follows it
  const tr = $('.tr');
  if (tr) {
    const mask = $('.tr-mask', tr), inner = $('.tr-in', tr), rider = $('.tr-rider', tr), path = $('.tr-plan path', tr);
    const items = $$('.topics li'), titles = items.map((li) => li.querySelector('h3').textContent);
    const hud = pill($('.topics .hud'));
    const vbH = path.ownerSVGElement.viewBox.baseVal.height, L = path.getTotalLength(), N = 160;
    const pts = Array.from({ length: N + 1 }, (_, k) => path.getPointAtLength((L * k) / N)); // y only grows along this path
    let top = 0, H = 1, W = 1;
    r.measure(() => { top = r.top(tr); H = tr.offsetHeight; W = tr.offsetWidth; });
    r.on((y) => {
      const p = clamp((y + r.vh * 0.55 - top) / H);
      mask.style.transform = `translate3d(0,${px(-(1 - p) * H)}px,0)`;
      inner.style.transform = `translate3d(0,${px((1 - p) * H)}px,0)`;
      const want = p * vbH;
      let lo = 0, hi = N;
      while (lo < hi) { const m = (lo + hi) >> 1; if (pts[m].y < want) lo = m + 1; else hi = m; }
      rider.style.transform = `translate3d(${px((pts[lo].x / 100) * W)}px,${px(p * H)}px,0)`;
      const i = Math.min(items.length - 1, Math.floor(p * items.length));
      setPill(hud, i, titles[i]);
      showPill(hud, y + r.vh * 0.6 > top && y + r.vh * 0.6 < top + H);
      hud.bar.style.transform = `scaleX(${p.toFixed(3)})`;
    });
  }

  // safety band: the photo drifts slower than the page
  const band = $('.band'), bph = band && $('.band-ph', band);
  if (bph) {
    let bt = 0, bh = 1;
    r.measure(() => { bt = r.top(band); bh = band.offsetHeight; });
    r.on((y) => {
      const d = y + r.vh / 2 - (bt + bh / 2);
      if (Math.abs(d) < r.vh + bh) bph.style.transform = `translate3d(0,${px(d * -0.1)}px,0)`;
    });
  }
})();
