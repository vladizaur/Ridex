// Stage 4: the SEO facts of every built page, in one place. Seo.astro (head tags + JSON-LD),
// sitemap.xml, llms.txt and llms-full.txt all read from here, and every fact comes from content/.
import { site, courses, team, videos, page, posts, type Doc } from '../../lib/content';
import videoDates from './video-dates.json';

export const ORIGIN = 'https://www.ridex.ro';
export const SITE_NAME = 'RideX';
export const LANG = 'ro-RO';

export type Faq = { q: string; a: string; source: string };
export type Kind = 'home' | 'course' | 'tour' | 'post' | 'category' | 'news' | 'contact' | 'page' | 'form' | 'done' | '404';
export type Crumb = { name: string; path: string };
export interface Entry {
  path: string;          // e.g. /off-road-camp/
  name: string;          // file name of the OG image: /og/<name>.jpg
  kind: Kind;
  title: string;
  description: string;   // Romanian, answer first; also the one-line summary in llms.txt
  index: boolean;        // false = noindex and left out of sitemap.xml
  image: { src: string; alt: string }; // the page's own picture (source of the OG image)
  crumbs: Crumb[];       // Acasă … this page (empty on home)
  doc?: Doc;
  course?: any;          // the course or tour from content/data/courses.json
  faq?: Faq[];
}

const faqFiles = import.meta.glob('../../../content/faq/*.json', { eager: true, import: 'default' }) as Record<string, Faq[]>;
export const faqOf = (name: string) => faqFiles[`../../../content/faq/${name}.json`];

const S = site as any;
const DEFAULT_IMG = '/media/2025/04/8fd7efd4-677e-4e32-aff9-cc2a5a5d3cfa.jpeg';
const EMAIL = (S.emails as string[]).find((m) => m.startsWith('office@')) ?? 'office@ridex.ro';
const HOME_ALT = 'Experiența RideX: cursuri moto on-road și off-road';
export const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
export const ROBOTS_NOINDEX = 'noindex, follow';

const course = (slug: string) => (courses as any[]).find((c) => c.slug === slug);
const words = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Cut at a word boundary, never mid-word. */
export function clip(s: string, n = 158): string {
  s = words(s);
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–—-]+$/, '') + '…';
}
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const imgOf = (d: Doc, alt: string) => ({ src: d.data.seo?.ogImage || d.data.featuredImage?.src || DEFAULT_IMG, alt: d.data.featuredImage?.alt || alt });

const HOME: Crumb = { name: 'Acasă', path: '/' };
const BLOG: Crumb = { name: 'Blog', path: '/news/' };

