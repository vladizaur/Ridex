#!/usr/bin/env node
// G5: search basics on every page of the site at a base URL, then Lighthouse (mobile) on four pages.
//
//   node scripts/golden/g5-seo.mjs --base http://127.0.0.1:4321 [--runs 3] [--out DIR] [--no-lighthouse]
//
// Page checks, on every page that answers 200 (sitemap + old-site map + form confirmation pages +
// every page they link to), and on the 404 page (answers 404, noindex, no canonical):
//   lang="ro"; one non-empty <title> and description, both unique across the site; one <h1>;
//   robots meta; canonical = https://www.ridex.ro<path>; og:title/description/url/image/image:alt,
//   twitter:card summary_large_image; the og:image answers as a 1200x630 JPEG; an alt on every <img>
//   (alt="" marks a decorative picture and is listed).
//   sitemap.xml lists exactly the indexable pages (none with noindex); robots.txt points to it and
//   lets GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended in.
//
// Lighthouse: home, /off-road-camp/, /ridex-transylvania-tour/ and the first article, mobile,
// median of --runs runs (default 3). Pages are loaded as https://www.ridex.ro/<path>: a local HTTPS
// proxy in front of --base answers for that name (Chrome maps the name to it; the certificate is
// made for this run in a temp folder and deleted after), so the canonical audit sees its own host.
// Targets: SEO 100, Accessibility >= 95, Best Practices >= 95, Performance >= 90.
// --out DIR keeps each median report as JSON. Needs the lighthouse devDependency and Google Chrome.
//
// Exit code 1 when any check fails.
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createPublicKey, createHash } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { args, get, joinUrl, pool, pad } from './lib.mjs';
import { crawl, ORIGIN, MISSING } from './g5-site.mjs';

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'];
const TARGETS = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 100 };
const LH_PAGES = ['/', '/off-road-camp/', '/ridex-transylvania-tour/'];

const a = args();
const base = (typeof a.base === 'string' ? a.base : '').replace(/\/+$/, '');
if (!base) {
  console.error('usage: g5-seo.mjs --base URL [--runs N] [--out DIR] [--no-lighthouse]');
  process.exit(2);
}
const runs = Math.max(1, Number(a.runs) || 3);

const fails = [];
const fail = (where, what) => fails.push(`${where}: ${what}`);

// ---------- pages ----------
const { pages, sitemap, notFound } = await crawl(base);
const byTitle = new Map();
const byDesc = new Map();
const ogImages = new Set();
const decorative = new Set();
for (const [path, { head: h }] of pages) {
  const want = ORIGIN + path;
  if (h.lang !== 'ro') fail(path, `lang is "${h.lang}", not "ro"`);
  if (h.titles.length !== 1 || !h.title) fail(path, `${h.titles.length} <title>`);
  if (!h.description) fail(path, 'no meta description');
  if (h.h1 !== 1) fail(path, `${h.h1} <h1>`);
  if (!h.robots) fail(path, 'no meta robots');
  if (h.canonical.length !== 1 || h.canonical[0] !== want) fail(path, `canonical ${JSON.stringify(h.canonical)}, want ${want}`);
  for (const k of ['title', 'description', 'image', 'imageAlt', 'type', 'locale']) if (!h.og[k]) fail(path, `no og:${k}`);
  if (h.og.url !== want) fail(path, `og:url ${h.og.url}`);
  if (h.og.locale && h.og.locale !== 'ro_RO') fail(path, `og:locale ${h.og.locale}`);
  if (h.twitter.card !== 'summary_large_image') fail(path, `twitter:card ${h.twitter.card}`);
  if (h.og.image && !h.og.image.startsWith(`${ORIGIN}/og/`)) fail(path, `og:image not under ${ORIGIN}/og/: ${h.og.image}`);
  if (h.og.image) ogImages.add(h.og.image);
  // every <img> has an alt; alt="" marks a decorative picture (a post card's thumbnail beside its title)
  h.imgs.forEach((img, i) => {
    if (!('alt' in img)) fail(path, `img ${img.src || i} has no alt`);
    else if (!img.alt.trim()) decorative.add(img.src);
  });
  (byTitle.get(h.title) || byTitle.set(h.title, []).get(h.title)).push(path);
  (byDesc.get(h.description) || byDesc.set(h.description, []).get(h.description)).push(path);
}
// the 404 page: answers 404, noindex, its own title, no canonical
{
  const h = notFound.head;
  const where = `${MISSING} (404 page)`;
  if (notFound.status !== 404) fail(where, `answers ${notFound.status}, not 404`);
  if (h.lang !== 'ro') fail(where, `lang is "${h.lang}"`);
  if (h.titles.length !== 1 || !h.title || !h.description) fail(where, 'no title or description');
  if (h.h1 !== 1) fail(where, `${h.h1} <h1>`);
  if (h.index) fail(where, 'is not noindex');
  if (h.canonical.length) fail(where, `has a canonical ${h.canonical}`);
  (byTitle.get(h.title) || byTitle.set(h.title, []).get(h.title)).push('404');
}
for (const [t, ps] of byTitle) if (ps.length > 1) fail(ps.join(', '), `same title "${t}"`);
for (const [d, ps] of byDesc) if (ps.length > 1) fail(ps.join(', '), `same description "${d.slice(0, 60)}…"`);

