// Direction A, "O zi pe traseu": look A's light trail map, turned into a ride you scroll.
// A red route runs down the whole page and fills in as you go; the Off-Road Camp day is a sticky
// story of five legs; the nine camp lessons sit on a winding route with a rider that follows it.
import { course, camp, why, welcome, headline, home as H, faqHome, faqCamp } from './data.mjs';
import { page, pic, esc, link, faq, arr } from './shared.mjs';

const C = course['off-road-camp'];
const sent = (t) => t.match(/[^.!?]+[.!?]+/g).map((s) => s.trim());
const focus = sent(camp.focus), safe = sent(camp.safety), sum = sent(C.summary);
const order = ['off-road-camp', 'cornering-experience', 'classic-tour', 'ridex-transylvania-tour'];
const coursePic = { 'off-road-camp': 'briefing', 'cornering-experience': 'lean', 'classic-tour': 'summit', 'ridex-transylvania-tour': 'ridge' };
// The first leg photo loads with the page; the others wait for the story to come on screen (see a/main.js).
const later = (i, html) => (i ? html.replace(' src="', ' data-src="').replace(' srcset="', ' data-srcset="') : html);

export const when = (c) => (c.slug === 'off-road-camp' ? `Level 1: ${c.dates.join(' · ')}` : /curind/.test(c.calendar[0]) ? 'Date în curând' : c.dates.join(' · '));

const pin = '<i class="pin" aria-hidden="true"></i>';
const hud = (n, t) => `<div class="hud" aria-hidden="true"><span class="hud-k">${t}</span><span class="hud-n"><b>01</b>/${String(n).padStart(2, '0')}</span><span class="hud-t"></span><i class="hud-bar"><b></b></i></div>`;

/* ------------------------------------------------------------------ home */
const odo = (v) => `<span class="odo" aria-hidden="true">${[...v].map((ch, i) => (/\d/.test(ch)
  ? `<span class="col"><span class="strip" style="--d:${10 + +ch};--i:${i}">${'01234567890123456789'.split('').map((d) => `<span>${d}</span>`).join('')}</span></span>`
  : `<span class="sym">${ch}</span>`)).join('')}</span><span class="sr-only">${v}</span>`;

const legs = [
  { ph: 'lot', k: 'Pregătirea', h: camp.topics[0], p: camp.needs[2] },
  { ph: 'cones', k: 'Poziția', h: camp.topics[1], p: focus[1] },
  { ph: 'forest', k: 'Pantele', h: camp.topics[5], p: `${focus[3]} ${focus[4]}` },
  { ph: 'gs', k: 'Privirea', h: camp.topics[6], p: `${safe[0]} ${safe[1]} ${safe[2]}` },
  { ph: 'crew', k: 'Camaraderia', h: sum[1], p: safe[3] },
];

export function home() {
  const courses = order.map((s, i) => {
    const c = course[s];
    return `<li class="rc" data-reveal style="--tilt:${i % 2 ? 3 : -3}deg">
  <a href="${link(c.path)}">
    <figure>${pic(coursePic[s], { sizes: '(min-width: 1100px) 300px, (min-width: 700px) 50vw, 100vw' })}<span class="rc-n">${String(i + 1).padStart(2, '0')}</span></figure>
    <div class="rc-b"><h3>${esc(c.title.replace('RideX ', ''))}</h3>
    <p class="rc-d">${esc(c.duration)}</p>
    <dl><div><dt>Preț</dt><dd>${c.prices.map(esc).join('<br>')}</dd></div><div><dt>Calendar</dt><dd>${esc(when(c))}</dd></div>${c.location ? `<div><dt>Locație</dt><dd>${esc(c.location)}</dd></div>` : ''}</dl>
    <span class="rc-go">Vezi traseul ${arr}</span></div>
  </a></li>`;
  }).join('\n');

  const body = `
<section class="hero on-dark" aria-labelledby="h1">
  <div class="hero-ph" data-depth=".38">${pic('road', { eager: true, high: true, sizes: '100vw', cls: 'ph' })}</div>
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="hero-lines" data-depth=".16" aria-hidden="true"></div>
  <div class="hero-copy wrap" data-depth="-.12" data-fade>
    <p class="label">${esc(H.hero[0].title)} · ${esc(H.hero[0].subtitle)}</p>
    <h1 id="h1">${esc(headline)}</h1>
    <div class="actions"><a class="btn btn-primary" href="off-road-camp.html">Off-Road Camp ${arr}</a><a class="btn btn-ghost" href="#trasee">Alege traseul</a></div>
  </div>
  <p class="cue" aria-hidden="true"><span>Derulează și pornește</span><i></i></p>
</section>

<div class="ride">
<div class="trail" aria-hidden="true"><i class="trail-plan"></i><i class="trail-done"></i><i class="trail-dot"></i></div>

<section class="intro wrap" aria-labelledby="h-intro">
  ${pin}
  <h2 id="h-intro" class="label">Bine ai venit la RideX</h2>
  <p class="big" data-reveal>${esc(welcome)}</p>
  <dl class="stats" data-reveal>${H.stats.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${odo(s.value)}</dd></div>`).join('')}</dl>
