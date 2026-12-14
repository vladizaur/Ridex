// Direction C, "Motoadrenalină": dark and fast. How fast you scroll is the throttle: a rev bar and a
// gear number at the bottom of the screen follow your speed, the headline leans into it, the edges
// of the screen close in like tunnel vision, and an engine sound (synthesized in the browser, off until
// you turn it on) revs with it. On the camp page the nine lessons ride past sideways while you scroll down.
// Same words and photos as look A: content/ and public/media/.
import { course, camp, why, headline, home as H, faqHome, faqCamp, videos, site } from './data.mjs';
import { page, pic, esc, link, faq, arr } from './shared.mjs';
import { when, badgeAlt } from './a.mjs';

const C = course['off-road-camp'], CE = course['cornering-experience'], CT = course['classic-tour'], TT = course['ridex-transylvania-tour'];
const sent = (t) => t.match(/[^.!?]+[.!?]+/g).map((s) => s.trim());
const first = (c) => sent(c.summary)[0];
const short = (c) => c.title.replace('RideX ', '');
const n2 = (i) => String(i).padStart(2, '0');
const places = (c) => c.places[0].replace(/^MAX/, 'max');
const focus = sent(camp.focus), safe = sent(camp.safety);

// The dashboard: rev bar and gear (decoration, only with motion) and the engine sound switch.
const dash = `<div class="dash">
  <div class="tach" aria-hidden="true"><span class="tach-g">N</span><span class="tach-bar"><i class="tach-f"></i></span><span class="tach-k">turație</span></div>
  <button type="button" class="snd" aria-pressed="false"><i class="snd-i" aria-hidden="true"></i><span>Sunet motor</span><small>sintetizat</small></button>
</div>
<i class="tunnel" aria-hidden="true"></i>`;

// A line of text that runs sideways as you scroll; screen readers and reduced motion get it once.
const strip = (text, cls = '') => `<div class="mq${cls ? ` ${cls}` : ''}"><p class="mq-t"><span>${esc(text)}</span>${
  `<span aria-hidden="true">${esc(text)}</span>`.repeat(3)}</p></div>`;

const hero = ({ key, label, h1, lead, actions, cls = '' }) => `<section class="hero on-dark${cls ? ` ${cls}` : ''}" aria-labelledby="h1">
  <div class="hero-ph" aria-hidden="true">${pic(key, { eager: true, high: true, deco: true, cls: 'hero-img', sizes: '100vw' })}</div>
  <i class="hero-shade" aria-hidden="true"></i>
  <div class="hero-in wrap">
    <p class="label">${label}</p>
    <h1 id="h1">${h1}</h1>
    ${lead}
    <div class="actions">${actions}</div>
  </div>
  <p class="hero-go" aria-hidden="true"><span>Dă gaz</span><i></i></p>
</section>`;

// The headline split into two lines that lean separately.
const lines = (t) => { const i = t.indexOf(',') + 1; return `<span class="ln">${esc(t.slice(0, i))}</span> <span class="ln ln-2">${esc(t.slice(i).trim())}</span>`; };

/* ------------------------------------------------------------------ home */
const rides = [
  { c: C, key: 'cones', href: 'off-road-camp.html' },
  { c: CE, key: 'lean' },
  { c: CT, key: 'summit' },
  { c: TT, key: 'ridge' },
];
const ride = ({ c, key, href }, i) => `<li class="rc">
  <a href="${href ?? link(c.path)}">
    <span class="rc-ph" aria-hidden="true">${pic(key, { deco: true, sizes: '(min-width: 1000px) 25vw, 80vw' })}</span>
    <span class="rc-n" aria-hidden="true">${n2(i + 1)}</span>
    <span class="rc-b">
      <span class="rc-k">${esc(c.duration)}</span>
      <span class="rc-t">${esc(short(c))}</span>
      <span class="rc-p">${esc(c.prices[0])} · ${esc(when(c))}</span>
      <span class="rc-go">Vezi cursul ${arr}</span>
    </span>
  </a>
</li>`;

