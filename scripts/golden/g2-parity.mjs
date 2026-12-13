#!/usr/bin/env node
// G2 parity: the facts of every old ridex.ro page must still be there.
//
//   node scripts/golden/g2-parity.mjs --extract            read the live old site, freeze the facts
//                                                          into scripts/golden/g2-facts.json
//   node scripts/golden/g2-parity.mjs --table              print the frozen facts, per page
//   node scripts/golden/g2-parity.mjs --base URL           check the facts on a site, each old page
//                                                          at its new path (content/old-urls.json)
//   node scripts/golden/g2-parity.mjs --base URL --paths old   ... at its old path instead
//   node scripts/golden/g2-parity.mjs --content            check the facts in content/ (data side)
//
// Facts: page and article titles, prices, dates, place counts, instructor names, YouTube video
// ids and titles, e-mails, company ids and form fields. Text is compared without case,
// diacritics, thousands separators or spacing differences. Exit code 1 when any fact is missing.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT, OLD_SITE, args, oldUrls, get, pool, joinUrl, htmlText, htmlRaw, decodeEntities,
  norm, hay, contains, pad,
} from './lib.mjs';

const FACTS_FILE = join(ROOT, 'scripts', 'golden', 'g2-facts.json');
const KINDS = ['title', 'article', 'price', 'date', 'places', 'person', 'video', 'video-title',
  'email', 'company', 'field'];
const MONTHS = 'ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie '
  + 'noiembrie decembrie';
const MONTH_RE = MONTHS.split(' ').join('|');

const strip = (s) => decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function mainArea(h) {
  const i = h.indexOf('class="td-main-content-wrap');
  if (i < 0) return h;
  const j = h.indexOf('class="td-footer-template-wrap', i);
  return h.slice(h.lastIndexOf('<', i), j > 0 ? h.lastIndexOf('<', j) : h.length);
}