</section>

<section class="story" id="ziua" aria-labelledby="h-story">
  <div class="story-head wrap">${pin}
    <p class="label">RideX Off-Road Camp</p>
    <h2 id="h-story">O zi pe traseu</h2>
    <p>${esc(sum[0])}</p>
  </div>
  <div class="story-body">
    <div class="stage" aria-hidden="true">${legs.map((l, i) => later(i, pic(l.ph, { deco: true, cls: `sc${i ? '' : ' on'}`, sizes: '100vw' }))).join('')}<div class="stage-shade"></div></div>
    <ol class="legs">${legs.map((l, i) => `
      <li class="leg" data-k="${esc(l.k)}"><figure class="leg-ph">${pic(l.ph, { sizes: '100vw' })}</figure>
        <div class="card" data-reveal><p class="label">Etapa ${String(i + 1).padStart(2, '0')} · ${esc(l.k)}</p><h3>${esc(l.h)}</h3><p>${esc(l.p)}</p></div></li>`).join('')}
    </ol>
    ${hud(legs.length, 'Etapa')}
  </div>
  <div class="wrap story-end"><a class="btn btn-primary" href="off-road-camp.html">Tot programul Off-Road Camp ${arr}</a></div>
</section>

<section class="routes" id="trasee" aria-labelledby="h-routes">
  <div class="wrap">${pin}
    <p class="label">Cursuri și tururi</p>
    <h2 id="h-routes">Alege traseul</h2>
    <ol class="rcs">${courses}</ol>
  </div>
</section>

<section class="why wrap" aria-labelledby="h-why">${pin}
  <h2 id="h-why" class="sr-only">De ce RideX</h2>
  <ol>${why.map((w, i) => `<li data-reveal><span class="km">${String(i + 1).padStart(2, '0')}</span><h3>${esc(w.t)}</h3><p>${esc(w.p)}</p></li>`).join('')}</ol>
  <ul class="badges" aria-label="Instructori certificați BMW Motorrad">${H.badges.map((b) => `<li>${pic({ file: b.src.replace('/media/', ''), alt: badgeAlt(b.src) })}</li>`).join('')}</ul>
</section>

<section class="faqs wrap" aria-labelledby="h-faq">${pin}
  <h2 id="h-faq">Întrebări frecvente</h2>
  ${faq(faqHome)}
</section>
</div>

${cta()}`;
  return page({ title: 'RideX · O zi pe traseu (A)', desc: welcome, body, here: '/' });
}
export const badgeAlt = (src) => 'BMW Motorrad ' + src.split('BMWMotorrad-')[1].replace('-white.png', '').split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

const cta = () => `<section class="cta on-dark" id="inscriere" aria-labelledby="h-cta">
  <div class="wrap">
    <p class="label">${esc(C.location)}</p>
    <h2 id="h-cta">${esc(C.title)}</h2>
    <ol class="cta-dates">${C.calendar.map((d) => (/^Level/.test(d) ? `<li class="lvl">${esc(d)}</li>` : `<li>${esc(d)}</li>`)).join('')}</ol>
    <p class="cta-p">${esc(C.prices[0])} · ${esc(C.places[0])} · ${esc(C.duration)}</p>
    <div class="actions"><a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a></div>
  </div>
</section>`;

/* ------------------------------------------------------------------ off-road camp */
// The winding route: stops alternate left / right; the path is drawn in a 100 x (n*100) box.
export function wiggle(n) {
  const pts = Array.from({ length: n }, (_, i) => [i % 2 ? 75 : 25, i * 100 + 50]);
  let d = `M${pts[0][0]} 0 L${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < n; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    d += ` C${x0} ${y0 + 55} ${x1} ${y1 - 55} ${x1} ${y1}`;
  }
  return { d: `${d} L${pts[n - 1][0]} ${n * 100}`, pts };
}

