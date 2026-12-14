// Direction C, "Motoadrenalină". Scroll speed is the throttle: one eased speed value drives the rev bar,
// the gear, the tunnel vignette, the headline lean, the sideways text and the lean of the cards.
// Every frame writes only transform and opacity (and the gear digit when it changes); every size is
// measured in ride.measure. With reduced motion ride.on/measure do nothing, so nothing here moves.
// The engine sound is separate: off by default, built only when the button is pressed.
(() => {
  const R = window.ride;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const n2 = (i) => String(i).padStart(2, '0');
  const FULL = 50; // px per frame that counts as full throttle

  /* ---------- speed: eased |v| and eased signed v, shared by everything below ---------- */
  let s = 0, sv = 0, k = 0;
  R.on((y, v) => {
    s += (Math.abs(v) - s) * 0.15; sv += (v - sv) * 0.15;
    if (s < 0.3) s = 0; if (Math.abs(sv) < 0.3) sv = 0;
    k = Math.min(1, s / FULL);
  });

  /* ---------- the dash: rev bar, gear, tunnel vision ---------- */
  const tf = $('.tach-f'), tg = $('.tach-g'), tun = $('.tunnel');
  let gear = 'N';
  R.on(() => {
    tf.style.transform = `scaleX(${(0.04 + k * 0.96).toFixed(3)})`;
    const g = s < 0.5 ? 'N' : String(1 + Math.floor(k * 5.99));
    if (g !== gear) { gear = g; tg.textContent = g; }
    tun.style.opacity = (k * 0.85).toFixed(3);
  });

  /* ---------- hero: the photo sinks and zooms with speed, the two headline lines lean ---------- */
  const hero = $('.hero'), ph = $('.hero-ph'), lns = $$('.hero .ln');
  let hb = 0;
  R.measure(() => { hb = R.top(hero) + hero.offsetHeight; });
  R.on((y) => {
    if (y > hb) return;
    ph.style.transform = `translate3d(0,${(y * 0.35).toFixed(1)}px,0) scale(${(1.04 + k * 0.08).toFixed(4)})`;
    lns.forEach((l, i) => {
      const f = i ? 1.6 : 1;
      l.style.transform = `translate3d(${clamp(-sv * 1.2 * f, -48, 48).toFixed(1)}px,0,0) skewX(${clamp(-sv * 0.25 * f, -12, 12).toFixed(2)}deg)`;
    });
  });

  /* ---------- the sideways lines: move with the scroll, lean with the speed ---------- */
  $$('.mq-t').forEach((t, i) => {
    const box = t.parentElement;
    let w = 0, a = 0, b = 0;
    R.measure(() => { w = t.firstElementChild.offsetWidth; a = R.top(box); b = a + box.offsetHeight; });
    R.on((y) => {
      if (y + R.vh < a - 100 || y > b + 100 || !w) return;
      const m = (y * 0.8) % w, x = i % 2 ? m - w : -m; // every other line runs the other way
      t.style.transform = `translate3d(${x.toFixed(1)}px,0,0) skewX(${clamp(-sv * 0.3, -12, 12).toFixed(2)}deg)`;
    });
  });

  /* ---------- course cards: the row leans with page speed; on a phone each card leans as you swipe ---------- */
  const row = $('.rides-l');
  if (row && R.motion) {
    const cards = $$('.rc', row);
    let a = 0, b = 0;
    R.measure(() => { a = R.top(row); b = a + row.offsetHeight; });
    R.on((y) => {
      if (y + R.vh < a || y > b) return;
      row.style.transform = `skewY(${clamp(sv * 0.06, -3, 3).toFixed(2)}deg)`;
    });
    let lx = row.scrollLeft, hx = 0, idle = 0, raf = 0;
    const tick = () => {
      const x = row.scrollLeft, d = x - lx; lx = x;
      hx += (d - hx) * 0.2; if (Math.abs(hx) < 0.2) hx = 0;
      const t = hx ? `skewX(${clamp(-hx * 0.25, -8, 8).toFixed(2)}deg)` : ''; // cleared at rest, so hover styles still apply
      for (const c of cards) c.style.transform = t;
      idle = d ? 0 : idle + 1;
      raf = idle < 30 ? requestAnimationFrame(tick) : 0;
    };
    row.addEventListener('scroll', () => { idle = 0; if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
  }

  /* ---------- camp: the nine lessons ride past sideways while the page scrolls down ---------- */
  const track = $('.track');
  if (track) {
    const sp = $('.track-sp', track), st = $('.track-st', track), tl = $('.track-l', track);
    const bar = $('.track-bar b', track), cnt = $('.track-c b', track), n = tl.children.length;
    let on = false, t0 = 0, run = 1, max = 0, cur = 1;
    R.measure((vh) => {
      on = getComputedStyle(st).position === 'sticky';
      t0 = R.top(track); run = Math.max(1, sp.offsetHeight - vh); max = Math.max(0, tl.offsetWidth - st.clientWidth);
    });
    R.on((y) => {
      if (!on || y + R.vh < t0 - 50 || y > t0 + run + R.vh + 50) return;
      const p = clamp((y - t0) / run, 0, 1);
      tl.style.transform = `translate3d(${(-p * max).toFixed(1)}px,0,0) skewX(${clamp(-sv * 0.15, -6, 6).toFixed(2)}deg)`;
      bar.style.transform = `scaleX(${p.toFixed(4)})`;
      const c = Math.round(p * (n - 1)) + 1;
      if (c !== cur) { cur = c; cnt.textContent = n2(c); }
    });
  }

  /* ---------- camp: the summit photo pulls in as you pass it ---------- */
  const safe = $('.safe');
  if (safe) {
    const sph = $('.safe-ph', safe);
    let a = 0, h = 0;
    R.measure(() => { a = R.top(safe); h = safe.offsetHeight; });
    R.on((y) => {
      const vh = R.vh;
      if (y + vh < a || y > a + h) return;
      const p = clamp((y + vh - a) / (vh + h), 0, 1);
      sph.style.transform = `scale(${(1.22 - p * 0.22).toFixed(4)})`;
    });
  }

  /* ---------- engine sound: synthesized, off until pressed, revs with scroll speed ---------- */
  const btn = $('.snd'), AC = window.AudioContext || window.webkitAudioContext;
  if (!btn) return;
  if (!AC) { btn.hidden = true; return; }
  let ac, o1, o2, lfo, f, g, on = false, raf = 0, ly = 0, ss = 0;
  const build = () => {
    ac = new AC();
    o1 = ac.createOscillator(); o1.type = 'sawtooth';
    o2 = ac.createOscillator(); o2.type = 'square'; o2.detune.value = 8;
    lfo = ac.createOscillator(); lfo.type = 'square'; // the firing pulse
    const mix = ac.createGain(); mix.gain.value = 0.45;
    const pulse = ac.createGain(); pulse.gain.value = 0.6;
    const depth = ac.createGain(); depth.gain.value = 0.4;
    f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
    g = ac.createGain(); g.gain.value = 0;
    o1.connect(f); o2.connect(mix); mix.connect(f); f.connect(pulse); pulse.connect(g); g.connect(ac.destination);
    lfo.connect(depth); depth.connect(pulse.gain);
    o1.frequency.value = 32; o2.frequency.value = 64; lfo.frequency.value = 16; f.frequency.value = 260;
    o1.start(); o2.start(); lfo.start();
  };
  const loop = () => {
    const y = scrollY, d = Math.abs(y - ly); ly = y;
    ss += (d - ss) * 0.12;
    const q = Math.min(1, ss / FULL), t = ac.currentTime, f0 = 32 + q * 110;
    o1.frequency.setTargetAtTime(f0, t, 0.06);
    o2.frequency.setTargetAtTime(f0 * 2, t, 0.06);
    lfo.frequency.setTargetAtTime(f0 / 2, t, 0.06);
    f.frequency.setTargetAtTime(260 + q * 1800, t, 0.08);
    raf = requestAnimationFrame(loop);
  };
  const set = (want) => {
    if (want && !ac) build();
    if (!ac) return;
    on = want;
    btn.setAttribute('aria-pressed', String(on));
    const t = ac.currentTime;
    g.gain.cancelScheduledValues(t);
    if (on) {
      ac.resume();
      g.gain.setTargetAtTime(0.07, t, 0.15);
      ly = scrollY; ss = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    } else {
      g.gain.setTargetAtTime(0, t, 0.08);
      cancelAnimationFrame(raf); raf = 0;
      setTimeout(() => { if (!on) ac.suspend(); }, 400);
    }
  };
  btn.addEventListener('click', () => set(!on));
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) set(false); });
})();
