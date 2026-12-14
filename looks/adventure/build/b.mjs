// Direction B, "Alege terenul": bright and hands-on. You pick the terrain and the scene changes,
// two questions find your course, course cards lean as you swipe them, and on the camp page you
// tick the five requirements and watch the tank fill. Same words and photos as look A: content/ and public/media/.
import { course, camp, why, headline, home as H, faqHome, faqCamp, photo, size } from './data.mjs';
import { page, pic, esc, link, faq, arr, M } from './shared.mjs';
import { when, badgeAlt } from './a.mjs';

const C = course['off-road-camp'], CE = course['cornering-experience'], CT = course['classic-tour'], TT = course['ridex-transylvania-tour'];
const sent = (t) => t.match(/[^.!?]+[.!?]+/g).map((s) => s.trim());
const first = (c) => sent(c.summary)[0];
const short = (c) => c.title.replace('RideX ', '');
const n2 = (i) => String(i).padStart(2, '0');
const places = (c) => c.places[0].replace(/^MAX/, 'max');
// Card photos wait for the card row to come near the screen (see b/main.js), so they never share the line with the hero.
const later = (html) => html.replace(' src="', ' data-src="').replace(' srcset="', ' data-srcset="');

const facts = (c, cls = 'facts') => `<dl class="${cls}">
  <div><dt>Durată</dt><dd>${esc(c.duration)}</dd></div>
  <div><dt>Preț</dt><dd>${c.prices.map(esc).join('<br>')}</dd></div>
  <div><dt>Locuri</dt><dd>${esc(places(c))}</dd></div>
  <div><dt>Calendar</dt><dd>${esc(when(c))}</dd></div>${c.location ? `
  <div><dt>Locație</dt><dd>${esc(c.location)}</dd></div>` : ''}
</dl>`;

/* ------------------------------------------------------------------ home */
// The scene photos. The first one is the page's main image; the other two load after the page has loaded.
const img = (key, i) => {
  const p = photo[key], { w, h } = size(p.file);
  const set = p.set ? ` data-srcset="${p.set.map((f) => `${M}${f} ${size(f).w}w`).join(', ')}" sizes="100vw"` : '';
  return `<img class="sc" data-t="${i}" data-src="${M}${p.file}"${set} width="${w}" height="${h}" alt="" decoding="async">`;
};
// Off-road on a phone shows the forest ride (lighter file); from 700px the wide ridge photo.
const offroad = (() => {
  const r = photo.ridge, g = photo.gs, rs = size(r.file), gs = size(g.file);
  return `<picture class="sc on" data-t="0"><source media="(min-width: 700px)" srcset="${M}${r.file}" width="${rs.w}" height="${rs.h}"><img src="${M}${g.file}" width="${gs.w}" height="${gs.h}" alt="" fetchpriority="high" decoding="async"></picture>`;
})();

const terrains = [
  { name: 'Off-road', panel: `<p class="label">Off-road · ${esc(C.location)}</p>
    <h2>${esc(C.title)}</h2><p class="tp-p">${esc(first(C))}</p>${facts(C)}
    <div class="actions"><a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a><a class="btn btn-ghost" href="off-road-camp.html">Vezi cursul</a></div>` },
  { name: 'Circuit', panel: `<p class="label">Circuit · ${esc(CE.location)}</p>
    <h2>${esc(CE.title)}</h2><p class="tp-p">${esc(first(CE))}</p>${facts(CE)}
    <div class="actions"><a class="btn btn-primary" href="${CE.signupPage}">Înscrie-te ${arr}</a><a class="btn btn-ghost" href="${link(CE.path)}">Vezi cursul</a></div>` },
  { name: 'Tur', panel: `<p class="label">Tururi · mai multe zile</p>
    <h2>Classic Tour și Transylvania Tour</h2>
    <ul class="tp-tours">${[CT, TT].map((c) => `<li><a href="${link(c.path)}"><b>${esc(short(c))}</b><span>${esc(c.duration)}</span><span>${c.prices.map(esc).join(' · ')}</span><span>${esc(when(c))}</span>${arr}</a></li>`).join('')}</ul>` },
];