function build(): Entry[] {
  const out: Entry[] = [];
  const add = (e: Entry) => out.push(e);
  const fromPage = (file: string, kind: Kind, description: string, index: boolean, extra: Partial<Entry> = {}) => {
    const d = page(file);
    const path = d.data.newPath as string;
    add({
      path, name: path === '/' ? 'home' : path.replace(/^\/|\/$/g, ''), kind,
      title: d.data.seo?.title || `${d.data.title} • RideX`, description, index,
      image: imgOf(d, d.data.title), crumbs: path === '/' ? [] : [HOME, { name: d.data.title, path }], doc: d, ...extra,
    });
  };

  // Home
  fromPage('home', 'home',
    'RideX: cursuri moto off-road și on-road și tururi moto în România. Off-Road Camp, Cornering Experience, Classic Tour și Transylvania Tour, cu 6 instructori calificați.',
    true, { faq: faqOf('home'), image: { src: DEFAULT_IMG, alt: HOME_ALT } });

  // The 2 courses and the 2 tours
  fromPage('off-road-camp', 'course',
    'RideX Off-Road Camp: 3 zile de training moto off-road în Zărnești, jud. Brașov. 1.950 RON cu TVA, max. 15 locuri. Level 1 în 2026: 29 - 31 mai și 26 - 28 iunie.',
    true, { course: course('off-road-camp'), faq: faqOf('off-road-camp') });
  fromPage('cornering-experience', 'course',
    'RideX Cornering Experience: o zi de training moto pe circuitul Motor Park, Adâncata, Ialomița. 1.490 RON cu TVA, max. 20 locuri. În 2026: 19 mai, 2, 9 și 30 iunie.',
    true, { course: course('cornering-experience'), faq: faqOf('cornering-experience'), image: { src: page('cornering-experience').data.seo.ogImage, alt: 'RideX Cornering Experience' } });
  fromPage('classic-tour', 'tour',
    'RideX Classic Tour: tur moto de 4 zile pe asfalt, de joi până duminică, cu cazare la Cetatea Sighișoara. 1.990 RON cameră single, 2.450 RON cameră dublă, TVA inclus.',
    true, { course: course('classic-tour'), faq: faqOf('classic-tour'), image: { src: page('classic-tour').data.seo.ogImage, alt: 'RideX Classic Tour' } });
  fromPage('ridex-transylvania-tour', 'tour',
    'RideX Transylvania Tour: tur moto de 5 zile prin munții Carpați, peste 50% off-road, pentru motociclete Adventure. 5.950 RON cu TVA inclus, max. 20 locuri.',
    true, { course: course('ridex-transylvania-tour'), faq: faqOf('ridex-transylvania-tour'), image: { src: page('ridex-transylvania-tour').data.seo.ogImage, alt: 'RideX Transylvania Tour' } });

  // Blog, categories, contact
  fromPage('news', 'news',
    `Blogul RideX: ${posts.length} articole despre cursurile moto RideX, tehnica de mers pe motocicletă și riscurile de a rămâne la nivelul de începător.`,
    true, { crumbs: [HOME, BLOG] });
  for (const [file, cat] of [['category-cursuri', 'CURSURI'], ['category-generale', 'GENERALE'], ['category-tururi', 'TURURI']] as const) {
    const list = posts.filter((p) => (p.data.categories ?? []).includes(cat));
    const d = page(file);
    const description = list.length
      ? clip(`Articole RideX din categoria ${titleCase(cat)}: ${list.map((p) => p.data.title).join('; ')}.`)
      : `Categoria ${titleCase(cat)} din blogul RideX nu are încă articole. Vezi toate articolele pe pagina Blog.`;
    fromPage(file, 'category', description, list.length > 0 && d.data.seo?.robots?.includes('noindex') !== true,
      { crumbs: [HOME, BLOG, { name: titleCase(cat), path: d.data.newPath }] });
  }
  fromPage('contact', 'contact',
    `Contact RideX: scrie-ne la ${EMAIL} sau trimite-ne un mesaj din formularul de contact. RED GARAGE SRL, Paradisul Verde, Strada Cerului 2, Ilfov.`,
    true, { title: 'Contact • RideX • Motorcycle Riding Experience' });

  // Sign-up forms: one per course or tour, noindex like on the old site
  for (const c of courses as any[]) {
    const file = c.signupPage.replace(/^\/|\/$/g, '');
    const parent = page(c.slug);
    fromPage(file, 'form',
      `Formular de înscriere la ${c.title}. După ce trimiți formularul, îți confirmăm locul prin e-mail, iar plata se face prin transfer bancar (OP).`,
      false, { crumbs: [HOME, { name: parent.data.title, path: parent.data.newPath }, { name: 'Formular de înscriere', path: c.signupPage }], course: c });
  }

  // Legal and newsletter pages (noindex like on the old site)
  fromPage('termeni-si-conditii', 'page',
    'Termenii și condițiile RideX (RED GARAGE SRL) pentru site, cursuri și tururi: înscriere, plată și returnarea avansului la anunț în scris cu cel puțin 14 zile înainte.',
    false, { crumbs: [HOME, { name: 'Termeni și condiții', path: '/termeni-si-conditii/' }] });
  fromPage('gdpr', 'page',
    'Informare GDPR: cum prelucrează RED GARAGE SRL (RideX) datele cu caracter personal trimise prin formularele de pe ridex.ro.',
    false, { crumbs: [HOME, { name: 'GDPR', path: '/gdpr/' }] });
  fromPage('abonare', 'page',
    'Abonează-te la newsletterul RideX și află despre cursurile moto, tururile și articolele noi RideX.',
    false, { crumbs: [HOME, { name: 'Abonare la newsletter', path: '/abonare/' }] });
  fromPage('confirmare-abonare-newsletter', 'page',
    'Confirmarea abonării la newsletterul RideX: de acum ești la curent cu cursurile, tururile și articolele RideX.',
    false, { crumbs: [HOME, { name: 'Confirmare abonare', path: '/confirmare-abonare-newsletter/' }] });

  // The 5 articles
  for (const p of posts) {
    const d = p.data;
    add({
      path: d.newPath, name: d.slug, kind: 'post', title: d.seo?.title || `${d.title} • RideX`,
      description: clip(d.excerpt || d.seo?.description || d.title), index: !String(d.seo?.robots ?? '').includes('noindex'),
      image: { src: d.seo?.ogImage || d.featuredImage?.src || DEFAULT_IMG, alt: d.featuredImage?.alt || d.title },
      crumbs: [HOME, BLOG, { name: d.title, path: d.newPath }], doc: p,
    });
  }

  // Pages the new site adds: "sent" pages after a form, and 404
  const done = (path: string, title: string, description: string) => add({
    path, name: path.replace(/^\/|\/$/g, ''), kind: 'done', title: `${title} • RideX`, description, index: false,
    image: { src: DEFAULT_IMG, alt: HOME_ALT }, crumbs: [HOME, { name: title, path }],
  });
  done('/abonare-trimisa/', 'Abonare trimisă', 'Abonarea la newsletterul RideX a fost trimisă. Îți mulțumim! De acum vei fi la curent cu activitatea RideX.');
  done('/inscriere-trimisa/', 'Înscriere trimisă', 'Înscrierea ta la RideX a fost trimisă. Te contactăm pe e-mail cu pașii următori.');
  done('/mesaj-trimis/', 'Mesaj trimis', 'Mesajul tău către RideX a fost trimis. Îți răspundem cât de curând.');
  done('/trimitere-esuata/', 'Trimiterea nu a reușit', 'Formularul nu a putut fi trimis către RideX. Încearcă din nou peste câteva minute sau scrie-ne la office@ridex.ro.');
  add({
    path: '/404/', name: '404', kind: '404', title: 'Pagina nu există • RideX',
    description: 'Pagina căutată nu există pe ridex.ro sau s-a mutat. Mergi la pagina principală RideX sau la articolele de pe blog.',
    index: false, image: { src: DEFAULT_IMG, alt: HOME_ALT }, crumbs: [],
  });
  return out;
}

