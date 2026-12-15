// Motion for stage 7, the adventure look: B's terrain switch, course finder, swipe rows and camp tank,
// with C's speed: how fast the page scrolls drives the tunnel and the headline lean.
// One scroll listener for the page. Frames write only style.transform / style.opacity;
// every size is read in a measure step, after the first paint, on load and on resize, never inside a frame.
// Nothing reads layout while the module runs: this script runs before the first frame, and a read there
// (or in the load event, or a rAF, which can also come before it) lays the whole page out once more before it can paint.
// Every part works without motion. Under prefers-reduced-motion the head script never sets .motion,
// so nothing is registered and nothing moves. Without JS the CSS shows every panel and the finder still works.

type Frame = (y: number, v: number) => void;
type Measure = (vh: number) => void;

const root = document.documentElement;
const motion = root.classList.contains('motion');
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll<T>(s)];
const n2 = (n: number) => String(n).padStart(2, '0');
const fx = (n: number, d = 1) => n.toFixed(d);

/* ---------- the ride: one rAF loop that runs while the page scrolls and a little after ---------- */
const frames: Frame[] = [];
const sizes: (() => void)[] = []; // every layout read: run after the first paint, then on load and resize
let vh = 0, last = 0, queued = false, idle = 0;
const on = (fn: Frame) => { if (motion) frames.push(fn); };
const measure = (fn: Measure) => { if (motion) sizes.push(() => fn(vh)); };
// offset of an element from the top of the page (a layout read, so only in measure steps)
const top = (el: HTMLElement) => { let t = 0; for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) t += n.offsetTop; return t; };
const kick = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
function frame() {
  queued = false;
  const y = scrollY, v = y - last;
  last = y;
  for (const f of frames) f(y, v);
  // keep going a few frames after the scroll stops, so what eases (speed, lean) settles
  if (v !== 0) idle = 0; else idle++;
  if (idle < 40) kick();
}

/* ---------- reveals: each [data-reveal] root comes in once, when it scrolls into view ----------
   A root is a [data-reveal] with no [data-reveal] above it; the CSS staggers what is inside it.
   Roots that arrive together (a row of cards, the form beside the contact details) follow each
   other by 70 ms through --d. While the logo intro's veil is up, nothing is watched yet: what sits above
   the fold comes in once the veil has lifted, not behind it. data-reveal="load" runs from the first paint, in CSS only. */
function reveals() {
  const roots = $$('[data-reveal]').filter((el) => el.dataset.reveal !== 'load' && !el.parentElement?.closest('[data-reveal]'));
  const show = (el: Element) => el.classList.add('in');
  if (!motion || !('IntersectionObserver' in window)) { roots.forEach(show); return; }
  const io = new IntersectionObserver((es) => {
    let n = 0;
    for (const e of es) if (e.isIntersecting) {
      (e.target as HTMLElement).style.setProperty('--d', `${Math.min(n++, 4) * 70}ms`);
      show(e.target); io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px' });
  const watch = () => roots.forEach((el) => io.observe(el));
  const veil = root.classList.contains('intro') ? $('.top .veil') : null;
  if (veil) veil.addEventListener('animationend', watch, { once: true });
  else watch();
}

/* ---------- photos: the hero's first scene is in the HTML; the other scenes load on the first touch,
   hover or focus on the switch, or 3 s after load, so they never compete with the hero photo ---------- */
const fill = (img: HTMLImageElement | null) => {
  if (!img || !img.dataset.src) return;
  if (img.dataset.srcset) img.srcset = img.dataset.srcset;
  img.src = img.dataset.src;
  delete img.dataset.src;
  delete img.dataset.srcset;
};
function photos() {
  let warmed = false;
  const warm = () => { if (!warmed) { warmed = true; $$<HTMLImageElement>('img.sc[data-src], .sc img[data-src]').forEach(fill); } };
  for (const sw of $$('.sw-b')) for (const type of ['pointerenter', 'pointerdown', 'touchstart', 'focusin']) sw.addEventListener(type, warm, { once: true, passive: true });
  addEventListener('load', () => setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(warm, { timeout: 2000 }) : warm()), 3000));
}

/* ---------- terrain switch: a button swaps the panel at once and the photo once it has decoded ---------- */
function terrain() {
  const home = $('.scene:not(.chero)');
  if (!home) return;
  const btns = $$<HTMLButtonElement>('.sw-b button', home), panels = $$('.tp', home), shots = $$('.sc', home);
  const tps = $('.tps', home), ind = $('.sw-b .sw-ind', home);
  let want = 0;
  const show = (i: number) => {
    if (i === want) return;
    want = i;
    btns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    panels.forEach((p) => p.classList.toggle('on', Number(p.dataset.t) === i));
    tps?.classList.add('swapped');
    if (ind) ind.style.transform = `translateX(${i * 100}%)`;
    const sh = shots.find((s) => Number(s.dataset.t) === i);
    if (!sh) return;
    const img = sh instanceof HTMLImageElement ? sh : sh.querySelector('img');
    fill(img);
    const swap = () => { if (want === i) shots.forEach((s) => s.classList.toggle('on', s === sh)); };
    (img?.decode ? img.decode() : Promise.resolve()).then(swap, swap);
  };
  btns.forEach((b, i) => b.addEventListener('click', () => show(i)));
}

/* ---------- hero depth: the photo sinks slower than the page, the contour lines faster; a fine pointer moves both ---------- */
function depth() {
  if (!motion) return;
  for (const sc of $$('.scene')) {
    const topEl = $('.sc-top', sc), ph = $('.sc-ph', sc), ln = $('.sc-lines', sc);
    if (!topEl || !ph || !ln) continue;
    let h = 1, sy = 0, tx = 0, ty = 0, cx = 0, cy = 0, run = false, painted = -1;
    measure(() => { h = topEl.offsetHeight; });
    const paint = () => {
      if (sy > h && painted > h && !run) return;
      const y = Math.min(sy, h);
      ph.style.transform = `translate3d(${fx(cx)}px,${fx(y * 0.3 + cy)}px,0)`;
      ln.style.transform = `translate3d(${fx(-cx * 1.6)}px,${fx(y * 0.12 - cy * 1.6)}px,0)`;
      painted = sy;
    };
    on((y) => { sy = y; paint(); });
    if (!fine) continue;
    const loop = () => {
      cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
      run = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.08;
      paint();
      if (run) requestAnimationFrame(loop);
    };
    const start = () => { if (!run) { run = true; requestAnimationFrame(loop); } };
    topEl.addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - 0.5) * -24; ty = (e.clientY / innerHeight - 0.5) * -16; start(); }, { passive: true });
    topEl.addEventListener('pointerleave', () => { tx = ty = 0; start(); });
  }
}

