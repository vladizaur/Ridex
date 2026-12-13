#!/usr/bin/env node
// G7: 12 real rider questions get a direct answer from the site at a base URL.
// Plain Node (18+), no packages.
//
//   node scripts/golden/g7-answers.mjs --base http://127.0.0.1:4321
//
// For each question, on the page a rider (or an AI assistant) would land on:
//   - the "Întrebări frecvente" block (#intrebari) has the matching question, and the facts
//     stand in the FIRST TWO SENTENCES of its answer (answer first, no preamble);
//   - the page's FAQPage JSON-LD carries the same question and answer;
//   - /llms.txt carries the same question with the facts in the first two sentences.
// Also: every page in sitemap.xml is in /llms.txt with a one-line summary and in /llms-full.txt,
// and robots.txt (printed in full) lets the AI crawlers in and points to the sitemap.
// Facts are compared after norm() (no diacritics, 1.950 = 1950, one kind of dash).
// Exit code 1 when anything fails.
import { args, get, joinUrl, htmlText, norm, hay, contains, decodeEntities } from './lib.mjs';
import { jsonLd, sitemapLocs, ORIGIN } from './g5-site.mjs';

/** Questions as riders ask them; `match` picks the FAQ entry (all words, after norm); `facts` must be answered. */
const QUESTIONS = [
  { ask: 'Cât costă cursul de off-road?', page: '/off-road-camp/', match: ['cat costa', 'off-road camp'], facts: ['1.950 RON'] },
  { ask: 'Când sunt cursurile off-road anul acesta?', page: '/off-road-camp/', match: ['cand', 'off-road camp', '2026'], facts: ['29 - 31 mai', '26 - 28 iunie'] },
  { ask: 'Câți cursanți sunt într-o grupă la off-road?', page: '/off-road-camp/', match: ['cate locuri', 'off-road camp'], facts: ['15 locuri'] },
  { ask: 'Unde se ține cursul de off-road?', page: '/off-road-camp/', match: ['unde', 'off-road camp'], facts: ['Zărnești', 'Brașov'] },
  { ask: 'Ce permis îmi trebuie ca să vin la off-road?', page: '/off-road-camp/', match: ['permis', 'off-road camp'], facts: ['permis de conducere categoria A'] },
  { ask: 'Cât costă o zi de cornering pe circuit?', page: '/cornering-experience/', match: ['cat costa', 'cornering'], facts: ['1.490 RON'] },
  { ask: 'Ce date are Cornering Experience?', page: '/cornering-experience/', match: ['cand', 'cornering', '2026'], facts: ['19 mai', '2 iunie', '9 iunie', '30 iunie'] },
  { ask: 'Pe ce circuit e Cornering Experience?', page: '/cornering-experience/', match: ['unde', 'cornering'], facts: ['Motor Park', 'Adâncata'] },
  { ask: 'Cât costă Classic Tour cu cameră single și cu cameră dublă?', page: '/classic-tour/', match: ['cat costa', 'classic tour'], facts: ['1.990 RON', '2.450 RON', 'single', 'dublă'] },
  { ask: 'Cât costă turul off-road prin Transilvania?', page: '/ridex-transylvania-tour/', match: ['cat costa', 'transylvania tour'], facts: ['5.950 RON'] },
  { ask: 'Cine sunt instructorii de la RideX?', page: '/', match: ['instructorii'], facts: ['Matei Albulescu', 'Sanyi Kovacs', 'Ștefan Tomiță', 'Ovidiu Morar', 'Andrei Dicu', 'Flaviu Olinca'] },
  { ask: 'Cum mă înscriu la un curs și cum plătesc?', page: '/', match: ['inscriu', 'platesc'], facts: ['formularul de înscriere', 'transfer bancar (OP)'] },
];

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'];
const ABBR = /(?:^|\s)(jud|nr|str|ex|ap|bl|sc|et|tel|cca|max|min)$/i;

const a = args();
const base = (typeof a.base === 'string' ? a.base : '').replace(/\/+$/, '');
if (!base) {
  console.error('usage: g7-answers.mjs --base URL');
  process.exit(2);
}