// og images: each one answers, as a 1200x630 JPEG
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  for (let o = 2; o + 9 < buf.length;) {
    if (buf[o] !== 0xff) return null;
    const m = buf[o + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(o + 5), w: buf.readUInt16BE(o + 7) };
    o += 2 + buf.readUInt16BE(o + 2);
  }
  return null;
}
await pool([...ogImages], 6, async (u) => {
  const r = await fetch(joinUrl(base, new URL(u).pathname));
  const buf = Buffer.from(await r.arrayBuffer());
  const s = r.status === 200 ? jpegSize(buf) : null;
  if (!s || s.w !== 1200 || s.h !== 630) fail(u, `answers ${r.status}, ${s ? `${s.w}x${s.h}` : 'not a JPEG'}`);
});

// sitemap: exactly the indexable pages
const indexable = [...pages].filter(([, p]) => p.head.index).map(([path]) => path);
const inMap = new Set();
if (sitemap.status !== 200) fail('/sitemap.xml', `answers ${sitemap.status}`);
for (const loc of sitemap.locs) {
  const path = loc.startsWith(ORIGIN) ? loc.slice(ORIGIN.length) || '/' : null;
  if (!path) { fail('/sitemap.xml', `loc not on ${ORIGIN}: ${loc}`); continue; }
  if (inMap.has(path)) fail('/sitemap.xml', `listed twice: ${loc}`);
  inMap.add(path);
  const p = pages.get(path);
  if (!p) fail('/sitemap.xml', `${loc} is not a page that answers 200`);
  else if (!p.head.index) fail('/sitemap.xml', `${loc} is noindex`);
}
for (const path of indexable) if (!inMap.has(path)) fail('/sitemap.xml', `indexable page missing: ${path}`);

// robots.txt
const rb = await get(joinUrl(base, '/robots.txt'));
const groups = [];
for (const line of (rb.status === 200 ? rb.body : '').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean)) {
  const [k, ...v] = line.split(':');
  const key = k.trim().toLowerCase();
  const val = v.join(':').trim();
  if (key === 'user-agent') {
    if (!groups.length || groups.at(-1).rules.length) groups.push({ agents: [], rules: [] });
    groups.at(-1).agents.push(val);
  } else if (key === 'allow' || key === 'disallow') groups.at(-1)?.rules.push({ key, val });
  else if (key === 'sitemap') groups.sitemap = val;
}
if (rb.status !== 200) fail('/robots.txt', `answers ${rb.status}`);
if (groups.sitemap !== `${ORIGIN}/sitemap.xml`) fail('/robots.txt', `Sitemap is ${groups.sitemap}`);
for (const bot of [...AI_BOTS, '*']) {
  const g = groups.find((x) => x.agents.some((n) => n.toLowerCase() === bot.toLowerCase()));
  if (!g) { fail('/robots.txt', `no group for ${bot}`); continue; }
  if (!g.rules.some((r) => r.key === 'allow' && r.val === '/')) fail('/robots.txt', `${bot} has no "Allow: /"`);
  if (g.rules.some((r) => r.key === 'disallow' && r.val === '/')) fail('/robots.txt', `${bot} is shut out`);
}

const pageFails = fails.length;
console.log(`G5 pages: ${pages.size} pages, ${indexable.length} indexable, ${sitemap.locs.length} in sitemap.xml, ` +
  `${ogImages.size} OG images, ${[...pages.values()].reduce((n, p) => n + p.head.imgs.length, 0)} <img> (all with alt; ` +
  `${decorative.size} decorative with alt="": ${[...decorative].map((u) => u.split('/').pop()).join(', ') || 'none'}); ${pageFails} problems`);

