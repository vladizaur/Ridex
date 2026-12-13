// Site script: look A's hero route and reveals, the menu, the sign-up forms and the video cards.
// Motion stays light here; stage 5 owns the full motion pass (src/motion/).

const root = document.documentElement;
root.classList.add('js');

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

/* ---------- reveals: sections fade in once, when they come into view ---------- */
function reveals() {
  const show = (el: Element) => {
    el.classList.add('in');
    el.querySelectorAll('[data-reveal]').forEach((c) => c.classList.add('in'));
  };
  const els = [...document.querySelectorAll('section[data-reveal]')];
  if (!('IntersectionObserver' in window)) { els.forEach(show); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) { show(e.target); io.unobserve(e.target); }
    }
  }, { threshold: 0, rootMargin: '0px 0px -15% 0px' });
  els.forEach((el) => io.observe(el));
}

/* ---------- menu: burger on phones, CURSURI / TURURI drop-downs ---------- */
function menu() {
  const nav = document.getElementById('site-nav');
  const burger = document.querySelector<HTMLButtonElement>('.burger');
  if (!nav) return;
  const subs = [...nav.querySelectorAll<HTMLElement>('.has-sub')];

  const closeSubs = (keep?: Element | null) => {
    for (const li of subs) {
      if (li === keep) continue;
      li.classList.remove('open');
      li.querySelector('.sub-btn')?.setAttribute('aria-expanded', 'false');
    }
  };
  const setNav = (open: boolean) => {
    nav.classList.toggle('open', open);
    document.body.classList.toggle('nav-open', open);
    burger?.setAttribute('aria-expanded', String(open));
    burger?.setAttribute('aria-label', open ? 'Închide meniul' : 'Deschide meniul');
    if (!open) closeSubs();
  };

  burger?.addEventListener('click', () => setNav(!nav.classList.contains('open')));
  for (const li of subs) {
    const btn = li.querySelector<HTMLButtonElement>('.sub-btn');
    btn?.addEventListener('click', () => {
      const open = !li.classList.contains('open');
      closeSubs(li);
      li.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const openSub = subs.find((li) => li.classList.contains('open'));
    if (openSub) { closeSubs(); openSub.querySelector<HTMLElement>('.sub-btn')?.focus(); return; }
    if (nav.classList.contains('open')) { setNav(false); burger?.focus(); }
  });
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (!t.closest('.has-sub')) closeSubs();
  });
  nav.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    if (a && nav.classList.contains('open')) setNav(false);
  });
}

/* ---------- sign-up forms: conditional rows, price, signature, sending state ---------- */
type Rule = { field: number; op: 'includes' | 'filled' | 'checked'; value?: string };

function fieldValues(form: HTMLFormElement, id: number): string[] {
  const out: string[] = [];
  const els = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    `[name="wpforms[fields][${id}]"], [name="wpforms[fields][${id}][]"]`);
  els.forEach((el) => {
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      if (el.checked) out.push(el.value);
    } else if (el.value) out.push(el.value);
  });
  return out;
}

function ruleHolds(form: HTMLFormElement, rule: Rule): boolean {
  const vals = fieldValues(form, rule.field);
  if (rule.op === 'includes') return vals.some((v) => v.includes(rule.value ?? ''));
  return vals.length > 0;
}

function conditionals(form: HTMLFormElement) {
  const rows = [...form.querySelectorAll<HTMLElement>('[data-when]')];
  if (!rows.length) return;
  const apply = () => {
    for (const row of rows) {
      const ok = ruleHolds(form, JSON.parse(row.dataset.when!) as Rule);
      row.hidden = !ok;
      row.querySelectorAll<HTMLInputElement>('input, select, textarea').forEach((c) => { c.disabled = !ok; });
    }
  };
  form.addEventListener('change', apply);
  apply();
}

const ron = (n: number) => n.toLocaleString('de-DE') + ' RON';

function price(form: HTMLFormElement) {
  const out = form.querySelector<HTMLInputElement>('[data-price-out]');
  if (!out) return;
  const base = form.querySelector<HTMLInputElement>('[data-price-base]');
  const extra = form.querySelector<HTMLInputElement>('[data-price-calc]');
  const room = form.dataset.priceFrom; // field id whose chosen option names the price (Classic Tour rooms)
  const show = () => {
    let n = Number(base?.value || 0);
    if (room) {
      const picked = fieldValues(form, Number(room))[0];
      const m = picked?.match(/(\d{1,3}(?:\.\d{3})+|\d+)\s*RON/);
      n = m ? Number(m[1].replace(/\./g, '')) : 0;
    }
    out.value = n ? ron(n) : '';
    if (extra) extra.value = n ? String(n) : '';
  };
  form.addEventListener('change', show);
  show();
}

function signature(form: HTMLFormElement) {
  const box = form.querySelector<HTMLElement>('.sig');
  if (!box) return;
  const canvas = box.querySelector('canvas')!;
  const input = box.querySelector<HTMLInputElement>('.sig-input')!;
  const clear = box.querySelector<HTMLButtonElement>('.sig-clear');
  const ctx = canvas.getContext('2d')!;
  let drawing = false, marks = 0;

  const size = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const keep = marks ? canvas.toDataURL() : '';
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#12261E';
    if (keep) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height); img.src = keep; }
  };
  const at = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  canvas.addEventListener('pointerdown', (e) => {
    drawing = true; canvas.setPointerCapture(e.pointerId);
    const [x, y] = at(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const [x, y] = at(e); ctx.lineTo(x, y); ctx.stroke(); marks++;
  });
  const end = () => {
    if (!drawing) return;
    drawing = false; marks++;
    input.value = canvas.toDataURL('image/png');
    input.setCustomValidity('');
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  clear?.addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height); marks = 0; input.value = '';
  });
  input.addEventListener('invalid', () => { input.setCustomValidity('Te rugăm să semnezi în căsuța de mai sus.'); box.scrollIntoView({ block: 'center' }); });
  size();
  addEventListener('resize', size);
}

function sending(form: HTMLFormElement) {
  form.addEventListener('submit', () => {
    const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!btn) return;
    const alt = btn.dataset.alt;
    if (alt) btn.querySelector('span')!.textContent = alt;
    btn.disabled = true;
  });
}

function forms() {
  document.querySelectorAll<HTMLFormElement>('form[data-form]').forEach((form) => {
    conditionals(form);
    price(form);
    signature(form);
    sending(form);
  });
}

/* ---------- videos: nothing loads from YouTube until a card is clicked ---------- */
function videos() {
  document.querySelectorAll<HTMLButtonElement>('.vid button[data-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(btn.dataset.id!)}?autoplay=1&rel=0`;
      f.title = btn.dataset.title || 'Video RideX';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      f.allowFullscreen = true;
      f.loading = 'lazy';
      btn.replaceWith(f);
      f.focus();
    });
  });
}

heroRoute();
reveals();
menu();
forms();
videos();