/** The first n sentences: a sentence ends at . ! ? before a space and a capital or digit, not after an abbreviation. */
function firstSentences(text, n = 2) {
  const s = String(text).replace(/\s+/g, ' ').trim();
  let count = 0;
  const re = /[.!?](?=\s+[\p{Lu}\d„"])/gu;
  for (let m; (m = re.exec(s));) {
    if (ABBR.test(s.slice(0, m.index))) continue;
    if (++count === n) return s.slice(0, m.index + 1);
  }
  return s;
}
const pick = (list, words) => list.find((x) => words.every((w) => norm(x.q).includes(norm(w))));
const missing = (text, facts) => facts.filter((f) => !contains(hay(text), f));

const fails = [];
const pages = new Map();
for (const p of new Set(QUESTIONS.map((q) => q.page))) {
  const r = await get(joinUrl(base, p), { redirect: 'manual' });
  if (r.status !== 200) { fails.push(`${p} answers ${r.status}`); continue; }
  const html = r.body;
  const block = html.match(/<section\b[^>]*\bid="intrebari"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
  const faq = [...block.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/g)].map(([, d]) => ({
    q: htmlText(d.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? ''),
    a: htmlText(d.replace(/<summary\b[^>]*>[\s\S]*?<\/summary>/, '')),
  }));
  const ld = [];
  for (const b of jsonLd(html)) {
    if (!b.ok) continue;
    for (const n of [].concat(b.data['@graph'] || b.data)) {
      if (n['@type'] === 'FAQPage') for (const q of [].concat(n.mainEntity || [])) ld.push({ q: q.name, a: q.acceptedAnswer?.text ?? '' });
    }
  }
  pages.set(p, { faq, ld });
}

const llms = await get(joinUrl(base, '/llms.txt'));
const full = await get(joinUrl(base, '/llms-full.txt'));
const robots = await get(joinUrl(base, '/robots.txt'));
const sitemap = await get(joinUrl(base, '/sitemap.xml'));
if (llms.status !== 200) fails.push(`/llms.txt answers ${llms.status}`);
if (full.status !== 200) fails.push(`/llms-full.txt answers ${full.status}`);
const llmsFaq = [...(llms.body || '').matchAll(/^- \*\*(.+?)\*\* (.+)$/gm)].map(([, q, ans]) => ({ q, a: ans }));

let passed = 0;
console.log('G7 rider questions (facts in the first two sentences of the answer):');
for (const [i, Q] of QUESTIONS.entries()) {
  const page = pages.get(Q.page);
  const why = [];
  const onPage = page && pick(page.faq, Q.match);
  if (!onPage) why.push(`no matching FAQ on ${Q.page}`);
  else {
    const m = missing(firstSentences(onPage.a), Q.facts);
    if (m.length) why.push(`page answer lacks ${m.join(', ')} in its first two sentences`);
  }
  const inLd = page && pick(page.ld, Q.match);
  if (!inLd) why.push('not in the FAQPage JSON-LD');
  else if (onPage && (norm(inLd.q) !== norm(onPage.q) || norm(inLd.a) !== norm(onPage.a))) why.push('JSON-LD differs from the page');
  const inLlms = pick(llmsFaq, Q.match);
  if (!inLlms) why.push('not in /llms.txt');
  else {
    const m = missing(firstSentences(inLlms.a), Q.facts);
    if (m.length) why.push(`/llms.txt answer lacks ${m.join(', ')}`);
  }
  if (!why.length) passed++;
  else fails.push(`Q${i + 1} "${Q.ask}": ${why.join('; ')}`);
  console.log(`${why.length ? 'FAIL' : 'ok  '} ${String(i + 1).padStart(2)}. ${Q.ask}`);
  if (onPage) console.log(`       ${Q.page}#intrebari  "${onPage.q}"  ->  ${firstSentences(onPage.a)}`);
}

// llms.txt lists every sitemap page with a summary; llms-full.txt has them all
const locs = sitemapLocs(sitemap.body || '');
const listed = new Map([...(llms.body || '').matchAll(/^- \[([^\]]+)\]\((https:\/\/[^)\s]+)\):[ \t]*(.*)$/gm)].map(([, n, u, s]) => [u, s.trim()]));
for (const u of locs) {
  if (!listed.has(u)) fails.push(`/llms.txt does not list ${u}`);
  else if (listed.get(u).length < 20) fails.push(`/llms.txt summary of ${u} is too short`);
  if (!(full.body || '').includes(u)) fails.push(`/llms-full.txt does not have ${u}`);
}
for (const u of listed.keys()) if (u.startsWith(ORIGIN) && !locs.includes(u) && !u.endsWith('/llms-full.txt')) fails.push(`/llms.txt lists ${u}, which is not in sitemap.xml`);
console.log(`llms.txt: ${listed.size} links, ${llmsFaq.length} questions; ${locs.length} sitemap pages, all with a summary: ${locs.every((u) => (listed.get(u) || '').length >= 20) ? 'yes' : 'no'}; llms-full.txt ${(full.body || '').length} characters`);

// robots.txt
const rb = decodeEntities(robots.body || '');
console.log(`\nrobots.txt (${robots.status}):\n${rb.trim().split('\n').map((l) => `  ${l}`).join('\n')}\n`);
if (robots.status !== 200) fails.push(`/robots.txt answers ${robots.status}`);
const groups = [];
let cur = null;
for (const raw of rb.split('\n')) {
  const line = raw.replace(/#.*/, '').trim();
  const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
  if (!m) continue;
  const [k, v] = [m[1].toLowerCase(), m[2].trim()];
  if (k === 'user-agent') { if (!cur || cur.rules.length) groups.push((cur = { agents: [], rules: [] })); cur.agents.push(v.toLowerCase()); }
  else if (cur && (k === 'allow' || k === 'disallow')) cur.rules.push([k, v]);
}
for (const bot of AI_BOTS) {
  const g = groups.find((x) => x.agents.includes(bot.toLowerCase())) || groups.find((x) => x.agents.includes('*'));
  if (!g) fails.push(`robots.txt: no group for ${bot}`);
  else if (g.rules.some(([k, v]) => k === 'disallow' && v === '/')) fails.push(`robots.txt shuts out ${bot}`);
  else if (!g.rules.some(([k, v]) => k === 'allow' && v === '/')) fails.push(`robots.txt has no "Allow: /" for ${bot}`);
}
if (!/^sitemap:\s*https:\/\/www\.ridex\.ro\/sitemap\.xml\s*$/im.test(rb)) fails.push('robots.txt does not point to https://www.ridex.ro/sitemap.xml');

for (const f of fails) console.log(`FAIL ${f}`);
console.log(`G7: ${passed}/${QUESTIONS.length} questions answered${fails.length ? `; ${fails.length} problems` : '; llms.txt, llms-full.txt and robots.txt pass'}`);
process.exit(fails.length ? 1 : 0);
