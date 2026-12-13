#!/usr/bin/env node
// G6: the JSON-LD of every page of the site at a base URL parses and carries what Google needs.
// Plain Node (18+), no packages: a local validator, so nothing is sent anywhere.
//
//   node scripts/golden/g6-jsonld.mjs --base http://127.0.0.1:4321 [--verbose]
//
// On every page that answers 200 (sitemap + old-site map + every page they link to):
//   - every <script type="application/ld+json"> parses, has @context https://schema.org;
//   - every @type is a schema.org type this site uses (a typo shows up as unknown);
//   - every {"@id"} reference points to a node on the same page; no node is defined twice;
//   - URLs are absolute https, dates ISO 8601, durations ISO 8601, prices numbers in RON,
//     and every https://www.ridex.ro URL in the data answers 200 at --base;
//   - Google's required fields per type (Course info, Video, FAQ, Breadcrumb, Article,
//     Organization), plus the fields this site promises (CourseInstance dates and places, Offer);
//   - the FAQ questions and answers stand in the page's visible text, as Google asks;
//   - each page has its own nodes: Organization, WebSite and the page itself everywhere,
//     a BreadcrumbList on every indexable page but home, 6 Person and 14 VideoObject on home,
//     Course on the two courses, TouristTrip on the two tours, FAQPage on those five pages and home,
//     Article on every article.
//
// Exit code 1 when anything fails.
import { args, get, joinUrl, pool, pad, htmlText, norm } from './lib.mjs';
import { crawl, jsonLd, ORIGIN } from './g5-site.mjs';

/** The schema.org types this site uses. A new one is added here after checking it on schema.org. */
const KNOWN = new Set(['WebPage', 'CollectionPage', 'ContactPage', 'WebSite', 'EducationalOrganization', 'Organization',
  'PostalAddress', 'PropertyValue', 'ImageObject', 'Person', 'BreadcrumbList', 'ListItem', 'Course', 'CourseInstance',
  'Offer', 'UnitPriceSpecification', 'Place', 'TouristTrip', 'Article', 'VideoObject', 'FAQPage', 'Question', 'Answer']);

const URL_KEYS = new Set(['@id', 'url', 'item', 'sameAs', 'logo', 'image', 'thumbnailUrl', 'contentUrl', 'embedUrl', 'availability']);
const DATE_KEYS = new Set(['startDate', 'endDate', 'datePublished', 'dateModified', 'uploadDate', 'validFrom', 'validThrough', 'foundingDate']);
const DURATION_KEYS = new Set(['duration', 'courseWorkload', 'timeRequired']);
const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?)?$/;
const ISO_DURATION = /^P(?=\d|T\d)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+(\.\d+)?S)?)?$/;
const PAGE_TYPES = ['WebPage', 'CollectionPage', 'ContactPage'];

/** Fields each type must have. Google's required ones, then those this site promises. */
const REQUIRED = {
  EducationalOrganization: ['name', 'url', 'logo', 'address'],
  WebSite: ['name', 'url', 'publisher'],
  WebPage: ['name', 'url', 'isPartOf', 'inLanguage'],
  CollectionPage: ['name', 'url', 'isPartOf', 'inLanguage'],
  ContactPage: ['name', 'url', 'isPartOf', 'inLanguage'],
  BreadcrumbList: ['itemListElement'],
  ListItem: ['position', 'name', 'item'],
  Course: ['name', 'description', 'provider', 'offers', 'hasCourseInstance'],
  CourseInstance: ['courseMode', 'startDate', 'endDate', 'location', 'maximumAttendeeCapacity'],
  Offer: ['price', 'priceCurrency'],
  TouristTrip: ['name', 'description', 'provider', 'offers'],
  Article: ['headline', 'image', 'datePublished', 'dateModified', 'author', 'publisher'],
  Person: ['name'],
  VideoObject: ['name', 'description', 'thumbnailUrl', 'uploadDate', 'embedUrl'],
  FAQPage: ['mainEntity'],
  Question: ['name', 'acceptedAnswer'],
  Answer: ['text'],
  Place: ['name', 'address'],
  PostalAddress: ['addressCountry'],
};

const a = args();
const base = (typeof a.base === 'string' ? a.base : '').replace(/\/+$/, '');
if (!base) {
  console.error('usage: g6-jsonld.mjs --base URL [--verbose]');
  process.exit(2);
}

const fails = [];
const ownUrls = new Map(); // url -> first page that names it
let blocks = 0;
let nodeCount = 0;
const typeCount = {};

