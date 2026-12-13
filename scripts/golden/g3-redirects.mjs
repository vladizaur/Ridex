#!/usr/bin/env node
// G3: every old ridex.ro URL still works on a site at a given base URL.
// Plain Node (18+), no packages. The map is content/old-urls.json.
//
//   node scripts/golden/g3-redirects.mjs --base https://new-site.example
//       each old URL must answer 200 where its new path is the same, or 301/308 to its new path
//       (a chain of up to 5 hops, ending in 200, on the same host).
//       A redirect that only adds or drops the trailing slash counts as the same path.
//   node scripts/golden/g3-redirects.mjs --old [--base https://www.ridex.ro]
//       the old site itself: every old URL must answer 200 as it is, and every URL in the
//       site's sitemap_index.xml must be in the map.
//
// Exit code 1 when any URL fails.
import { args, get, joinUrl, oldUrls, OLD_SITE, pool, pad } from './lib.mjs';

const MAX_HOPS = 5;
const PERMANENT = new Set([301, 308]);

const a = args();
const oldMode = Boolean(a.old);
const base = (typeof a.base === 'string' ? a.base : oldMode ? OLD_SITE : '').replace(/\/+$/, '');
if (!base) {
  console.error('usage: g3-redirects.mjs --base URL   |   g3-redirects.mjs --old [--base URL]');
  process.exit(2);
}
const baseHost = new URL(base).host;

/** Same path, give or take the trailing slash. */
const samePath = (p, q) => p.replace(/\/+$/, '') === q.replace(/\/+$/, '');

/** Ask for one old URL and follow its redirects by hand. */
async function walk(path) {
  const hops = [];
  let url = joinUrl(base, path);
  for (let n = 0; n <= MAX_HOPS; n++) {
    const r = await get(url, { redirect: 'manual' });
    const u = new URL(url);
    hops.push({ status: r.status, host: u.host, path: u.pathname + u.search });
    if (r.status < 300 || r.status >= 400 || !r.location) return hops;
    url = new URL(r.location, url).href;
    const next = new URL(url);
    if (next.host !== baseHost) { // never fetch another host: record where it points and stop
      hops.push({ status: 'off-host', host: next.host, path: next.pathname + next.search });
      return hops;
    }
  }
  hops.push({ status: 'loop', host: '', path: '' });
  return hops;
}

function judge(entry, hops) {
  const first = hops[0];
  const last = hops[hops.length - 1];
  const chain = hops.map((h) => h.status).join(' > ');
  const to = hops.length > 1 ? last.path : '';
  const fail = (why) => ({ ok: false, chain, to, why });
  if (last.status === 'loop') return fail(`more than ${MAX_HOPS} redirects`);
  if (last.status === 'off-host') return fail(`redirects off ${baseHost}, to ${last.host}${last.path}`);
  const moves = hops.slice(0, -1);
  if (moves.some((h) => !PERMANENT.has(h.status))) return fail('a redirect is not permanent (301/308)');
  if (last.status !== 200) return fail(`ends in ${last.status}`);
  if (oldMode && first.status !== 200) return fail('the old site should answer 200 as it is');
  const want = oldMode ? entry.old : entry.new;
  if (!samePath(last.path, want)) {
    return fail(first.status === 200 ? `answers 200, want a 301 to ${want}` : `lands on ${last.path}, want ${want}`);
  }
  return { ok: true, chain, to, why: '' };
}

/** Every page URL in the site's sitemap_index.xml (and the sitemaps it lists). */
async function sitemapPaths() {
  const seen = new Set();
  const paths = new Set();
  const queue = [joinUrl(base, '/sitemap_index.xml')];
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const r = await get(url);
    if (r.status !== 200) throw new Error(`${url}: HTTP ${r.status}`);
    const locs = [...r.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].trim());
    const isIndex = /<sitemapindex\b/.test(r.body);
    for (const loc of locs) {
      if (isIndex || /\.xml(\?|$)/.test(loc)) queue.push(loc);
      else paths.add(new URL(loc).pathname);
    }
  }
  return [...paths];
}

async function main() {
  const urls = oldUrls();
  const results = await pool(urls, 4, async (e) => {
    try { return { e, ...judge(e, await walk(e.old)) }; } catch (err) {
      return { e, ok: false, chain: 'error', to: '', why: err.message };
    }
  });

  const w = Math.max(...urls.map((e) => e.old.length), 7) + 1;
  const want = (e) => (oldMode || e.expect === 200 ? '200' : `301 > ${e.new}`);
  const w2 = Math.max(...urls.map((e) => want(e).length), 6) + 1;
  console.log(pad('old URL', w) + pad('wanted', w2) + pad('answer', 16) + 'result');
  for (const r of results) {
    console.log(pad(r.e.old, w) + pad(want(r.e), w2) + pad(r.chain, 16)
      + (r.ok ? `ok${r.to ? `  (${r.to})` : ''}` : `FAIL  ${r.why}`));
  }
  const bad = results.filter((r) => !r.ok);
  const s200 = results.filter((r) => r.ok && r.chain === '200').length;
  const moved = results.filter((r) => r.ok && r.chain !== '200').length;

  let sitemapOk = true;
  if (oldMode || a.sitemap) {
    const known = new Set(urls.map((e) => e.old));
    try {
      const sm = await sitemapPaths();
      const missing = sm.filter((p) => !known.has(p) && !known.has(p.replace(/\/?$/, '/')));
      sitemapOk = missing.length === 0;
      console.log(`\nsitemap_index.xml on ${base}: ${sm.length} page URLs, ${sm.length - missing.length} in the map`
        + (missing.length ? `, NOT in the map: ${missing.join(' ')}` : ''));
    } catch (err) {
      sitemapOk = false;
      console.log(`\nsitemap_index.xml on ${base}: could not read it (${err.message})`);
    }
  }

  const ok = bad.length === 0 && sitemapOk;
  console.log(`\nG3 on ${base}${oldMode ? ' (old site, as it is)' : ''}: ${results.length - bad.length}/${results.length} URLs ok`
    + ` (${s200} answer 200, ${moved} redirect correctly, ${bad.length} fail) -> ${ok ? 'PASS' : 'FAIL'}`);
  process.exit(ok ? 0 : 1);
}

main();