/* ---------- speed (C): eased |v| and signed v drive the tunnel and the headline lean ---------- */
function speed() {
  if (!motion) return;
  const FULL = 50; // px per frame that counts as full throttle
  let s = 0, sv = 0, k = 0;
  const tun = $('.tunnel');
  on((_y, v) => {
    s += (Math.abs(v) - s) * 0.15; sv += (v - sv) * 0.15;
    if (s < 0.3) s = 0;
    if (Math.abs(sv) < 0.3) sv = 0;
    k = Math.min(1, s / FULL);
    if (tun) tun.style.opacity = fx(k * 0.85, 3);
  });
  // the headline lines lean against the scroll; the inner span is the only writer (the line itself rises in CSS)
  const hero = $('.scene, .chero');
  const lean = hero ? $$('h1 .ln > span', hero) : [];
  if (hero && lean.length) {
    let hb = 0;
    measure(() => { hb = top(hero) + hero.offsetHeight; });
    on((y) => {
      if (y > hb) return;
      lean.forEach((l, i) => {
        const f = i ? 1.6 : 1;
        l.style.transform = `translate3d(${fx(clamp(-sv * 1.2 * f, -48, 48))}px,0,0) skewX(${fx(clamp(-sv * 0.25 * f, -12, 12), 2)}deg)`;
      });
    });
  }
  // the card rows lean with the page speed (the row's box; its cards lean on their own as you swipe)
  for (const box of $$('.row-s .row-k')) {
    let a = 0, b = 0;
    measure(() => { a = top(box); b = a + box.offsetHeight; });
    on((y) => {
      if (y + vh < a || y > b) return;
      box.style.transform = `skewY(${fx(clamp(sv * 0.06, -3, 3), 2)}deg)`;
    });
  }
}