let cache: Entry[] | undefined;
export const entries = () => (cache ??= build());
export function entryFor(pathname: string): Entry | undefined {
  let p = pathname.replace(/index\.html$/, '').replace(/\.html$/, '');
  if (!p.endsWith('/')) p += '/';
  return entries().find((e) => e.path === p);
}
export const urlOf = (path: string) => ORIGIN + path;
export const abs = (src: string) => (/^https?:/.test(src) ? src : ORIGIN + src);
export const ogImageOf = (e: Entry) => `/og/${e.name}.jpg`;

// ---- JSON-LD ------------------------------------------------------------------------------

const ORG_ID = `${ORIGIN}/#org`;
const SITE_ID = `${ORIGIN}/#website`;
const ref = (id: string) => ({ '@id': id });
const slugName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const personId = (name: string) => `${ORIGIN}/#${slugName(name)}`;

/** "1.950 RON" -> 1950 */
const ron = (s: string) => Number(s.match(/([\d.]+)\s*RON/)![1].replace(/\./g, ''));
const places = (c: any) => Number(String(c.places?.[0] ?? '').match(/\d+/)?.[0] ?? NaN);

const MONTHS: Record<string, number> = { ianuarie: 1, februarie: 2, martie: 3, aprilie: 4, mai: 5, iunie: 6, iulie: 7, august: 8, septembrie: 9, octombrie: 10, noiembrie: 11, decembrie: 12 };
const two = (n: number) => String(n).padStart(2, '0');
/** "29 - 31 Mai" or "19 Mai" + 2026 -> start and end dates (YYYY-MM-DD) */
function range(s: string, year: number) {
  const m = s.trim().match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s+([A-Za-zăâîșțĂÂÎȘȚ]+)$/);
  if (!m) return undefined;
  const month = MONTHS[m[3].toLowerCase()];
  if (!month) return undefined;
  return { start: `${year}-${two(month)}-${two(+m[1])}`, end: `${year}-${two(month)}-${two(+(m[2] ?? m[1]))}` };
}
const calendarYear = (d: Doc) => Number(d.body.match(/calendar\s+(\d{4})/)?.[1]);