// The 14 videos of the real site, in two series. Only titles, lengths and links: no thumbnails.
const ep = (v) => {
  const series = /Off-Road/.test(v.title) ? 'Off-Road Training' : 'Street Experience';
  const n = +v.title.match(/pisodul (\d+)/)[1];
  const name = v.title.split(' - ')[1] ?? `Episodul ${n}`;
  return { series, n, name, ...v };
};
const eps = videos.map(ep);
const secs = (d) => d.split(':').reduce((a, x) => a * 60 + +x, 0);
const total = (list) => { const m = Math.round(list.reduce((a, v) => a + secs(v.duration), 0) / 60); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const series = ['Off-Road Training', 'Street Experience'].map((s) => ({ s, list: eps.filter((e) => e.series === s) }));
const yt = site.social.find((u) => /youtube/.test(u));

export function home() {
  const body = `
${hero({
    key: 'road',
    label: `${esc(site.name)} · ${esc(site.description)}`,
    h1: lines(headline),
    lead: `<p class="lead">${esc(H.hero[0].title)}: ${esc(H.hero[0].subtitle)}.</p>`,
    actions: `<a class="btn btn-primary" href="#curse">Alege cursa ${arr}</a><a class="btn btn-ghost" href="off-road-camp.html">${esc(short(C))}</a>`,
  })}

${strip(`${focus[3]} ${focus[4]}`)}

<section class="dial wrap" aria-labelledby="h-dial">
  <h2 id="h-dial" class="sr-only">RideX în cifre</h2>
  <ul class="dial-l">${H.stats.map((s) => `<li data-reveal><b>${esc(s.value)}</b><span>${esc(s.label)}</span></li>`).join('')}</ul>
</section>

<section class="rides" id="curse" aria-labelledby="h-rides">
  <div class="wrap rides-h">
    <p class="label">${esc(H.hero[1].title)} · ${esc(H.hero[2].title)}</p>
    <h2 id="h-rides">Alege-ți cursa</h2>
  </div>
  <ol class="rides-l" aria-label="Cursuri și tururi">${rides.map(ride).join('')}</ol>
</section>

<section class="eps-s wrap" aria-labelledby="h-eps">
  <div class="eps-h">
    <p class="label">${esc(H.hero[3].title)} · ${esc(H.hero[3].subtitle)}</p>
    <h2 id="h-eps">${videos.length} episoade, ${total(videos)} pe YouTube</h2>
  </div>
  <div class="eps-in">${series.map(({ s, list }) => `
    <div class="eps-g">
      <h3>${esc(s)} <span>${list.length} episoade · ${total(list)}</span></h3>
      <ol class="eps">${list.map((e) => `<li data-reveal><a href="${e.url}"><span class="ep-n" aria-hidden="true">${n2(e.n)}</span><span class="ep-t"><span class="sr-only">${esc(s)}, episodul ${e.n}: </span>${esc(e.name)}<span class="sr-only"> (YouTube)</span></span><span class="ep-d">${esc(e.duration)}</span></a></li>`).join('')}</ol>
    </div>`).join('')}
  </div>
  <p class="eps-more"><a class="btn btn-ghost" href="${yt}">Canalul de YouTube ${arr}</a></p>
</section>

<section class="why-s" aria-labelledby="h-why">
  <div class="wrap">
    <p class="label">De ce RideX</p>
    <h2 id="h-why">Experiență. Calificare. Siguranță.</h2>
    <ol class="why">${why.map((w, i) => `<li data-reveal><span aria-hidden="true">${n2(i + 1)}</span><h3>${esc(w.t)}</h3><p>${esc(w.p)}</p></li>`).join('')}</ol>
    <ul class="badges" aria-label="Instructori certificați BMW Motorrad">${H.badges.map((b) => `<li>${pic({ file: b.src.replace('/media/', ''), alt: badgeAlt(b.src) })}</li>`).join('')}</ul>
  </div>
</section>

<section class="faqs wrap" aria-labelledby="h-faq">
  <h2 id="h-faq">Întrebări frecvente</h2>
  ${faq(faqHome)}
</section>
${cta()}
${dash}`;
  return page({ title: 'RideX · Motoadrenalină (C)', desc: first(C), body, here: '/', bodyClass: 'c on-dark' });
}

const cta = () => `<section class="cta" id="inscriere" aria-labelledby="h-cta">
  <div class="wrap">
    <p class="label">${esc(C.location)} · ${esc(C.dates.join(' · '))}</p>
    <h2 id="h-cta">${esc(C.title)}</h2>
    <p class="cta-p">${esc(C.prices[0])} · ${esc(places(C))} · ${esc(C.duration)}</p>
    <div class="actions"><a class="btn btn-dark" href="${C.signupPage}">Înscrie-te ${arr}</a></div>
  </div>
</section>`;

/* ------------------------------------------------------------------ off-road camp */
const levels = (() => { // ["Level 1", dates..., "Level 2", "în curând"] -> [{name, items}]
  const out = [];
  for (const x of C.calendar) /^Level/.test(x) ? out.push({ name: x, items: [] }) : out.at(-1).items.push(x);
  return out;
})();

export function campPage() {
  const body = `
${hero({
    key: 'crew',
    cls: 'hero-camp',
    label: esc(C.location),
    h1: `<span class="ln">${esc(short(C))}</span>`,
    lead: `<p class="lead">${esc(first(C))}</p>
    <ul class="spec"><li><b>${esc(C.duration)}</b></li><li><b>${esc(C.prices[0])}</b></li><li><b>${esc(places(C))}</b></li></ul>`,
    actions: `<a class="btn btn-primary" href="${C.signupPage}">Înscrie-te ${arr}</a><a class="btn btn-ghost" href="#lectii">Cele ${camp.topics.length} lecții</a>`,
  })}

<section class="grid-s wrap" aria-labelledby="h-grid">
  <p class="label">Calendar</p>
  <h2 id="h-grid">Pe grila de start</h2>
  <ol class="grid">${levels.map((l, i) => `<li data-reveal><span class="grid-n" aria-hidden="true">${n2(i + 1)}</span><h3>${esc(l.name)}</h3><ul>${l.items.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></li>`).join('')}</ol>
  <p class="grid-p">${esc(C.summary)}</p>
</section>

<section class="track" id="lectii" style="--n: ${camp.topics.length}" aria-labelledby="h-les">
  <i class="track-sp" aria-hidden="true"></i>
  <div class="track-st">
    <div class="wrap track-h">
      <div><p class="label">Despre ce vorbim?</p><h2 id="h-les">${camp.topics.length} lecții, pe teren</h2></div>
      <p class="track-c" aria-hidden="true"><b>01</b> / ${n2(camp.topics.length)}</p>
    </div>
    <ol class="track-l" tabindex="0" aria-label="Lecțiile cursului">${camp.topics.map((t, i) => `<li class="tk"><span class="tk-n" aria-hidden="true">${n2(i + 1)}</span><p>${esc(t)}</p></li>`).join('')}</ol>
    <div class="wrap"><i class="track-bar" aria-hidden="true"><b></b></i></div>
  </div>
</section>

<section class="push wrap" aria-labelledby="h-push">
  <p class="label">${esc(focus[0])}</p>
  <h2 id="h-push">${esc(focus[1])}</h2>
  <p class="push-p" data-reveal>${esc(focus[2])}</p>
</section>
${strip(`${focus[3]} ${focus[4]}`, 'mq-red')}

<section class="kit wrap" aria-labelledby="h-kit">
  <p class="label">Cerințe</p>
  <h2 id="h-kit">Înainte să pornești</h2>
  <ol class="kit-l">${camp.needs.map((n, i) => `<li data-reveal><span aria-hidden="true">${n2(i + 1)}</span><p>${esc(n)}</p></li>`).join('')}</ol>
  <h3 class="kit-g-h">Echipamentul</h3>
  <ul class="kit-g">${camp.gear.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
</section>

<section class="safe on-dark" aria-labelledby="h-safe">
  <div class="safe-ph" aria-hidden="true">${pic('summit', { deco: true, sizes: '100vw' })}</div>
  <div class="safe-in wrap">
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
${cta()}
${dash}`;
  return page({ title: 'RideX Off-Road Camp · Motoadrenalină (C)', desc: C.summary, body, here: '/off-road-camp/', bodyClass: 'c on-dark' });
}
