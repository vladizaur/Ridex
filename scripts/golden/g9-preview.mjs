#!/usr/bin/env node
// G9: the new site on a protected Vercel preview (never ridex.ro).
//
//   VERCEL_AUTOMATION_BYPASS_SECRET=... node scripts/golden/g9-preview.mjs --base https://<preview>.vercel.app
//        [--runs 3] [--out DIR] [--no-lighthouse]
//   node scripts/golden/g9-preview.mjs --base https://<preview>.vercel.app --no-secret [--built DIR]
//
// --no-secret runs only the protection check, with no secret at all: every path in
// content/old-urls.json (old and new), and with --built every file of a local build's client
// output (pages, assets, media, og images), plus a 404 path and a form POST, must answer 401 or
// redirect to Vercel's sign-in (vercel.com/sso-api). Nothing of the site may come back.
//
// 1. Protected: without the bypass, the home page, a course page, robots.txt, sitemap.xml and the
//    form endpoint do not show the site (Vercel Authentication answers 401 or sends to its sign-in).
// 2. Every URL in content/old-urls.json answers 200 where its new path is the same, or a 301/308
//    to its new path (up to 5 hops, ending in 200 on the same host), as G3 asks.
// 3. Noindex everywhere: every page that answers 200 (the old-URL map plus every <loc> in the
//    sitemap) and the 404 page carry an X-Robots-Tag header with noindex AND a robots meta with
//    noindex. A sample page's header and meta are printed.
// 4. Lighthouse mobile on the preview URL itself (https), on home, /off-road-camp/,
//    /ridex-transylvania-tour/ and the first article, median of --runs by Performance.
//    The bypass reaches Chrome only as Vercel's own bypass cookie, set for the preview host alone,
//    so no third-party host ever sees the secret. Targets as G5: Performance >= 90,
//    Accessibility >= 95, Best Practices >= 95; SEO: every audit passes except is-crawlable, which
//    fails on purpose here because of the noindex.
//
// The secret comes from the environment and is never printed. Exit code 1 when any check fails.
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { args, oldUrls, pad, pool } from './lib.mjs';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ridex-golden-check';
const TARGETS = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 100 };
const EXPECTED_ON_PREVIEW = new Set(['is-crawlable']);
const LH_PAGES = ['/', '/off-road-camp/', '/ridex-transylvania-tour/'];
const MAX_HOPS = 5;

const a = args();
const base = (typeof a.base === 'string' ? a.base : '').replace(/\/+$/, '');
const noSecret = !!a['no-secret'];
const secret = noSecret ? '' : process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
if (!base || !secret && !noSecret) {
  console.error('usage: VERCEL_AUTOMATION_BYPASS_SECRET=... g9-preview.mjs --base https://<preview>.vercel.app [--runs N] [--out DIR] [--no-lighthouse]\n'
    + '       g9-preview.mjs --base https://<preview>.vercel.app --no-secret [--built DIR]');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)ridex\.ro$/.test(new URL(base).hostname)) { console.error('G9 runs on the preview, never on ridex.ro'); process.exit(2); }
// ridex.vercel.app is somebody else's site (a car rental), not this project
if (new URL(base).hostname === 'ridex.vercel.app') { console.error('ridex.vercel.app is not ours: never test it'); process.exit(2); }
const runs = Number(a.runs || 3);

const fails = [];
const fail = (what, why) => { fails.push(`${what}: ${why}`); console.log(`FAIL ${what}: ${why}`); };