/** "2025-03-31T10:52:45" (Bucharest wall time) -> with +02:00 or +03:00 */
export function bucharest(local: string): string {
  const [date, time = '00:00:00'] = String(local).split('T');
  const [y, mo, da] = date.split('-').map(Number);
  const lastSunday = (month: number) => { const d = new Date(Date.UTC(y, month, 0)); return d.getUTCDate() - d.getUTCDay(); };
  const asUtc = Date.UTC(y, mo - 1, da, ...(time.split(':').map(Number) as [number, number, number])) - 2 * 3600e3;
  const dstStart = Date.UTC(y, 2, lastSunday(3), 1);
  const dstEnd = Date.UTC(y, 9, lastSunday(10), 1);
  return `${date}T${time}${asUtc >= dstStart && asUtc < dstEnd ? '+03:00' : '+02:00'}`;
}

function org() {
  const c = S.company;
  return {
    '@type': 'EducationalOrganization', '@id': ORG_ID,
    name: SITE_NAME, alternateName: 'RideX • Motorcycle Riding Experience',
    description: 'Cursuri moto off-road și on-road și tururi moto în România.',
    url: `${ORIGIN}/`,
    logo: { '@type': 'ImageObject', url: abs(S.logo.src), width: 650, height: 254 },
    image: abs(DEFAULT_IMG),
    email: EMAIL,
    legalName: String(c.name).replace(/\.$/, ''),
    vatID: c.cui,
    identifier: { '@type': 'PropertyValue', propertyID: 'Nr. Reg. Com.', value: c.registry },
    address: { '@type': 'PostalAddress', streetAddress: 'Paradisul Verde, Strada Cerului 2', addressLocality: 'Ostratu, comuna Corbeanca', postalCode: '077066', addressRegion: 'Ilfov', addressCountry: 'RO' },
    founder: { '@type': 'Person', '@id': personId('Matei Albulescu'), name: 'Matei Albulescu' },
    sameAs: S.social,
  };
}

function place(location: string) {
  const [name, ...rest] = location.split(',').map((s) => s.trim());
  const region = rest.at(-1)?.replace(/^Jud\.\s*/i, '');
  const locality = rest.length > 1 ? rest[0] : name;
  return { '@type': 'Place', name: location, address: { '@type': 'PostalAddress', addressLocality: locality, addressRegion: region, addressCountry: 'RO' } };
}

function courseNode(e: Entry) {
  const c = e.course;
  const url = urlOf(e.path);
  const year = calendarYear(e.doc!);
  const workload = c.slug === 'off-road-camp' ? 'P3D' : 'PT8H30M'; // 3 zile; 09:00 - 17:30
  const capacity = places(c);
  return {
    '@type': 'Course', '@id': `${url}#course`, name: c.title, description: words(c.summary), url,
    inLanguage: LANG, image: abs(e.image.src), provider: ref(ORG_ID),
    educationalCredentialAwarded: c.slug === 'cornering-experience' ? 'Certificat de participare' : undefined,
    coursePrerequisites: 'Permis de conducere categoria A.',
    offers: c.prices.map((p: string) => ({
      '@type': 'Offer', category: 'Paid', price: ron(p), priceCurrency: 'RON',
      priceSpecification: { '@type': 'UnitPriceSpecification', price: ron(p), priceCurrency: 'RON', valueAddedTaxIncluded: true },
      url: urlOf(c.signupPage),
    })),
    hasCourseInstance: (c.dates as string[]).map((s) => range(s, year)).filter(Boolean).map((r: any) => ({
      '@type': 'CourseInstance', name: `${c.title}, ${r.start === r.end ? r.start : `${r.start} – ${r.end}`}`,
      courseMode: 'Onsite', courseWorkload: workload, startDate: r.start, endDate: r.end,
      location: place(c.location), maximumAttendeeCapacity: Number.isFinite(capacity) ? capacity : undefined,
      organizer: ref(ORG_ID),
    })),
  };
}

