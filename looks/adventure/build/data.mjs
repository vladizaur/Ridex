// Every word and photo the prototypes show comes from here: content/ and public/media/, read as they are.
// Nothing is typed in by hand except short interface words (button labels, section names).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const ROOT = new URL('../../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const json = (p) => JSON.parse(read(p));

const list = json('content/data/courses.json');
export const course = Object.fromEntries(list.map((c) => [c.slug, c]));
export const home = json('content/data/home.json');
export const faqCamp = json('content/faq/off-road-camp.json');
export const faqHome = json('content/faq/home.json');
export const videos = json('content/data/videos.json')[0].videos;
export const site = json('content/data/site.json');

/* ---- content/pages/off-road-camp.md: the lists and paragraphs of the course page ---- */
const md = read('content/pages/off-road-camp.md').split('\n');
const at = (start) => md.findIndex((l) => l.trim().startsWith(start));
function bullets(start) {
  const out = [];
  for (let i = at(start) + 1; i < md.length; i++) {
    const l = md[i].trim();
    if (!l) continue;
    if (!l.startsWith('- ')) { if (out.length) break; else continue; }
    out.push(l.slice(2).trim());
  }
  return out;
}
const line = (start) => md[at(start)].trim();
const trimEnd = (s) => s.replace(/[;.]$/, '');

export const camp = {
  topics: bullets('Despre ce vorbim?').map(trimEnd),
  needs: bullets('#### Cerințe'),
  includes: bullets('Prețul de participare include:').map(trimEnd),
  excludes: bullets('Prețul de participare nu include:').map(trimEnd),
  notes: bullets('ÎNSCRIE-TE'),
  focus: line('Pe ce punem accent?'),
  safety: line('Siguranța este cuvântul cheie'),
  gear: 'cizme, pantaloni cu protecții pentru genunchi, geacă cu protecții pentru coate, umeri și spate, mănuși, cască'
    .split(', '),
};
// The gear list is one bullet in the page; check it is still word for word what the page says.
if (!camp.needs.some((n) => n.includes(camp.gear.join(', ')))) throw new Error('gear list in off-road-camp.md changed');

/* ---- content/pages/home.md: the welcome text and the three "why" blocks ---- */
const hm = read('content/pages/home.md').split('\n');
const after = (head) => {
  const i = hm.findIndex((l) => l.trim() === head);
  for (let j = i + 1; j < hm.length; j++) if (hm[j].trim()) return hm[j].trim();
  throw new Error(`no text after ${head}`);
};
export const why = ['Experiență. Calificare. Siguranță', 'Pentru toate nivelurile', 'Comunitatea RideX']
  .map((t) => ({ t, p: after(`### ${t}`) }));
export const welcome = after('## Bine ai venit la RideX');
export const headline = 'Cu cât ești mai bun în șa, cu atât te bucuri mai mult de drum.'; // H1 of look A (src/pages/index.astro)

/* ---- photos: real files in public/media, with their true pixel size ---- */
const MEDIA = new URL('public/media/', ROOT);
const sizeCache = new Map();
export function size(file) {
  if (!sizeCache.has(file)) {
    const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', new URL(file, MEDIA).pathname], { encoding: 'utf8' });
    const w = +out.match(/pixelWidth: (\d+)/)[1], h = +out.match(/pixelHeight: (\d+)/)[1];
    sizeCache.set(file, { w, h });
  }
  return sizeCache.get(file);
}
// What each photo shows, said plainly (alt text). Only photos that are in public/media.
export const photo = {
  road: { file: '2025/03/px-2965341.jpg', alt: 'Motociclist pe un drum de munte, cu piscuri în fundal',
    set: ['2025/03/px-2965341-696x464.jpg', '2025/03/px-2965341-1068x712.jpg', '2025/03/px-2965341.jpg'] },
  ridge: { file: '2025/04/0e127ec4-4c6d-4b72-9097-e7adde5ab50a.jpeg', alt: 'Motociclist pe un drum de pământ deasupra văii' },
  forest: { file: '2025/04/8fd7efd4-677e-4e32-aff9-cc2a5a5d3cfa.jpeg', alt: 'Motociclist pe un drum forestier' },
  briefing: { file: '2025/04/offroad-camp-head1.jpg', alt: 'Cursanți RideX Off-Road Camp la briefing, în câmp' },
  cones: { file: '2025/01/DSC_5694.jpg', alt: 'Cursant pe motocicletă printre conuri, pe teren de pământ' },
  gs: { file: '2025/01/img21.jpeg', alt: 'Motociclist pe o motocicletă adventure, în pădure' },
  summit: { file: '2025/03/img11.jpeg', alt: 'Motociclist lângă motocicletă, pe vârf de munte, deasupra norilor' },
  crew: { file: '2025/03/amtr-rr-1-scaled.jpg', alt: 'Motocicliști și motociclete adventure într-o pauză pe câmp',
    set: ['2025/03/amtr-rr-1-696x379.jpg', '2025/03/amtr-rr-1-1024x558.jpg', '2025/03/amtr-rr-1-scaled.jpg'] },
  lean: { file: '2025/03/cornering-6924501.jpg', alt: 'Motociclist înclinat într-un viraj' },
  pit: { file: '2025/04/cornering-head2.jpg', alt: 'Motociclete pe circuit, la boxe' },
  lot: { file: '2025/02/g_Matei_RideX_16-845x600-1.jpg', alt: 'Motocicletă adventure între conuri, la training' },
  logo: { file: '2025/01/RideX_logo_site-1.png', alt: 'RideX' },
};
export const badges = home.badges ?? [];