// ---------- Lighthouse ----------
const article = [...pages].find(([, p]) => p.head.og.type === 'article')?.[0];
if (!a['no-lighthouse']) {
  if (!article) fail('lighthouse', 'no article page found (og:type article)');
  await lighthouseAll([...LH_PAGES, ...(article ? [article] : [])]);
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
  const tmp = mkdtempSync(join(tmpdir(), 'ridex-g5-'));
  let proxy, chrome;
  try {
    // a certificate for www.ridex.ro, for this run only
    writeFileSync(join(tmp, 'req.cnf'), [
      '[req]', 'distinguished_name=dn', 'x509_extensions=ext', 'prompt=no',
      '[dn]', 'CN=www.ridex.ro',
      '[ext]', 'subjectAltName=DNS:www.ridex.ro', 'basicConstraints=CA:FALSE',
      'keyUsage=digitalSignature,keyEncipherment', 'extendedKeyUsage=serverAuth', '',
    ].join('\n'));
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
      '-keyout', join(tmp, 'key.pem'), '-out', join(tmp, 'cert.pem'), '-config', join(tmp, 'req.cnf')], { stdio: 'ignore' });
    const key = readFileSync(join(tmp, 'key.pem'));
    const cert = readFileSync(join(tmp, 'cert.pem'));
    const spki = createHash('sha256').update(createPublicKey(cert).export({ type: 'spki', format: 'der' })).digest('base64');

    // https://www.ridex.ro -> base, as it is (no compression or caching added)
    const up = new URL(base);
    proxy = https.createServer({ key, cert }, (req, res) => {
      const out = http.request({ host: up.hostname, port: up.port, path: req.url, method: req.method,
        headers: { ...req.headers, host: up.host } }, (r) => {
        const h = { ...r.headers };
        if (h.location) h.location = h.location.replace(base, ORIGIN);
        res.writeHead(r.statusCode, h);
        r.pipe(res);
      });
      out.on('error', () => { res.writeHead(502); res.end(); });
      req.pipe(out);
    });
    await new Promise((ok) => proxy.listen(0, '127.0.0.1', ok));
    const port = proxy.address().port;

    chrome = await launch({ chromeFlags: [
      '--headless=new',
      `--host-resolver-rules=MAP www.ridex.ro:443 127.0.0.1:${port}`,
      `--ignore-certificate-errors-spki-list=${spki}`,
    ] });

    if (a.out) mkdirSync(a.out, { recursive: true });
    const rows = [];
    for (const path of paths) {
      const url = ORIGIN + path;
      const got = [];
      for (let n = 0; n < runs; n++) {
        const r = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error',
          onlyCategories: Object.keys(TARGETS) });
        if (r.lhr.runtimeError) { fail(url, `Lighthouse: ${r.lhr.runtimeError.code} ${r.lhr.runtimeError.message}`); break; }
        got.push(r);
      }
      if (!got.length) continue;
      // median run by Performance score, as Lighthouse's own computeMedianRun does for one metric set
      got.sort((x, y) => x.lhr.categories.performance.score - y.lhr.categories.performance.score);
      const med = got[Math.floor((got.length - 1) / 2)];
      const lhr = med.lhr;
      if (a.out) writeFileSync(join(a.out, `lh-${path === '/' ? 'home' : path.replace(/\//g, '')}.json`), med.report);
      const sc = Object.fromEntries(Object.keys(TARGETS).map((k) => [k, Math.round(lhr.categories[k].score * 100)]));
      rows.push({ path, sc, lcp: lhr.audits['largest-contentful-paint'].displayValue, cls: lhr.audits['cumulative-layout-shift'].displayValue,
        tbt: lhr.audits['total-blocking-time'].displayValue, all: got.map((g) => Math.round(g.lhr.categories.performance.score * 100)) });
      for (const [k, t] of Object.entries(TARGETS)) {
        if (sc[k] >= t) continue;
        const weak = lhr.categories[k].auditRefs
          .filter((r) => r.weight > 0 && lhr.audits[r.id].score !== null && lhr.audits[r.id].score < 1)
          .map((r) => `${r.id} (${lhr.audits[r.id].displayValue || lhr.audits[r.id].score})`);
        fail(url, `${lhr.categories[k].title} ${sc[k]} < ${t}: ${weak.join(', ')}`);
      }
    }
    console.log(`\nLighthouse ${lighthouseVersion()} mobile, median of ${runs} by Performance (all runs in brackets):`);
    console.log(`${pad('page', 58)} ${pad('Perf', 5)} ${pad('A11y', 5)} ${pad('BP', 5)} ${pad('SEO', 5)} LCP / TBT / CLS`);
    for (const r of rows) {
      console.log(`${pad(r.path, 58)} ${pad(r.sc.performance, 5)} ${pad(r.sc.accessibility, 5)} ${pad(r.sc['best-practices'], 5)} ` +
        `${pad(r.sc.seo, 5)} ${r.lcp} / ${r.tbt} / ${r.cls}  [${r.all.join(' ')}]`);
    }
    console.log(`targets: ${Object.entries(TARGETS).map(([k, t]) => `${k} ${t}`).join(', ')}`);
  } catch (e) {
    fail('lighthouse', e.stack || e.message);
  } finally {
    if (chrome) await chrome.kill();
    if (proxy) await new Promise((ok) => proxy.close(ok));
    rmSync(tmp, { recursive: true, force: true });
  }
}

function lighthouseVersion() {
  try { return createRequire(import.meta.url)('lighthouse/package.json').version; } catch { return ''; }
}

console.log('');
for (const f of fails) console.log(`FAIL ${f}`);
console.log(fails.length ? `G5: ${fails.length} problems` : 'G5: all checks pass');
process.exit(fails.length ? 1 : 0);