const TOURIST: Record<string, string> = {
  'classic-tour': 'Motocicliști pe motociclete clasice, modern clasice și cruisere',
  'ridex-transylvania-tour': 'Motocicliști pe motociclete Adventure, cu cunoștințe de bază de off-road',
};
function tripNode(e: Entry) {
  const c = e.course;
  const url = urlOf(e.path);
  return {
    '@type': 'TouristTrip', '@id': `${url}#trip`, name: c.title, description: words(c.summary), url,
    inLanguage: LANG, image: abs(e.image.src), provider: ref(ORG_ID), touristType: TOURIST[c.slug],
    offers: c.prices.map((p: string) => ({
      '@type': 'Offer', name: p.includes('/') ? p.split('/')[1].trim().replace(/^c/, 'C') : c.title,
      price: ron(p), priceCurrency: 'RON',
      priceSpecification: { '@type': 'UnitPriceSpecification', price: ron(p), priceCurrency: 'RON', valueAddedTaxIncluded: true },
      url: urlOf(c.signupPage),
    })),
  };
}

const iso = (mmss: string) => { const [m, s] = mmss.split(':').map(Number); return `PT${m}M${s}S`; };
function videoNodes() {
  const dates = videoDates as Record<string, string>;
  return (videos as any[]).flatMap((g) => g.videos).map((v: any) => ({
    '@type': 'VideoObject', '@id': `${ORIGIN}/#video-${v.id}`, name: v.title,
    description: `${v.title}. Din seria de cursuri video RideX pe YouTube.`,
    thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, uploadDate: dates[v.id],
    duration: iso(v.duration), embedUrl: `https://www.youtube-nocookie.com/embed/${v.id}`, url: v.url,
    inLanguage: LANG, publisher: ref(ORG_ID),
  }));
}
function personNodes() {
  return (team as any[]).map((t) => ({
    '@type': 'Person', '@id': personId(t.name), name: t.name, jobTitle: t.role,
    image: abs(t.photo.src), worksFor: ref(ORG_ID),
  }));
}
function faqNode(e: Entry) {
  return {
    '@type': 'FAQPage', '@id': `${urlOf(e.path)}#faq`, inLanguage: LANG, isPartOf: ref(`${urlOf(e.path)}#webpage`),
    mainEntity: e.faq!.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}
function articleNode(e: Entry) {
  const d = e.doc!.data;
  const url = urlOf(e.path);
  return {
    '@type': 'Article', '@id': `${url}#article`, headline: d.title.length > 110 ? clip(d.title, 110) : d.title,
    description: e.description, image: [abs(e.image.src)], datePublished: bucharest(d.date), dateModified: bucharest(d.modified || d.date),
    author: ref(ORG_ID), publisher: ref(ORG_ID), mainEntityOfPage: ref(`${url}#webpage`), inLanguage: LANG,
    articleSection: (d.categories ?? []).map(titleCase), keywords: (d.tags ?? []).join(', ') || undefined,
  };
}

const PAGE_TYPE: Partial<Record<Kind, string>> = { news: 'CollectionPage', category: 'CollectionPage', contact: 'ContactPage' };

/** The page's @graph: organization, website, the page, its breadcrumb and what the page is about. */
export function graphFor(e: Entry) {
  const url = urlOf(e.path);
  const g: any[] = [org(), { '@type': 'WebSite', '@id': SITE_ID, url: `${ORIGIN}/`, name: SITE_NAME, inLanguage: LANG, publisher: ref(ORG_ID) }];
  const webpage: any = {
    '@type': PAGE_TYPE[e.kind] ?? 'WebPage', '@id': `${url}#webpage`, url, name: e.title, description: e.description,
    inLanguage: LANG, isPartOf: ref(SITE_ID),
    primaryImageOfPage: { '@type': 'ImageObject', url: abs(e.image.src) },
  };
  if (e.kind === 'home') webpage.about = ref(ORG_ID);
  if (e.crumbs.length) {
    webpage.breadcrumb = ref(`${url}#breadcrumb`);
    g.push({
      '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
      itemListElement: e.crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: urlOf(c.path) })),
    });
  }
  if (e.kind === 'course') { const n = courseNode(e); webpage.mainEntity = ref(n['@id']); g.push(n); }
  if (e.kind === 'tour') { const n = tripNode(e); webpage.mainEntity = ref(n['@id']); g.push(n); }
  if (e.kind === 'post') g.push(articleNode(e));
  if (e.kind === 'home') g.push(...personNodes(), ...videoNodes());
  if (e.faq?.length) g.push(faqNode(e));
  g.unshift(webpage);
  return { '@context': 'https://schema.org', '@graph': JSON.parse(JSON.stringify(g)) }; // drops undefined fields
}
