// Site script: the menu, the sign-up forms and the video cards.
// The scroll engine, the reveals, the terrain switch, and the swipe rows live in src/motion/ride.ts.
import '../motion/ride';

const root = document.documentElement;
root.classList.add('js');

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
  // the canvas is sized after the first paint, and a moment after a resize: a layout read here or inside
  // a resize event would lay the page out in the middle of a frame
  requestAnimationFrame(() => setTimeout(size));
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(size, 120); });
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

menu();
forms();
videos();