async function req(path, { bypass = true, method = 'GET', body } = {}) {
  const headers = { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*' };
  if (bypass) headers['x-vercel-protection-bypass'] = secret;
  if (body) Object.assign(headers, { 'content-type': 'application/x-www-form-urlencoded', origin: base });
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(base + path, { method, body, headers, redirect: 'manual', signal: AbortSignal.timeout(30000) });
      const text = r.status >= 300 && r.status < 400 ? '' : await r.text();
      return { status: r.status, location: r.headers.get('location'), robots: r.headers.get('x-robots-tag'), body: text };
    } catch (e) {
      if (n >= 2) throw new Error(`${path}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 800 * (n + 1)));
    }
  }
}
const metaRobots = (html) => (html.match(/<meta[^>]+name=["']robots["'][^>]*>/i) || [''])[0].match(/content=["']([^"']*)["']/i)?.[1] ?? null;
const samePath = (p, q) => p.replace(/\/+$/, '') === q.replace(/\/+$/, '');

if (noSecret) await protectionOnly();

// 1. protected
console.log(`G9 on ${base}\n\n1. Without the bypass (should not show the site):`);
for (const [path, opt] of [['/', {}], ['/off-road-camp/', {}], ['/robots.txt', {}], ['/sitemap.xml', {}],
  ['/api/inbox/', { method: 'POST', body: '_form=newsletter&email=g9-protection-check%40example.invalid' }]]) {
  const r = await req(path, { bypass: false, ...opt });
  const showsSite = r.status === 200 || r.status === 303 || /RideX/.test(r.body) && !/vercel/i.test(r.body);
  console.log(`   ${pad((opt.method || 'GET') + ' ' + path, 30)} ${r.status}${r.location ? ' -> ' + r.location.replace(/\?.*/, '?…') : ''}`);
  if (showsSite) fail(path, `answers ${r.status} without the bypass: the preview is not protected`);
}

// 2. every old URL
console.log('\n2. Every URL in content/old-urls.json, with the bypass:');
const urls = oldUrls();
const pages = new Map(); // path -> { robots, meta, article }
const rows = await pool(urls, 6, async (u) => {
  let path = u.old;
  const hops = [];
  for (let n = 0; n <= MAX_HOPS; n++) {
    const r = await req(path);
    if (r.status >= 300 && r.status < 400) {
      const loc = new URL(r.location, base);
      hops.push(`${r.status} > ${loc.pathname}`);
      if (loc.host !== host) return { u, ok: false, hops, why: `redirects off the preview host to ${loc.host}` };
      if (u.old === u.new ? !samePath(loc.pathname, u.new) && n === 0 : false) {
        return { u, ok: false, hops, why: 'redirects although old = new' };
      }
      if (n === 0 && r.status !== 301 && r.status !== 308) return { u, ok: false, hops, why: `${r.status} is not permanent` };
      path = loc.pathname + loc.search;
      continue;
    }
    if (r.status !== 200) return { u, ok: false, hops: [...hops, String(r.status)], why: `ends in ${r.status}` };
    hops.push('200');
    pages.set(path, { robots: r.robots, meta: metaRobots(r.body), article: /property=["']og:type["'] content=["']article/.test(r.body) });
    if (!samePath(path, u.new)) return { u, ok: false, hops, why: `ends on ${path}, want ${u.new}` };
    if (u.old !== u.new && hops.length < 2) return { u, ok: false, hops, why: 'answers 200, want a redirect' };
    return { u, ok: true, hops };
  }
  return { u, ok: false, hops, why: 'too many redirects' };
});
for (const r of rows) {
  console.log(`   ${pad(r.u.old, 60)} ${pad(r.hops.join(' > '), 34)} ${r.ok ? 'ok' : 'FAIL ' + r.why}`);
  if (!r.ok) fails.push(`${r.u.old}: ${r.why}`);
}
const ok200 = rows.filter((r) => r.ok && r.u.old === r.u.new).length;
const ok301 = rows.filter((r) => r.ok && r.u.old !== r.u.new).length;
console.log(`   ${rows.filter((r) => r.ok).length}/${rows.length} ok (${ok200} answer 200, ${ok301} redirect correctly)`);

// 3. noindex on every page
console.log('\n3. Noindex on every page (old-URL map + sitemap + 404):');
const sm = await req('/sitemap.xml');
const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
for (const loc of locs) {
  if (pages.has(loc)) continue;
  const r = await req(loc);
  if (r.status !== 200) { fail(loc, `sitemap page answers ${r.status}`); continue; }
  pages.set(loc, { robots: r.robots, meta: metaRobots(r.body), article: /property=["']og:type["'] content=["']article/.test(r.body) });
}
const nf = await req('/g9-no-such-page/');
if (nf.status !== 404) fail('/g9-no-such-page/', `answers ${nf.status}, want 404`);
pages.set('/g9-no-such-page/ (404)', { robots: nf.robots, meta: metaRobots(nf.body) });
let noindexOk = 0;
for (const [p, v] of pages) {
  const good = /noindex/i.test(v.robots || '') && /noindex/i.test(v.meta || '');
  if (good) noindexOk++;
  else fail(p, `X-Robots-Tag "${v.robots}", meta robots "${v.meta}"`);
}
console.log(`   ${noindexOk}/${pages.size} pages carry both the X-Robots-Tag header and the robots meta with noindex`);
const sample = '/off-road-camp/';
console.log(`   sample ${sample}:  X-Robots-Tag: ${pages.get(sample)?.robots}  |  <meta name="robots" content="${pages.get(sample)?.meta}">`);

// 4. Lighthouse
if (!a['no-lighthouse']) {
  const article = urls.map((u) => u.new).find((p) => pages.get(p)?.article) || [...pages].find(([, v]) => v.article)?.[0];
  if (!article) fail('lighthouse', 'no article page found (og:type article)');
  await lighthouseAll([...LH_PAGES, ...(article ? [article] : [])]);
}

console.log(`\nG9 on ${base}: ${fails.length ? `${fails.length} failing` : 'all checks ok'} -> ${fails.length ? 'FAIL' : 'PASS'}`);
process.exit(fails.length ? 1 : 0);

/** --no-secret: every path must answer 401 or send to Vercel's sign-in; then exit. */
async function protectionOnly() {
  const paths = new Set(['/', '/robots.txt', '/sitemap.xml', '/g9-no-such-page/']);
  for (const u of oldUrls()) { paths.add(u.old); paths.add(u.new); }
  if (typeof a.built === 'string') {
    for (const f of readdirSync(a.built, { recursive: true })) {
      if (!statSync(join(a.built, f)).isFile()) continue;
      const rel = String(f).split(/[\\/]/).join('/');
      paths.add(encodeURI('/' + (rel.endsWith('index.html') ? rel.slice(0, -'index.html'.length) : rel)));
    }
  }
  const list = [...paths].sort().map((p) => [p, {}]);
  list.push(['/api/inbox/', { method: 'POST', body: '_form=newsletter&email=g9-protection-check%40example.invalid' }]);
  console.log(`G9 (no secret) on ${base}: ${list.length} requests, none may show the site`);
  const seen = new Map();
  await pool(list, 6, async ([path, opt]) => {
    const r = await req(path, { bypass: false, ...opt });
    const loc = r.location ? new URL(r.location, base) : null;
    const sso = r.status >= 300 && r.status < 400 && loc?.host === 'vercel.com' && loc.pathname.startsWith('/sso-api');
    const key = r.status === 401 ? '401' : `${r.status}${loc ? ` -> ${loc.host}${loc.pathname}` : ''}`;
    seen.set(key, (seen.get(key) || 0) + 1);
    if (!sso && r.status !== 401) fail(`${opt.method || 'GET'} ${path}`, `answers ${key} without the bypass`);
  });
  for (const [k, n] of [...seen].sort((x, y) => y[1] - x[1])) console.log(`   ${pad(String(n), 4)} x ${k}`);
  console.log(`\nG9 (no secret) on ${base}: ${fails.length ? `${fails.length} failing -> FAIL` : `all ${list.length} protected -> PASS`}`);
  process.exit(fails.length ? 1 : 0);
}

/** Vercel's bypass cookie for this preview host, asked for with the header, never in a URL. */
async function bypassCookies() {
  const r = await fetch(base + '/', { redirect: 'manual', headers: { 'user-agent': UA,
    'x-vercel-protection-bypass': secret, 'x-vercel-set-bypass-cookie': 'true' } });
  const list = r.headers.getSetCookie().map((c) => {
    const [nv, ...attrs] = c.split(';').map((s) => s.trim());
    const i = nv.indexOf('=');
    const same = attrs.find((x) => /^samesite=/i.test(x))?.split('=')[1] || 'Lax';
    return { name: nv.slice(0, i), value: nv.slice(i + 1), domain: host, path: '/', secure: true, httpOnly: true,
      sameSite: same[0].toUpperCase() + same.slice(1).toLowerCase() };
  });
  if (!list.length) throw new Error(`no bypass cookie came back (status ${r.status})`);
  return list;
}

async function cdp(port, method, params) {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const out = await new Promise((ok, no) => {
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) d.error ? no(new Error(d.error.message)) : ok(d.result); };
    ws.send(JSON.stringify({ id: 1, method, params }));
  });
  ws.close();
  return out;
}

async function lighthouseAll(paths) {
  let lighthouse, launch;
  try {
    ({ default: lighthouse } = await import('lighthouse'));
    ({ launch } = await import('chrome-launcher'));
  } catch (e) {
    fail('lighthouse', `not installed (npm install): ${e.message}`);
    return;
  }
  try {
    const cookies = await bypassCookies();
    if (a.out) mkdirSync(a.out, { recursive: true });
    const out = [];
    for (const path of paths) {
      const url = base + path;
      const got = [];
      for (let n = 0; n < runs; n++) {
        // a fresh Chrome per run: empty cache, and the bypass cookie is the only thing set
        const chrome = await launch({ chromeFlags: ['--headless=new'] });
        try {
          await cdp(chrome.port, 'Storage.setCookies', { cookies });
          const r = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error',
            onlyCategories: Object.keys(TARGETS), disableStorageReset: true });
          if (r.lhr.runtimeError) { fail(url, `Lighthouse: ${r.lhr.runtimeError.code} ${r.lhr.runtimeError.message}`); break; }
          if (r.lhr.finalDisplayedUrl.replace(/\/+$/, '') !== url.replace(/\/+$/, '')) { fail(url, `Lighthouse ended on ${r.lhr.finalDisplayedUrl}`); break; }
          got.push(r);
        } finally {
          await chrome.kill();
        }
      }
      if (!got.length) continue;
      got.sort((x, y) => x.lhr.categories.performance.score - y.lhr.categories.performance.score);
      const med = got[Math.floor((got.length - 1) / 2)];
      const lhr = med.lhr;
      if (a.out) writeFileSync(join(a.out, `lh-${path === '/' ? 'home' : path.replace(/\//g, '')}.json`), med.report);
      const sc = Object.fromEntries(Object.keys(TARGETS).map((k) => [k, Math.round(lhr.categories[k].score * 100)]));
      const weak = (k) => lhr.categories[k].auditRefs
        .filter((r) => r.weight > 0 && lhr.audits[r.id].score !== null && lhr.audits[r.id].score < 1).map((r) => r.id);
      out.push({ path, sc, seoMiss: weak('seo'), lcp: lhr.audits['largest-contentful-paint'].displayValue,
        cls: lhr.audits['cumulative-layout-shift'].displayValue, tbt: lhr.audits['total-blocking-time'].displayValue,
        all: got.map((g) => Math.round(g.lhr.categories.performance.score * 100)) });
      for (const [k, t] of Object.entries(TARGETS)) {
        if (k === 'seo') {
          const other = weak('seo').filter((id) => !EXPECTED_ON_PREVIEW.has(id));
          if (other.length) fail(url, `SEO audits failing besides is-crawlable: ${other.join(', ')}`);
          if (!weak('seo').includes('is-crawlable')) fail(url, 'is-crawlable passes: the noindex did not reach Lighthouse');
          continue;
        }
        if (sc[k] < t) fail(url, `${lhr.categories[k].title} ${sc[k]} < ${t}: ${weak(k).join(', ')}`);
      }
    }
    console.log(`\n4. Lighthouse ${createRequire(import.meta.url)('lighthouse/package.json').version} mobile on the preview URL, median of ${runs} by Performance (all runs in brackets):`);
    console.log(`   ${pad('page', 58)} ${pad('Perf', 5)} ${pad('A11y', 5)} ${pad('BP', 5)} ${pad('SEO', 5)} LCP / TBT / CLS`);
    for (const r of out) {
      console.log(`   ${pad(r.path, 58)} ${pad(r.sc.performance, 5)} ${pad(r.sc.accessibility, 5)} ${pad(r.sc['best-practices'], 5)} ` +
        `${pad(r.sc.seo, 5)} ${r.lcp} / ${r.tbt} / ${r.cls}  [${r.all.join(' ')}]${r.seoMiss.length ? '  SEO misses: ' + r.seoMiss.join(', ') : ''}`);
    }
    console.log('   targets: performance 90, accessibility 95, best-practices 95; SEO: all audits but is-crawlable (noindex on purpose)');
  } catch (e) {
    fail('lighthouse', e.stack || e.message);
  }
}