const order = [C, CE, CT, TT];
const coursePic = { 'off-road-camp': 'briefing', 'cornering-experience': 'pit', 'classic-tour': 'summit', 'ridex-transylvania-tour': 'ridge' };

// "Ce curs ți se potrivește?" works with CSS alone (radio buttons + :has); JS adds nothing here.
const result = (id, c, note = '') => `<article class="res" id="r-${id}">
  <figure>${pic(coursePic[c.slug], { sizes: '(min-width: 900px) 420px, 100vw' })}</figure>
  <div class="res-b"><p class="label">Ți se potrivește</p><h3>${esc(c.title)}</h3><p>${esc(c.summary.split(' Pentru a parcurge')[0])}</p>${facts(c)}${note}
  <div class="actions"><a class="btn btn-primary" href="${c.signupPage}">Înscrie-te ${arr}</a><a class="btn btn-ghost" href="${link(c.path)}">Vezi cursul</a></div></div>
</article>`;
const ttNote = `<p class="res-note">${esc(TT.summary.slice(TT.summary.indexOf('Pentru a parcurge')).trim().replace(/\s+\.$/, '.'))} <a href="off-road-camp.html">Vezi Off-Road Camp</a></p>`;
const opt = (q, v, t) => `<label class="opt"><input type="radio" name="${q}" id="${q}-${v}" value="${v}"><span>${t}</span></label>`;

export function home() {
  const cards = order.map((c, i) => `<li class="tc"><a href="${link(c.path)}">
    <figure>${later(pic(coursePic[c.slug], { sizes: '(min-width: 900px) 300px, 78vw' }))}<span class="tc-n">${n2(i + 1)}</span></figure>
    <div class="tc-b"><h3>${esc(short(c))}</h3><p>${esc(c.duration)}</p><p class="tc-pr">${esc(c.prices[0])}</p><p class="tc-d">${esc(when(c))}</p><span class="tc-go">Vezi ${arr}</span></div>
  </a></li>`).join('');

  const body = `
<section class="scene" aria-labelledby="h1">
  <div class="sc-top on-dark">
    <div class="sc-ph" aria-hidden="true">${offroad}${img('lean', 1)}${img('road', 2)}</div>
    <div class="sc-lines" aria-hidden="true"></div>
    <div class="sc-shade" aria-hidden="true"></div>
    <div class="sc-copy wrap">
      <p class="label">${esc(H.hero[0].title)} · ${esc(H.hero[0].subtitle)}</p>
      <h1 id="h1">${esc(headline)}</h1>
      <div class="sw" role="group" aria-labelledby="sw-l">
        <p class="sw-l" id="sw-l">Alege terenul</p>
        <div class="sw-b">${terrains.map((t, i) => `<button type="button" data-t="${i}" aria-pressed="${i ? 'false' : 'true'}" aria-controls="tp-${i}"><small>${n2(i + 1)}</small>${t.name}</button>`).join('')}<i class="sw-ind" aria-hidden="true"></i></div>
      </div>
    </div>
  </div>
  <div class="tps wrap">${terrains.map((t, i) => `<article class="tp${i ? '' : ' on'}" id="tp-${i}" data-t="${i}">${t.panel}</article>`).join('')}</div>
</section>

<section class="pick" id="potrivit" aria-labelledby="h-pick">
  <div class="wrap">
    <p class="label">Două întrebări</p>
    <h2 id="h-pick">Ce curs ți se potrivește?</h2>
    <div class="pick-in">
      <div class="qs">
        <fieldset class="q q1"><legend><span>01</span>Unde vrei să mergi cu motocicleta?</legend>
          ${opt('q1', 'teren', 'În off-road, pe teren')}${opt('q1', 'circuit', 'Pe circuit, să virez mai bine')}${opt('q1', 'drum', 'La drum lung, mai multe zile')}
        </fieldset>
        <fieldset class="q q2"><legend><span>02</span>Cât off-road vrei pe traseu?</legend>
          ${opt('q2', 'tt', 'Peste 50%, am o motocicletă Adventure')}${opt('q2', 'ct', 'Relaxat, peisaje în ritmul meu')}
        </fieldset>
      </div>
      <div class="rs" aria-live="polite">
        <p class="hint hint-1">Alege un răspuns și îți arătăm cursul.</p>
        <p class="hint hint-2">Încă o întrebare.</p>
        ${result('teren', C)}${result('circuit', CE)}${result('tt', TT, ttNote)}${result('ct', CT)}
      </div>
    </div>
  </div>
</section>

<section class="row-s" id="trasee" aria-labelledby="h-tc">
  <div class="wrap row-h"><div><p class="label">Cursuri și tururi</p><h2 id="h-tc">Toate traseele</h2></div><p class="row-c" aria-hidden="true"><b>01</b> / ${n2(order.length)}</p></div>
  <ol class="tcs lean" aria-label="Cursuri și tururi">${cards}</ol>
  <div class="wrap"><i class="row-bar" aria-hidden="true"><b></b></i></div>
</section>

<section class="nums" aria-labelledby="h-nums">
  <div class="wrap">
    <h2 id="h-nums" class="sr-only">RideX în cifre</h2>
    <dl class="stats">${H.stats.map((s) => `<div data-reveal><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join('')}</dl>
    <ol class="why">${why.map((w, i) => `<li data-reveal><span>${n2(i + 1)}</span><h3>${esc(w.t)}</h3><p>${esc(w.p)}</p></li>`).join('')}</ol>
    <ul class="badges" aria-label="Instructori certificați BMW Motorrad">${H.badges.map((b) => `<li>${pic({ file: b.src.replace('/media/', ''), alt: badgeAlt(b.src) })}</li>`).join('')}</ul>
  </div>