const { pages, notFound } = await crawl(base);
const NOT_FOUND = '/404/'; // the 404 page names itself /404/ while it is served for any missing path
const rows = [];
for (const [path, page] of [...pages, [NOT_FOUND, notFound]]) {
  const f = (what) => fails.push(`${path}: ${what}`);
  const found = jsonLd(page.html);
  blocks += found.length;
  if (!found.length) { f('no JSON-LD'); continue; }
  const top = [];
  for (const b of found) {
    if (!b.ok) { f(`JSON-LD does not parse: ${b.error}`); continue; }
    if (b.data['@context'] !== 'https://schema.org') f(`@context is ${JSON.stringify(b.data['@context'])}`);
    top.push(...(Array.isArray(b.data['@graph']) ? b.data['@graph'] : [b.data]));
  }

  // every node, top level or nested, and the ids defined on this page
  const nodes = [];
  const refs = [];
  const defined = new Map();
  const walk = (v, key, owner) => {
    if (Array.isArray(v)) return v.forEach((x) => walk(x, key, owner));
    if (v && typeof v === 'object') {
      const ks = Object.keys(v);
      if (ks.length === 1 && ks[0] === '@id') { refs.push({ id: v['@id'], key, owner }); return; }
      if (v['@type']) nodes.push(v);
      for (const [k, x] of Object.entries(v)) walk(x, k, v['@type'] ? v : owner);
      return;
    }
    checkValue(f, key, v, owner);
  };
  for (const n of top) {
    if (n['@id']) {
      if (defined.has(n['@id'])) f(`${n['@id']} is defined twice`);
      defined.set(n['@id'], n);
    }
  }
  top.forEach((n) => walk(n, null, null));
  for (const n of nodes) if (n['@id'] && !defined.has(n['@id'])) defined.set(n['@id'], n);
  for (const r of refs) if (!defined.has(r.id)) f(`${typeName(r.owner)}.${r.key} points to ${r.id}, which is not on the page`);
  nodeCount += nodes.length;
  const resolve = (v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && v['@id'] ? defined.get(v['@id']) : v);

  // types and required fields
  const count = {};
  for (const n of nodes) {
    for (const t of [].concat(n['@type'])) {
      if (!KNOWN.has(t)) f(`unknown @type "${t}"`);
      count[t] = (count[t] || 0) + 1;
      typeCount[t] = (typeCount[t] || 0) + 1;
      for (const k of REQUIRED[t] || []) if (empty(n[k])) f(`${t} ${n['@id'] || n.name || ''} has no ${k}`);
    }
    typeRules(f, n, resolve, page.html);
  }
  const topCount = {};
  for (const n of top) for (const t of [].concat(n['@type'])) topCount[t] = (topCount[t] || 0) + 1;

  // what each page must carry
  const want = ORIGIN + path;
  const self = top.find((n) => PAGE_TYPES.includes(n['@type']));
  if (!self) f('no WebPage node');
  else if (self.url !== want) f(`page node url ${self.url}, want ${want}`);
  if (!topCount.EducationalOrganization) f('no EducationalOrganization');
  if (!topCount.WebSite) f('no WebSite');
  if (page.head.index && path !== '/' && !topCount.BreadcrumbList) f('no BreadcrumbList');
  const expect = {
    '/': { Person: 6, VideoObject: 14, FAQPage: 1 },
    '/off-road-camp/': { Course: 1, FAQPage: 1 },
    '/cornering-experience/': { Course: 1, FAQPage: 1 },
    '/classic-tour/': { TouristTrip: 1, FAQPage: 1 },
    '/ridex-transylvania-tour/': { TouristTrip: 1, FAQPage: 1 },
  }[path] || (page.head.og.type === 'article' ? { Article: 1 } : {});
  for (const [t, n] of Object.entries(expect)) if ((topCount[t] || 0) !== n) f(`${topCount[t] || 0} ${t}, want ${n}`);

  rows.push([path, Object.entries(topCount).map(([t, n]) => (n > 1 ? `${t}×${n}` : t)).join(' ')]);
}

/** Checks on one value, by the key it sits under. */
function checkValue(f, key, v, owner) {
  const where = `${typeName(owner)}.${key}`;
  if (URL_KEYS.has(key) && typeof v === 'string') {
    let u;
    try { u = new URL(v); } catch { return f(`${where} is not an absolute URL: ${v}`); }
    if (u.protocol !== 'https:') f(`${where} is not https: ${v}`);
    if (u.origin === ORIGIN && key !== '@id' && u.pathname !== NOT_FOUND) {
      const clean = u.origin + u.pathname;
      if (!ownUrls.has(clean)) ownUrls.set(clean, where);
    }
    if (u.origin !== ORIGIN && /ridex\.ro$/.test(u.hostname)) f(`${where} uses ${u.origin}, not ${ORIGIN}`);
  }
  if (DATE_KEYS.has(key) && !ISO_DATE.test(String(v))) f(`${where} is not an ISO 8601 date: ${v}`);
  if (DURATION_KEYS.has(key) && !ISO_DURATION.test(String(v))) f(`${where} is not an ISO 8601 duration: ${v}`);
  if (key === 'priceCurrency' && v !== 'RON') f(`${where} is ${v}, not RON`);
  if (key === 'price' && !(typeof v === 'number' && v > 0)) f(`${where} is not a positive number: ${JSON.stringify(v)}`);
  if (key === 'inLanguage' && v !== 'ro-RO') f(`${where} is ${v}`);
  if (key === 'position' && !(Number.isInteger(v) && v > 0)) f(`${where} is ${v}`);
}

