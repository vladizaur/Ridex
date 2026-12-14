// The page frame every look shares: head, top bar, footer, FAQ, and the photo tag.
import { size, photo, site, course } from './data.mjs';

export const M = '../../../public/media/';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Only home and Off-Road Camp are built as prototypes; every other link keeps the real site path.
export const link = (p) => (p === '/' ? 'index.html' : p === '/off-road-camp/' ? 'off-road-camp.html' : p);

// <img> with its true size; srcset when the media folder has smaller copies of the same photo.
export function pic(key, { cls = '', sizes = '100vw', eager = false, high = false, alt, deco = false } = {}) {
  const p = typeof key === 'string' ? photo[key] : key;
  const { w, h } = size(p.file);
  const set = p.set ? ` srcset="${p.set.map((f) => `${M}${f} ${size(f).w}w`).join(', ')}" sizes="${sizes}"` : '';
  const a = deco ? '' : esc(alt ?? p.alt);
  return `<img${cls ? ` class="${cls}"` : ''} src="${M}${p.file}"${set} width="${w}" height="${h}" alt="${a}"${
    eager ? '' : ' loading="lazy"'} decoding="async"${high ? ' fetchpriority="high"' : ''}${deco ? ' aria-hidden="true"' : ''}>`;
}

const fonts = 'https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900&family=Source+Serif+4:opsz,wght@8..60,300..900&display=swap';

const nav = [
  ['Off-Road Camp', '/off-road-camp/'],
  ['Cornering', '/cornering-experience/'],
  ['Classic Tour', '/classic-tour/'],
  ['Transylvania Tour', '/ridex-transylvania-tour/'],
  ['Știri', '/news/'],
  ['Contact', '/contact/'],
];
const social = (u) => (/facebook/.test(u) ? 'Facebook' : /instagram/.test(u) ? 'Instagram' : 'YouTube');

export function page({ title, desc, body, here, preload = '', bodyClass = '' }) {
  const camp = course['off-road-camp'];
  const items = nav.map(([l, p]) => `<li><a href="${link(p)}"${p === here ? ' aria-current="page"' : ''}>${l}</a></li>`).join('');
  return `<!doctype html>
<html lang="ro">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex">
<script>(function(d){d.classList.add('js');if(matchMedia('(prefers-reduced-motion: no-preference)').matches)d.classList.add('motion')})(document.documentElement)</script>
<link rel="icon" href="${M}${site.icons[0].replace('/media/', '')}" type="image/png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="${fonts}" onload="this.onload=null;this.rel='stylesheet'">
<noscript><link rel="stylesheet" href="${fonts}"></noscript>
${preload}<link rel="stylesheet" href="../shared/base.css">
<link rel="stylesheet" href="style.css">
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<a class="skip" href="#main">Sari la conținut</a>
<header class="top">
  <a class="brand" href="index.html" aria-label="RideX, acasă">${pic('logo', { eager: true, alt: 'RideX' })}</a>
  <nav class="nav" aria-label="Principal"><ul>${items}</ul><a class="btn btn-primary" href="${camp.signupPage}">Înscrie-te</a></nav>
  <details class="menu"><summary><i aria-hidden="true"></i>Meniu</summary><ul>${items}<li><a href="${camp.signupPage}">Înscrie-te</a></li></ul></details>
</header>
<main id="main">
${body}
</main>
<footer class="foot on-dark">
  <div class="row">
    ${pic('logo', { alt: 'RideX' })}
    <nav aria-label="Social">${site.social.map((u) => `<a href="${u}">${social(u)}</a>`).join('')}<a href="mailto:office@ridex.ro">office@ridex.ro</a></nav>
  </div>
  <small>${esc(site.company.contactPageText[3])} CUI: ${site.company.cui} · Nr. Reg.: ${site.company.registry}</small>
</footer>
<script src="../shared/ride.js" defer></script>
<script src="main.js" defer></script>
</body>
</html>
`;
}

export const faq = (list) => `<div class="faq">${list.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>`;

// The arrow inside buttons (moves a few px on hover when motion is allowed).
export const arr = '<span class="arr" aria-hidden="true">→</span>';