</section>

<section class="faqs wrap" aria-labelledby="h-faq">
  <h2 id="h-faq">Întrebări frecvente</h2>
  ${faq(faqHome)}
</section>
${cta()}`;
  return page({ title: 'RideX · Alege terenul (B)', desc: first(C), body, here: '/', bodyClass: 'b' });
}

const cta = () => `<section class="cta on-dark" id="inscriere" aria-labelledby="h-cta">
  <div class="wrap">
    <p class="label">${esc(C.location)}</p>
    <h2 id="h-cta">${esc(C.title)}</h2>
    <p class="cta-p">${esc(C.prices[0])} · ${esc(places(C))} · ${esc(C.duration)}</p>
    <ul class="cta-d">${C.dates.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    <div class="actions"><a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a></div>
  </div>
</section>`;

/* ------------------------------------------------------------------ off-road camp */
const levels = (() => { // ["Level 1", dates..., "Level 2", "în curând"] -> [{name, items}]
  const out = [];
  for (const x of C.calendar) /^Level/.test(x) ? out.push({ name: x, items: [] }) : out.at(-1).items.push(x);
  return out;
})();
const focus = sent(camp.focus), safe = sent(camp.safety);

export function campPage() {
  const body = `
<section class="scene chero" aria-labelledby="h1">
  <div class="sc-top on-dark">
    <div class="sc-ph" aria-hidden="true">${pic('crew', { eager: true, high: true, deco: true, cls: 'sc on', sizes: '100vw' })}</div>
    <div class="sc-lines" aria-hidden="true"></div>
    <div class="sc-shade" aria-hidden="true"></div>
    <div class="sc-copy wrap">
      <p class="label">${esc(C.location)}</p>
      <h1 id="h1">${esc(C.title)}</h1>
      <p class="lead">${esc(C.summary)}</p>
    </div>
  </div>
  <div class="tps wrap">
    <div class="tp on">
      <fieldset class="lvl"><legend class="sw-l">Alege nivelul</legend>
        <div class="seg">${levels.map((l, i) => `<input type="radio" name="lvl" id="lvl${i + 1}"${i ? '' : ' checked'}><label for="lvl${i + 1}">${esc(l.name)}</label>`).join('')}<i class="sw-ind" aria-hidden="true"></i></div>
      </fieldset>
      ${levels.map((l, i) => `<div class="lvl-p lvl-p${i + 1}"><ul class="dates">${l.items.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>`).join('')}
      ${facts(C)}
      <div class="actions"><a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a><a class="btn btn-ghost" href="#gata">Ești gata?</a></div>
    </div>
  </div>
</section>

<section class="accent wrap" aria-labelledby="h-acc">
  <p class="label">${esc(focus[0])}</p>
  <h2 id="h-acc">${esc(focus[1])}</h2>
  <p class="big" data-reveal>${esc(focus[2])}</p>
  <p class="shout" data-reveal>${esc(focus[3])} <span>${esc(focus[4])}</span></p>
</section>

<section class="row-s" id="lectii" aria-labelledby="h-les">
  <div class="wrap row-h"><div><p class="label">Despre ce vorbim?</p><h2 id="h-les">${camp.topics.length} lecții, pe teren</h2></div>
    <div class="row-nav"><p class="row-c" aria-hidden="true"><b>01</b> / ${n2(camp.topics.length)}</p><button type="button" class="prev" aria-label="Lecția anterioară">←</button><button type="button" class="next" aria-label="Lecția următoare">→</button></div></div>
  <ol class="les lean" tabindex="0" aria-label="Lecțiile cursului">${camp.topics.map((t, i) => `<li class="lc lc-${i % 3}"><span class="lc-n">${n2(i + 1)}</span><p>${esc(t)}</p></li>`).join('')}</ol>
  <div class="wrap"><i class="row-bar" aria-hidden="true"><b></b></i></div>
</section>

<section class="ready" id="gata" aria-labelledby="h-ready">
  <div class="wrap ready-in">
    <div>
      <p class="label">Cerințe</p>
      <h2 id="h-ready">Ești gata de teren?</h2>
      <p class="ready-p">Bifează ce ai. Rezervorul se umple.</p>
      <div class="tank" aria-hidden="true"><span class="tank-g"><i class="tank-f"></i></span><span class="tank-n"><b>0</b>/${camp.needs.length}</span></div>
    </div>
    <div>
      <ul class="needs">${camp.needs.map((n, i) => `<li><label><input type="checkbox" id="need-${i}"><span>${esc(n)}</span></label></li>`).join('')}</ul>
      <div class="ready-live" aria-live="polite"><div class="ready-ok"><p class="ready-msg"><b>Totul bifat.</b> Mai rămâne înscrierea: ${esc(C.dates.join(' sau '))}, ${esc(C.location)}.</p><a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a></div></div>
    </div>
  </div>
</section>

<section class="band on-dark" aria-labelledby="h-safe">
  <div class="band-ph" aria-hidden="true">${pic('summit', { deco: true, sizes: '100vw' })}</div>
  <div class="band-in wrap">
    <h2 id="h-safe">${esc(safe[0])}</h2>
    <ul>${safe.slice(1).map((s) => `<li data-reveal>${esc(s)}</li>`).join('')}</ul>
  </div>
</section>

<section class="price wrap" aria-labelledby="h-price">
  <p class="label">${esc(C.prices[0])} · ${esc(places(C))}</p>
  <h2 id="h-price">Ce plătești, ce primești</h2>
  <div class="price-in">
    <div data-reveal><h3>Prețul include</h3><ul class="yes">${camp.includes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <div data-reveal><h3>Prețul nu include</h3><ul class="no">${camp.excludes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
  </div>
  <ul class="notes">${camp.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
</section>

<section class="faqs wrap" aria-labelledby="h-faq">
  <h2 id="h-faq">Întrebări frecvente</h2>
  ${faq(faqCamp)}
</section>
${cta()}`;
  return page({ title: 'RideX Off-Road Camp · Alege terenul (B)', desc: C.summary, body, here: '/off-road-camp/', bodyClass: 'b' });
}