/** Rules that need more than one field. */
function typeRules(f, n, resolve, html) {
  const t = n['@type'];
  const id = n['@id'] || n.name || '';
  if (t === 'BreadcrumbList') {
    const items = [].concat(n.itemListElement || []);
    items.forEach((it, i) => { if (it.position !== i + 1) f(`BreadcrumbList item ${i + 1} has position ${it.position}`); });
  }
  if (t === 'Course') {
    const prov = resolve(n.provider);
    if (!prov || !prov.name) f(`Course ${id}: provider has no name`);
    for (const o of [].concat(n.offers || [])) if (!o.category) f(`Course ${id}: Offer has no category (Google requires it)`);
    const inst = [].concat(n.hasCourseInstance || []);
    for (const c of inst) {
      if (!c.courseSchedule && !c.courseWorkload) f(`Course ${id}: CourseInstance has neither courseSchedule nor courseWorkload`);
      if (c.startDate && c.endDate && c.endDate < c.startDate) f(`Course ${id}: CourseInstance ends before it starts`);
    }
    if (!inst.some((c) => String(c.startDate).startsWith('2026'))) f(`Course ${id}: no 2026 CourseInstance`);
  }
  if (t === 'TouristTrip') {
    const prov = resolve(n.provider);
    if (!prov || !prov.name) f(`TouristTrip ${id}: provider has no name`);
  }
  if (t === 'Article') {
    if (String(n.headline).length > 110) f(`Article ${id}: headline over 110 characters`);
    const au = [].concat(n.author || []).map(resolve);
    if (!au.length || au.some((x) => !x || !x.name)) f(`Article ${id}: author has no name`);
    if (n.dateModified && n.datePublished && new Date(n.dateModified) < new Date(n.datePublished)) f(`Article ${id}: modified before published`);
  }
  if (t === 'VideoObject') {
    const vid = String(n.embedUrl || '').match(/embed\/([\w-]{11})/)?.[1];
    if (!vid) f(`VideoObject ${id}: embedUrl is not a YouTube embed`);
    else if (!html.includes(vid)) f(`VideoObject ${id}: video ${vid} is not on the page`);
  }
  if (t === 'FAQPage') {
    const text = norm(htmlText(html));
    const qs = [].concat(n.mainEntity || []);
    if (!qs.length) f('FAQPage has no questions');
    for (const q of qs) {
      if (q['@type'] !== 'Question') f(`FAQPage entry is ${q['@type']}, not Question`);
      const ans = q.acceptedAnswer || {};
      if (ans['@type'] !== 'Answer' || empty(ans.text)) f(`FAQ "${q.name}" has no Answer text`);
      if (!text.includes(norm(q.name))) f(`FAQ question not visible on the page: ${q.name}`);
      if (ans.text && !text.includes(norm(ans.text))) f(`FAQ answer not visible on the page: ${String(ans.text).slice(0, 60)}…`);
    }
  }
}

function empty(v) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
}
function typeName(n) {
  return n ? [].concat(n['@type']).join('/') : 'top';
}

// every own URL in the data answers 200
await pool([...ownUrls], 6, async ([u, where]) => {
  const r = await get(joinUrl(base, new URL(u).pathname), { redirect: 'manual' });
  if (r.status !== 200) fails.push(`${where}: ${u} answers ${r.status} at --base`);
});

if (a.verbose) for (const [p, t] of rows) console.log(`${pad(p, 58)} ${t}`);
console.log(`G6: ${pages.size} pages, ${blocks} JSON-LD blocks, ${nodeCount} nodes, ${ownUrls.size} own URLs checked`);
console.log(`types: ${Object.entries(typeCount).sort(([x], [y]) => x.localeCompare(y)).map(([t, n]) => `${t} ${n}`).join(', ')}`);
for (const f of fails) console.log(`FAIL ${f}`);
console.log(fails.length ? `G6: ${fails.length} problems` : 'G6: all JSON-LD parses, 0 errors, required fields present');
process.exit(fails.length ? 1 : 0);