/** The facts of one old page. */
export function extractFacts(html, entry) {
  const main = mainArea(html);
  const text = htmlText(main);
  const raw = htmlRaw(main);
  const facts = new Map();
  const add = (kind, value, alts) => {
    value = String(value || '').replace(/\s+/g, ' ').trim();
    if (!value) return;
    const key = `${kind}|${norm(value)}`;
    if (!facts.has(key)) facts.set(key, alts ? { kind, value, alts } : { kind, value });
  };
  const post = entry.kind === 'post';

  // A page that moves (301) keeps its content, not its own name: no title facts for it.
  if (entry.new === entry.old) {
    const doc = html.match(/<title>([\s\S]*?)<\/title>/i);
    if (doc && !post) add('title', strip(doc[1]).replace(/\s+[\u2022|\u2013-]\s+RideX$/, ''));
    for (const m of main.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)) add(post ? 'article' : 'title', strip(m[1]));
  }
  if (!post) {
    for (const m of main.matchAll(/<h3 class="entry-title[^"]*">\s*<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const t = m[1].match(/\btitle="([^"]*)"/);
      add('article', t ? decodeEntities(t[1]) : strip(m[2]));
    }
  } else {
    const t = main.match(/<time\b[^>]*datetime="(\d{4})-(\d\d)-(\d\d)[^"]*"[^>]*>([\s\S]*?)<\/time>/i);
    if (t) {
      const [, y, mo, d, shown] = t;
      const month = MONTHS.split(' ')[Number(mo) - 1];
      add('date', strip(shown), [`${y}-${mo}-${d}`, `${Number(d)} ${month} ${y}`, `${d}.${mo}.${y}`]);
    }
  }
  for (const m of text.matchAll(/\b\d{1,3}(?:[. ]\d{3})*(?:,\d{1,2})?\s*(?:RON|LEI|EUR|€)(?!\p{L})/giu)) add('price', m[0]);
  for (const m of text.matchAll(new RegExp(`\\b\\d{1,2}(?:\\s*[-–—]\\s*\\d{1,2})?\\s+(?:${MONTH_RE})(?:\\s+\\d{4})?(?!\\p{L})`, 'giu'))) add('date', m[0]);
  for (const m of text.matchAll(/\b\d+\s+loc(?:uri)?(?!\p{L})/giu)) add('places', m[0]);

  for (const col of main.split(/(?=<div class="vc_column_inner )/)) {
    const name = col.match(/<h3 class="tdm-title tdm-title-sm">([\s\S]*?)<\/h3>/);
    const role = col.match(/<p class="tdm-descr">([\s\S]*?)<\/div>/);
    if (name && role && col.includes('data-img-url=') && /instructor|fondator|ceo/i.test(strip(role[1]))) add('person', strip(name[1]));
  }
  const ids = new Set();
  for (const re of [/data-video-id="([\w-]{11})"/g, /youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)([\w-]{11})/g, /youtu\.be\/([\w-]{11})/g]) {
    for (const m of raw.matchAll(re)) ids.add(m[1]);
  }
  for (const id of ids) add('video', id);
  for (const m of main.matchAll(/class="td_video_title">([\s\S]*?)<\/div>/g)) add('video-title', strip(m[1]));

  for (const m of (text + '\n' + raw).matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi)) {
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(m[0])) add('email', m[0].replace(/\.$/, ''));
  }
  for (const m of text.matchAll(/\bRO\s?\d{6,10}\b|\bJ\d{2}\/\d+\/\d{4}\b/g)) add('company', m[0]);

  const decoys = new Set([...html.matchAll(/#wpforms-(\d+-field_\d+)-container\s*\{\s*position:\s*absolute/g)].map((m) => m[1]));
  for (const m of main.matchAll(/<(label|legend) class="wpforms-field-label[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)) {
    const box = main.slice(0, m.index).match(/.*id="wpforms-(\d+-field_\d+)-container"/s);
    if (box && decoys.has(box[1])) continue;
    add('field', strip(m[2].replace(/<span class="wpforms-required-label"[\s\S]*?<\/span>/g, '')));
  }
  for (const f of main.matchAll(/<form\b[^>]*id="sib-form"[\s\S]*?<\/form>/g)) {
    for (const i of f[0].matchAll(/<input\b[^>]*>/g)) {
      const cls = i[0].match(/class="([^"]*)"/);
      const ph = i[0].match(/placeholder="([^"]*)"/);
      if (ph && !(cls && /input--hidden/.test(cls[1])) && !/type="hidden"/.test(i[0])) add('field', decodeEntities(ph[1]));
    }
  }
  return [...facts.values()];
}

function loadFacts() {
  if (!existsSync(FACTS_FILE)) throw new Error('No frozen facts yet: run with --extract first.');
  return JSON.parse(readFileSync(FACTS_FILE, 'utf8'));
}

function table(pages) {
  const short = { title: 'title', article: 'article', price: 'price', date: 'date', places: 'places',
    person: 'person', video: 'video', 'video-title': 'vidtitle', email: 'email', company: 'company',
    field: 'field' };
  const w = Math.max(...pages.map((p) => p.old.length), 4) + 1;
  const head = pad('page', w) + KINDS.map((k) => pad(short[k], short[k].length + 1)).join('') + 'total';
  const lines = [head, '-'.repeat(head.length)];
  const sum = Object.fromEntries(KINDS.map((k) => [k, 0]));
  for (const p of pages) {
    const c = Object.fromEntries(KINDS.map((k) => [k, 0]));
    for (const f of p.facts) c[f.kind]++;
    KINDS.forEach((k) => { sum[k] += c[k]; });
    lines.push(pad(p.old, w) + KINDS.map((k) => pad(c[k] || '.', short[k].length + 1)).join('') + p.facts.length);
  }
  lines.push('-'.repeat(head.length));
  lines.push(pad(`${pages.length} pages`, w) + KINDS.map((k) => pad(sum[k], short[k].length + 1)).join('')
    + pages.reduce((n, p) => n + p.facts.length, 0));
  return lines.join('\n');
}

async function extract(from) {
  const map = oldUrls();
  const pages = await pool(map, 4, async (e) => {
    const r = await get(joinUrl(from, e.old));
    if (r.status !== 200) throw new Error(`${e.old}: HTTP ${r.status}`);
    return { old: e.old, new: e.new, kind: e.kind, facts: extractFacts(r.body, e) };
  });
  const out = {
    note: 'Facts of every old ridex.ro page, frozen from the live site by g2-parity.mjs --extract. '
      + 'The new site must show each one on the page at "new".',
    source: from, extracted: new Date().toISOString().slice(0, 10), pages,
  };
  writeFileSync(FACTS_FILE, JSON.stringify(out, null, 2) + '\n');
  console.log(table(pages));
  console.log(`\nwrote ${FACTS_FILE.replace(ROOT + '/', '')}`);
}

function flatten(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => flatten(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => flatten(x, out));
  return out;
}

function report(results, where) {
  let total = 0; let found = 0;
  const w = Math.max(...results.map((r) => r.old.length), 4) + 1;
  const w2 = Math.max(...results.map((r) => r.at.length), 10) + 1;
  console.log(pad('page', w) + pad('checked at', w2) + 'found');
  for (const r of results) {
    total += r.facts.length; found += r.facts.length - r.missing.length;
    const mark = r.error ? `ERROR ${r.error}` : `${r.facts.length - r.missing.length}/${r.facts.length}`
      + (r.missing.length ? '  MISSING' : '');
    console.log(pad(r.old, w) + pad(r.at, w2) + mark);
  }
  const miss = results.filter((r) => r.missing.length || r.error);
  for (const r of miss) {
    for (const f of r.missing) console.log(`  missing on ${r.at}: [${f.kind}] ${f.value}`);
  }
  const pct = total ? (100 * found / total) : 0;
  console.log(`\nG2 ${where}: ${found}/${total} facts found (${pct.toFixed(1)}%) on ${results.length} pages`
    + ` -> ${found === total && !results.some((r) => r.error) ? 'PASS' : 'FAIL'}`);
  return found === total && !results.some((r) => r.error);
}

const missingIn = (h, facts) => facts.filter((f) => ![f.value, ...(f.alts || [])].some((v) => contains(h, v)));

async function checkSite(base, paths) {
  const { pages } = loadFacts();
  const cache = new Map();
  const results = await pool(pages, 4, async (p) => {
    const at = paths === 'old' ? p.old : p.new;
    try {
      if (!cache.has(at)) cache.set(at, get(joinUrl(base, at)));
      const r = await cache.get(at);
      if (r.status !== 200) return { ...p, at, missing: p.facts, error: `HTTP ${r.status}` };
      const h = hay(htmlText(r.body), htmlRaw(r.body));
      return { ...p, at, missing: missingIn(h, p.facts) };
    } catch (e) {
      return { ...p, at, missing: p.facts, error: e.message };
    }
  });
  return report(results, `on ${base} (${paths} paths)`);
}

function checkContent() {
  const { pages } = loadFacts();
  const byOld = new Map(oldUrls().map((e) => [e.old, e]));
  const dataDir = join(ROOT, 'content', 'data');
  const data = readdirSync(dataDir).filter((f) => f.endsWith('.json'))
    .map((f) => flatten(JSON.parse(readFileSync(join(dataDir, f), 'utf8'))).join('\n')).join('\n');
  const md = (s) => s.replace(/\\([\\`*_{}[\]()#+\-.!|<>])/g, '$1').replace(/\*+/g, '');
  const results = pages.map((p) => {
    const e = byOld.get(p.old);
    const file = e && e.file;
    if (!file || !existsSync(join(ROOT, file))) return { ...p, at: file || '(no file)', missing: p.facts, error: 'no content file' };
    const own = md(readFileSync(join(ROOT, file), 'utf8'));
    return { ...p, at: file.replace('content/', ''), missing: missingIn(hay(own, data), p.facts),
      onlyInData: p.facts.filter((f) => ![f.value, ...(f.alts || [])].some((v) => contains(hay(own), v))).length };
  });
  const ok = report(results, 'in content/ (page file + content/data/*.json)');
  const od = results.reduce((n, r) => n + (r.onlyInData || 0), 0);
  console.log(`(${od} of the found facts stand only in content/data/*.json, not in the page file)`);
  return ok;
}

const a = args();
let ok = true;
if (a.extract) await extract(typeof a.from === 'string' ? a.from : OLD_SITE);
else if (a.table) console.log(table(loadFacts().pages));
else if (a.content) ok = checkContent();
else if (typeof a.base === 'string') ok = await checkSite(a.base, a.paths === 'old' ? 'old' : 'new');
else {
  console.log('usage: g2-parity.mjs --extract [--from URL] | --table | --content | --base URL [--paths old|new]');
  ok = false;
}
process.exit(ok ? 0 : 1);
