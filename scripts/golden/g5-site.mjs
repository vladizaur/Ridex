// Shared by g5, g6 and g7: find every page of the site at a base URL and read its head.
// Plain Node (18+), no packages.
import { get, joinUrl, oldUrls, pool, decodeEntities } from './lib.mjs';

/** The address the site will live at. Canonicals, og:url and JSON-LD URLs must use it. */
export const ORIGIN = 'https://www.ridex.ro';

/** Paths that are files or the form API, never pages. */
const NOT_A_PAGE = /^\/(api|media|_astro|og)\/|\.[a-z0-9]{2,5}$/i;

/** Attributes of every <tag ...> in the HTML, as plain objects. */
export function tags(html, tag) {
  const out = [];
  for (const m of html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'gi'))) {
    const at = {};
    for (const a of m[1].matchAll(/([\w:@.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      at[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? '');
    }
    out.push(at);
  }
  return out;
}

/** The content of <meta name=...> or <meta property=...>; every match, in order. */
export function metas(html, key) {
  return tags(html, 'meta').filter((t) => t.name === key || t.property === key).map((t) => t.content ?? '');
}

/** What a page says about itself in its head. */
export function head(html) {
  const titles = [...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decodeEntities(m[1]).trim());
  const canon = tags(html, 'link').filter((t) => (t.rel || '').split(/\s+/).includes('canonical')).map((t) => t.href);
  const robots = metas(html, 'robots')[0] ?? '';
  return {
    lang: (tags(html, 'html')[0] || {}).lang,
    titles,
    title: titles[0] ?? '',
    description: metas(html, 'description')[0] ?? '',
    robots,
    index: !/noindex/i.test(robots),
    canonical: canon,
    og: {
      title: metas(html, 'og:title')[0], description: metas(html, 'og:description')[0],
      url: metas(html, 'og:url')[0], image: metas(html, 'og:image')[0], imageAlt: metas(html, 'og:image:alt')[0],
      type: metas(html, 'og:type')[0], locale: metas(html, 'og:locale')[0],
    },
    twitter: { card: metas(html, 'twitter:card')[0], image: metas(html, 'twitter:image')[0] },
    h1: (html.match(/<h1\b/gi) || []).length,
    imgs: tags(html, 'img'),
  };
}

/** Every application/ld+json block: { ok, data } or { ok: false, error }. */
export function jsonLd(html) {
  return [...html.matchAll(/<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => { try { return { ok: true, data: JSON.parse(m[1]) }; } catch (e) { return { ok: false, error: e.message }; } });
}

/** Locs of a sitemap.xml body. */
export function sitemapLocs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decodeEntities(m[1]));
}

/** Site paths named in the HTML (href, action, value, data-*), pages only. */
function pathsIn(html) {
  const out = new Set();
  for (const m of html.matchAll(/=\s*"((?:https:\/\/www\.ridex\.ro)?\/[^"#?\s]*)[^"]*"/g)) {
    const p = m[1].replace(ORIGIN, '') || '/';
    if (!NOT_A_PAGE.test(p) && p.startsWith('/') && !p.startsWith('//')) out.add(p.endsWith('/') ? p : p + '/');
  }
  return out;
}

/** Pages no link leads to: a form sends you there after it is sent (src/pages/api/inbox.ts). */
const FORM_DONE = ['/inscriere-trimisa/', '/mesaj-trimis/', '/abonare-trimisa/'];
/** A path that is not on the site, for the 404 page. */
export const MISSING = '/g5-pagina-care-nu-exista/';

/**
 * Every page that answers 200 with HTML: the sitemap, the old-site map, the form confirmation pages
 * and every page they lead to; plus the 404 page as served for a missing path.
 * Returns { pages: Map(path -> { html, head }), sitemap: { status, body, locs }, notFound: { status, html, head } }.
 */
export async function crawl(base) {
  const sm = await get(joinUrl(base, '/sitemap.xml'));
  const locs = sm.status === 200 ? sitemapLocs(sm.body) : [];
  const seeds = new Set(['/']);
  for (const l of locs) if (l.startsWith(ORIGIN)) seeds.add(l.slice(ORIGIN.length) || '/');
  for (const u of oldUrls()) if (u.expect === 200 && u.new) seeds.add(u.new);
  for (const p of FORM_DONE) seeds.add(p);

  const pages = new Map();
  const seen = new Set();
  let todo = [...seeds];
  while (todo.length) {
    todo.forEach((p) => seen.add(p));
    const got = await pool(todo, 6, async (p) => {
      const r = await get(joinUrl(base, p), { redirect: 'manual' });
      return { p, r };
    });
    const next = new Set();
    for (const { p, r } of got) {
      if (r.status !== 200 || !/^\s*<!doctype html/i.test(r.body)) continue;
      pages.set(p, { html: r.body, head: head(r.body) });
      for (const q of pathsIn(r.body)) if (!seen.has(q)) next.add(q);
    }
    todo = [...next];
  }
  const sorted = new Map([...pages].sort(([a], [b]) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b))));
  const nf = await get(joinUrl(base, MISSING), { redirect: 'manual' });
  return { pages: sorted, sitemap: { status: sm.status, body: sm.body, locs }, notFound: { status: nf.status, html: nf.body, head: head(nf.body) } };
}