export function campPage() {
  const pin = ''; // the camp page has its own route (the lessons), so no page-long trail and no trail pins
  const n = camp.topics.length, w = wiggle(n);
  const svg = (cls) => `<svg class="${cls}" viewBox="0 0 100 ${n * 100}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="${w.d}" vector-effect="non-scaling-stroke"/></svg>`;
  const body = `
<section class="hero hero-camp on-dark" aria-labelledby="h1">
  <div class="hero-ph" data-depth=".38">${pic('ridge', { eager: true, high: true, sizes: '100vw', cls: 'ph' })}</div>
  <div class="hero-shade" aria-hidden="true"></div>
  <div class="hero-lines" data-depth=".16" aria-hidden="true"></div>
  <div class="hero-copy wrap" data-depth="-.12" data-fade>
    <p class="label">${esc(C.location)}</p>
    <h1 id="h1">${esc(C.title)}</h1>
    <p class="lead">${esc(sum[0])}</p>
    <div class="actions"><a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a><a class="btn btn-ghost" href="#calendar">Calendar</a></div>
  </div>
</section>

<div class="ride">

<section class="wrap trip-wrap" aria-label="Pe scurt">${pin}
  <dl class="trip" data-reveal>
    <div><dt>Durată</dt><dd>${esc(C.duration)}</dd></div>
    <div><dt>Preț</dt><dd>${esc(C.prices[0])}</dd></div>
    <div><dt>Locuri</dt><dd>${esc(C.places[0])}</dd></div>
    <div><dt>Locație</dt><dd>${esc(C.location)}</dd></div>
  </dl>
</section>

<section class="intro wrap" aria-labelledby="h-focus">${pin}
  <h2 id="h-focus" class="label">${esc(focus[0])}</h2>
  <p class="big" data-reveal>${esc(focus.slice(1).join(' '))}</p>
</section>

<section class="topics-sec" aria-labelledby="h-topics">
  <div class="wrap">${pin}
    <p class="label">Programul</p>
    <h2 id="h-topics">Despre ce vorbim?</h2>
  </div>
  <div class="topics wrap">
    <div class="tr" aria-hidden="true">${svg('tr-plan')}<div class="tr-mask"><div class="tr-in">${svg('tr-done')}</div></div>
      ${w.pts.map(([x], i) => `<i class="tr-stop" style="left:${x}%;top:${((i + 0.5) / n) * 100}%"></i>`).join('')}<i class="tr-rider"></i></div>
    <ol>${camp.topics.map((t, i) => `<li class="${i % 2 ? 'r' : 'l'}"><div data-reveal><span class="km">${String(i + 1).padStart(2, '0')}</span><h3>${esc(t)}</h3></div></li>`).join('')}</ol>
    ${hud(n, 'Lecția')}
  </div>
</section>

<section class="band on-dark" aria-labelledby="h-safe">
  <div class="band-ph" data-par=".18">${pic('summit', { sizes: '100vw', cls: 'ph' })}</div>
  <div class="band-shade" aria-hidden="true"></div>
  <blockquote class="wrap" data-reveal>
    <h2 id="h-safe">${esc(safe[0])}</h2>
    <p>${esc(safe.slice(1, 5).join(' '))}</p>
  </blockquote>
</section>

<section class="cal wrap" id="calendar" aria-labelledby="h-cal">${pin}
  <p class="label">${esc(C.places[0])} · ${esc(C.prices[0])}</p>
  <h2 id="h-cal">Calendar</h2>
  <div class="cal-route">
    <div class="cal-lvl" data-reveal><h3>Level 1</h3><ol>${C.dates.map((d) => `<li><span>${esc(d)}</span><small>${esc(C.location)}</small></li>`).join('')}</ol></div>
    <div class="cal-lvl soon" data-reveal><h3>Level 2</h3><ol><li><span>în curând</span></li></ol></div>
  </div>
  <ul class="notes">${camp.notes.slice(0, 2).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
</section>

<section class="needs wrap" aria-labelledby="h-needs">${pin}
  <h2 id="h-needs">Cerințe</h2>
  <ul class="checks">${camp.needs.filter((x) => !x.startsWith('Echipamentul')).map((x) => `<li data-reveal>${esc(x)}</li>`).join('')}</ul>
  <h3 class="label">Echipamentul trebuie să includă</h3>
  <ul class="gear">${camp.gear.map((g) => `<li data-reveal>${esc(g)}</li>`).join('')}</ul>
</section>

<section class="price wrap" aria-labelledby="h-price">${pin}
  <h2 id="h-price">Ce include prețul</h2>
  <div class="inout">
    <div data-reveal><h3 class="label">Include</h3><ul>${camp.includes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div data-reveal><h3 class="label">Nu include</h3><ul class="no">${camp.excludes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
  </div>
</section>

<section class="faqs wrap" aria-labelledby="h-faq">${pin}
  <h2 id="h-faq">Întrebări frecvente</h2>
  ${faq(faqCamp)}
</section>
</div>

${cta()}`;
  return page({ title: 'RideX Off-Road Camp · O zi pe traseu (A)', desc: C.summary, body, here: '/off-road-camp/' });
}
