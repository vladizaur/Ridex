// Direction B, "Alege terenul". Every part works without motion; with motion, the transforms below are added.
// Writes in frames are style.transform only. Sizes are read in measure steps, never inside a frame.
(() => {
  const R = window.ride, motion = R.motion;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const n2 = (n) => String(n).padStart(2, '0');

  // ---------- scene photos: only the first is in the HTML; the others load on the first touch, hover or focus
  //            on the switch, or 3 s after load, so they never compete with the hero photo ----------
  const fill = (img) => {
    if (!img || !img.dataset.src) return;
    if (img.dataset.srcset) img.srcset = img.dataset.srcset;
    img.src = img.dataset.src;
    delete img.dataset.src; delete img.dataset.srcset;
  };
  let warmed = false;
  const warm = () => { if (!warmed) { warmed = true; $$('img.sc[data-src]').forEach(fill); } };
  for (const sw of $$('.sw-b')) for (const type of ['pointerenter', 'pointerdown', 'touchstart', 'focusin']) sw.addEventListener(type, warm, { once: true, passive: true });
  addEventListener('load', () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(warm, { timeout: 2000 }) : warm()), 3000));
  // course card photos: fetched once the card row is within half a screen
  for (const row of $$('.tcs')) new IntersectionObserver((es, io) => {
    if (es.some((e) => e.isIntersecting)) { $$('img[data-src]', row).forEach(fill); io.disconnect(); }
  }, { rootMargin: '50% 0px' }).observe(row);

  // ---------- terrain switch: buttons swap the panel at once, and the photo once it has decoded ----------
  const home = document.querySelector('.scene:not(.chero)');
  if (home) {
    const btns = $$('.sw-b button', home), panels = $$('.tp', home), shots = $$('.sc', home);
    const tps = home.querySelector('.tps'), ind = home.querySelector('.sw-b .sw-ind');
    let want = 0;
    const show = (i) => {
      if (i === want) return;
      want = i;
      btns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
      panels.forEach((p) => p.classList.toggle('on', +p.dataset.t === i));
      tps.classList.add('swapped');
      ind.style.transform = `translateX(${i * 100}%)`;
      const sh = shots.find((s) => +s.dataset.t === i);
      const img = sh.tagName === 'IMG' ? sh : sh.querySelector('img');
      fill(img);
      const swap = () => { if (want === i) shots.forEach((s) => s.classList.toggle('on', s === sh)); };
      (img.decode ? img.decode() : Promise.resolve()).then(swap, swap);
    };
    btns.forEach((b, i) => b.addEventListener('click', () => show(i)));
  }

  // ---------- hero depth: the photo sinks slower than the page, the contour lines faster; the pointer moves both ----------
  if (motion) for (const sc of $$('.scene')) {
    const top = sc.querySelector('.sc-top'), ph = sc.querySelector('.sc-ph'), ln = sc.querySelector('.sc-lines');
    let h = 1, sy = scrollY, tx = 0, ty = 0, cx = 0, cy = 0, run = false, painted = -1;
    R.measure(() => { h = top.offsetHeight; });
    const paint = () => {
      if (sy > h && painted > h && !run) return;
      const y = Math.min(sy, h);
      ph.style.transform = `translate3d(${cx.toFixed(1)}px,${(y * 0.3 + cy).toFixed(1)}px,0)`;
      ln.style.transform = `translate3d(${(-cx * 1.6).toFixed(1)}px,${(y * 0.12 - cy * 1.6).toFixed(1)}px,0)`;
      painted = sy;
    };
    R.on((y) => { sy = y; paint(); });
    if (fine) {
      const loop = () => {
        cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
        run = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.08;
        paint();
        if (run) requestAnimationFrame(loop);
      };
      const start = () => { if (!run) { run = true; requestAnimationFrame(loop); } };
      top.addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - 0.5) * -24; ty = (e.clientY / innerHeight - 0.5) * -16; start(); }, { passive: true });
      top.addEventListener('pointerleave', () => { tx = ty = 0; start(); });
    }
  }

  // ---------- swipe rows: counter for everyone; with motion the cards lean into the swipe and a bar fills ----------
  for (const row of $$('.row-s')) {
    const list = row.querySelector('.lean'), items = $$(':scope > li', list);
    const num = row.querySelector('.row-c b'), bar = row.querySelector('.row-bar b');
    const prev = row.querySelector('.row-nav .prev'), next = row.querySelector('.row-nav .next');
    const n = items.length;
    let grid = false, w = 1, max = 1, mid = [], step = 1, ref = 0.5, shown = -1, lastX = 0, lean = 0, queued = false;
    const measure = () => {
      grid = getComputedStyle(list).display === 'grid';
      w = list.clientWidth; max = Math.max(1, list.scrollWidth - w);
      mid = items.map((li) => li.offsetLeft + li.offsetWidth / 2);
      // where the eye rests: the centre, or the left edge plus half a card when the row snaps to the start
      const start = getComputedStyle(items[0]).scrollSnapAlign.includes('start');
      ref = start ? (parseFloat(getComputedStyle(list).paddingLeft) + items[0].offsetWidth / 2) / w : 0.5;
      step = n > 1 ? items[1].offsetLeft - items[0].offsetLeft : w;
      if (grid) items.forEach((li) => { li.style.transform = ''; });
      lastX = list.scrollLeft;
      paint();
    };
    const paint = () => {
      queued = false;
      if (grid) return;
      const x = list.scrollLeft, c = x + w * ref;
      let near = 0;
      for (let i = 1; i < n; i++) if (Math.abs(mid[i] - c) < Math.abs(mid[near] - c)) near = i;
      if (x >= max - 2) near = n - 1;
      if (near !== shown && num) { shown = near; num.textContent = n2(near + 1); }
      if (!motion) return;
      const dx = x - lastX; lastX = x;
      lean += (clamp(dx * 0.4, -6, 6) - lean) * 0.2;
      for (let i = 0; i < n; i++) {
        const k = clamp((mid[i] - c) / w, -1, 1), a = Math.abs(k);
        items[i].style.transform = `rotate(${(k * 4 + lean).toFixed(2)}deg) translateY(${(a * 22).toFixed(1)}px) scale(${(1 - a * 0.06).toFixed(3)})`;
      }
      if (bar) bar.style.transform = `scaleX(${(1 / n + (x / max) * (1 - 1 / n)).toFixed(3)})`;
      if (Math.abs(lean) > 0.05 || dx !== 0) kick();
    };
    const kick = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    list.addEventListener('scroll', kick, { passive: true });
    let rz;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(measure, 120); });
    addEventListener('load', measure);
    measure();
    const by = (d) => list.scrollBy({ left: d * step, behavior: motion ? 'smooth' : 'auto' });
    if (prev) prev.addEventListener('click', () => by(-1));
    if (next) next.addEventListener('click', () => by(1));
  }

  // ---------- desktop course cards tilt toward the pointer ----------
  if (motion && fine) for (const a of $$('.tcs .tc > a')) {
    let r = null, px = 0.5, py = 0.5, queued = false;
    const paint = () => { queued = false; if (r) a.style.transform = `perspective(800px) rotateX(${((0.5 - py) * 8).toFixed(2)}deg) rotateY(${((px - 0.5) * 10).toFixed(2)}deg) translateY(-6px)`; };
    a.addEventListener('pointerenter', () => { r = a.getBoundingClientRect(); a.classList.add('tilt'); });
    a.addEventListener('pointermove', (e) => {
      if (!r) return;
      px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height;
      if (!queued) { queued = true; requestAnimationFrame(paint); }
    }, { passive: true });
    a.addEventListener('pointerleave', () => { r = null; a.classList.remove('tilt'); a.style.transform = ''; });
  }

  // ---------- camp: level switch and the tank that fills as you tick the requirements ----------
  $$('input[name="lvl"]').forEach((el) => el.addEventListener('change', () => { const s = el.closest('.scene'); if (s) s.classList.add('touched'); }));
  const ready = document.querySelector('.ready');
  if (ready) {
    const boxes = $$('.needs input', ready), tank = ready.querySelector('.tank');
    const f = ready.querySelector('.tank-f'), cnt = ready.querySelector('.tank-n b');
    const upd = () => {
      const k = boxes.filter((b) => b.checked).length;
      f.style.transform = `scaleX(${k / boxes.length})`;
      cnt.textContent = k;
      tank.classList.toggle('full', k === boxes.length);
    };
    boxes.forEach((b) => b.addEventListener('change', upd));
    upd();
  }

  // ---------- camp: the summit photo behind the safety text moves slower than the page ----------
  if (motion) for (const band of $$('.band')) {
    const ph = band.querySelector('.band-ph');
    let t = 0, bh = 1;
    R.measure(() => { t = R.top(band); bh = band.offsetHeight; });
    R.on((y) => {
      const vh = R.vh;
      if (y + vh < t || y > t + bh) return;
      const p = (y + vh - t) / (vh + bh);
      ph.style.transform = `translate3d(0,${((p - 0.5) * bh * 0.24).toFixed(1)}px,0)`;
    });
  }
})();