/* ---------- swipe rows: a counter for everyone; with motion the cards lean into the swipe and a bar fills ---------- */
function rows() {
  for (const row of $$('.row-s')) {
    const list = $('.lean', row);
    if (!list) continue;
    const items = $$(':scope > li', list);
    const num = $('.row-c b', row), bar = $('.row-bar b', row);
    const prev = $('.row-nav .prev', row), next = $('.row-nav .next', row);
    const n = items.length;
    if (!n) continue;
    let grid = false, w = 1, max = 1, mid: number[] = [], step = 1, ref = 0.5, shown = -1, lastX = 0, lean = 0, rq = false;
    const paint = () => {
      rq = false;
      if (grid) return;
      const x = list.scrollLeft, c = x + w * ref;
      let near = 0;
      for (let i = 1; i < n; i++) if (Math.abs(mid[i] - c) < Math.abs(mid[near] - c)) near = i;
      if (x >= max - 2) near = n - 1;
      if (near !== shown && num) { shown = near; num.textContent = n2(near + 1); }
      if (!motion) return;
      const dx = x - lastX;
      lastX = x;
      lean += (clamp(dx * 0.4, -6, 6) - lean) * 0.2;
      for (let i = 0; i < n; i++) {
        const k = clamp((mid[i] - c) / w, -1, 1), a = Math.abs(k);
        items[i].style.transform = `rotate(${fx(k * 4 + lean, 2)}deg) translateY(${fx(a * 22)}px) scale(${fx(1 - a * 0.06, 3)})`;
      }
      if (bar) bar.style.transform = `scaleX(${fx(1 / n + (x / max) * (1 - 1 / n), 3)})`;
      if (Math.abs(lean) > 0.05 || dx !== 0) rk();
    };
    const rk = () => { if (!rq) { rq = true; requestAnimationFrame(paint); } };
    const size = () => {
      grid = getComputedStyle(list).display === 'grid';
      w = list.clientWidth || 1;
      max = Math.max(1, list.scrollWidth - w);
      mid = items.map((li) => li.offsetLeft + li.offsetWidth / 2);
      // where the eye rests: the centre, or the left edge plus half a card when the row snaps to the start
      const start = getComputedStyle(items[0]).scrollSnapAlign.includes('start');
      ref = start ? (parseFloat(getComputedStyle(list).paddingLeft) + items[0].offsetWidth / 2) / w : 0.5;
      step = n > 1 ? items[1].offsetLeft - items[0].offsetLeft : w;
      if (grid) items.forEach((li) => { li.style.transform = ''; });
      lastX = list.scrollLeft;
      paint();
    };
    list.addEventListener('scroll', rk, { passive: true });
    sizes.push(size);
    const by = (d: number) => list.scrollBy({ left: d * step, behavior: motion ? 'smooth' : 'auto' });
    prev?.addEventListener('click', () => by(-1));
    next?.addEventListener('click', () => by(1));
  }
}

/* ---------- desktop course cards tilt toward the pointer ---------- */
function tilt() {
  if (!motion || !fine) return;
  for (const a of $$('.tcs .tc > a')) {
    let r: DOMRect | null = null, px = 0.5, py = 0.5, tq = false;
    const paint = () => { tq = false; if (r) a.style.transform = `perspective(800px) rotateX(${fx((0.5 - py) * 8, 2)}deg) rotateY(${fx((px - 0.5) * 10, 2)}deg) translateY(-6px)`; };
    a.addEventListener('pointerenter', () => { r = a.getBoundingClientRect(); a.classList.add('tilt'); });
    a.addEventListener('pointermove', (e) => {
      if (!r) return;
      px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height;
      if (!tq) { tq = true; requestAnimationFrame(paint); }
    }, { passive: true });
    a.addEventListener('pointerleave', () => { r = null; a.classList.remove('tilt'); a.style.transform = ''; });
  }
}

/* ---------- course pages: the level switch, and the tank that fills as you tick the requirements ---------- */
function course() {
  $$<HTMLInputElement>('input[name="lvl"]').forEach((el) => el.addEventListener('change', () => el.closest('.scene')?.classList.add('touched')));
  for (const ready of $$('.ready')) {
    const boxes = $$<HTMLInputElement>('.needs input', ready), tank = $('.tank', ready);
    const f = $('.tank-f', ready), cnt = $('.tank-n b', ready);
    if (!boxes.length || !tank || !f || !cnt) continue;
    const upd = () => {
      const k = boxes.filter((b) => b.checked).length;
      f.style.transform = `scaleX(${k / boxes.length})`;
      cnt.textContent = String(k);
      tank.classList.toggle('full', k === boxes.length);
    };
    boxes.forEach((b) => b.addEventListener('change', upd));
    upd();
  }
  // the photo behind the safety text moves slower than the page
  if (!motion) return;
  for (const band of $$('.ph-band')) {
    const ph = $('.ph-band-ph', band);
    if (!ph) continue;
    let t = 0, bh = 1;
    measure(() => { t = top(band); bh = band.offsetHeight; });
    on((y) => {
      if (y + vh < t || y > t + bh) return;
      const p = (y + vh - t) / (vh + bh);
      ph.style.transform = `translate3d(0,${fx((p - 0.5) * bh * 0.24)}px,0)`;
    });
  }
}

reveals();
photos();
terrain();
depth();
speed();
rows();
tilt();
course();

// measure, then let the frames catch up
const remeasure = () => {
  vh = innerHeight;
  for (const s of sizes) s();
  if (motion) { idle = 0; kick(); }
};
// re-measure when the window or the page height changes (load, fonts, images, an opened FAQ answer)
let rz = 0;
const again = () => { clearTimeout(rz); rz = window.setTimeout(remeasure, 120); };
addEventListener('resize', again);
addEventListener('load', again);
if (motion) {
  addEventListener('scroll', kick, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(again).observe(document.body);
}
// the first measure waits for the first paint: a rAF runs just before it, the task it queues just after it
requestAnimationFrame(() => setTimeout(() => { last = scrollY; remeasure(); }));
