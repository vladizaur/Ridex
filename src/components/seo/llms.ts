// Stage 4: /llms.txt (every indexable page in one line) and /llms-full.txt (their full text),
// both read from registry.ts, so they list exactly what sitemap.xml lists.
import { entries, urlOf, type Entry } from './registry';
import { parse, stripTail, plain, type Block } from '../../lib/md';

const indexed = () => entries().filter((e) => e.index);
const GROUPS: [string, (e: Entry) => boolean][] = [
  ['Cursuri moto', (e) => e.kind === 'course'],
  ['Tururi moto', (e) => e.kind === 'tour'],
  ['Articole', (e) => e.kind === 'post'],
  ['Pagini', (e) => !['course', 'tour', 'post'].includes(e.kind)],
];
const name = (e: Entry) => e.doc?.data.title ?? e.title;
const line = (e: Entry) => `- [${name(e)}](${urlOf(e.path)}): ${e.description}`;

const INTRO = [
  '# RideX',
  '',
  '> RideX (RED GARAGE SRL) organizează cursuri moto off-road și on-road și tururi moto în România: Off-Road Camp în Zărnești, Cornering Experience pe circuitul Motor Park Adâncata, Classic Tour și Transylvania Tour. Site în limba română; înscrierea se face din formularul fiecărui curs, plata prin transfer bancar (OP).',
  '',
];

const faqText = (e: Entry) => (e.faq ?? []).map((f) => `### ${f.q}\n${f.a}`).join('\n\n');

export function llmsTxt(): string {
  const out = [...INTRO];
  for (const [title, test] of GROUPS) {
    const list = indexed().filter(test);
    if (list.length) out.push(`## ${title}`, '', ...list.map(line), '');
  }
  out.push('## Întrebări frecvente', '');
  for (const e of indexed().filter((x) => x.faq?.length)) {
    out.push(`Din pagina [${name(e)}](${urlOf(e.path)}):`, '');
    for (const f of e.faq!) out.push(`- **${f.q}** ${f.a}`);
    out.push('');
  }
  out.push('## Opțional', '', `- [Text integral al site-ului](${urlOf('/llms-full.txt')}): toate paginile de mai sus, cu textul complet.`, '');
  return out.join('\n');
}

/** The page body as plain markdown: headings, paragraphs and lists; no images or markers. */
function bodyText(e: Entry): string {
  if (!e.doc) return '';
  const blocks: Block[] = stripTail(parse(e.doc.body));
  const noImg = (s: string) => plain(s.replace(/\[?!\[[^\]]*\]\([^)]*\)(?:\]\([^)]*\))?/g, '')).trim();
  const out: string[] = [];
  for (const b of blocks) {
    if (b.t === 'h') { const t = noImg(b.text); if (t) out.push(`${'#'.repeat(Math.min(6, b.level + 2))} ${t}`); }
    else if (b.t === 'p') { const t = b.lines.map(noImg).filter(Boolean).join('\n'); if (t) out.push(t); }
    else if (b.t === 'ul') out.push(b.items.map((i) => `- ${noImg(i)}`).join('\n'));
  }
  return out.join('\n\n');
}

export function llmsFullTxt(): string {
  const out = [...INTRO];
  for (const e of indexed()) {
    out.push('---', '', `## ${name(e)}`, '', `URL: ${urlOf(e.path)}`, '', e.description, '');
    const body = bodyText(e);
    if (body) out.push(body, '');
    if (e.faq?.length) out.push('### Întrebări frecvente', '', faqText(e), '');
  }
  return out.join('\n');
}
