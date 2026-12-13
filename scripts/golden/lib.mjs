// Shared helpers for the golden checks. Plain Node (18+), no packages.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OLD_SITE = 'https://www.ridex.ro';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ridex-golden-check';

export function readJson(rel) {
  return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
}

/** The old-URL map: every old URL with its new path. */
export function oldUrls() {
  return readJson('content/old-urls.json').urls;
}

export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const [k, v] = a.slice(2).split('=');
    if (v !== undefined) out[k] = v;
    else if (argv[i + 1] && !argv[i + 1].startsWith('--')) out[k] = argv[++i];
    else out[k] = true;
  }
  return out;
}

export function joinUrl(base, path) {
  return base.replace(/\/+$/, '') + path;
}

/** GET with a timeout and two retries. redirect: 'manual' keeps 3xx answers. */
export async function get(url, { redirect = 'follow', tries = 3 } = {}) {
  let last;
  for (let n = 0; n < tries; n++) {
    try {
      const r = await fetch(url, {
        redirect,
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*' },
        signal: AbortSignal.timeout(30000),
      });
      const body = redirect === 'manual' && r.status >= 300 && r.status < 400 ? '' : await r.text();
      if (r.status >= 500 && n < tries - 1) { last = new Error(`HTTP ${r.status}`); continue; }
      return { status: r.status, location: r.headers.get('location'), url: r.url, body };
    } catch (e) {
      last = e;
      await new Promise((ok) => setTimeout(ok, 800 * (n + 1)));
    }
  }
  throw new Error(`${url}: ${last && last.message}`);
}

/** Run fn over items, a few at a time, keeping order. */
export async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“',
  rdquo: '”', bdquo: '„', laquo: '«', raquo: '»', euro: '€',
  copy: '©', reg: '®', deg: '°', times: '×', middot: '·', bull: '•',
  acirc: 'â', Acirc: 'Â', icirc: 'î', Icirc: 'Î', abreve: 'ă',
  Abreve: 'Ă', scedil: 'ş', Scedil: 'Ş', tcedil: 'ţ', Tcedil: 'Ţ',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return NAMED[e] ?? m;
  });
}

/** Cloudflare hides e-mails as data-cfemail="hex": put the plain address back. */
export function decodeCfEmails(h) {
  const dec = (hex) => {
    const k = parseInt(hex.slice(0, 2), 16);
    let s = '';
    for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ k);
    return s;
  };
  return h
    .replace(/<a\b[^>]*href="\/cdn-cgi\/l\/email-protection#([0-9a-f]+)"[^>]*>/gi,
      (m, hex) => m.replace(/href="[^"]*"/, `href="mailto:${dec(hex)}"`))
    .replace(/<([a-z]+)\b[^>]*data-cfemail="([0-9a-f]+)"[^>]*>.*?<\/\1>/gis, (m, t, hex) => dec(hex));
}

/** Visible text of an HTML piece, one line per block. */
export function htmlText(h) {
  return decodeEntities(decodeCfEmails(h)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|label|legend|option|button|figcaption|time)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t ]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/** The whole HTML with entities and JSON escapes undone: ids and attributes live here. */
export function htmlRaw(h) {
  return decodeEntities(decodeCfEmails(h))
    .replace(/\\u([0-9a-f]{4})/gi, (m, x) => String.fromCharCode(parseInt(x, 16)))
    .replace(/\\\//g, '/');
}

/**
 * One spelling for comparing: lower case, no diacritics, one kind of dash, space and quote,
 * no thousands separators (1.950 = 1 950 = 1950), no spaces around dashes, one title separator (• · |).
 */
export function norm(s) {
  return String(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/[  -​  　]/g, ' ')
    .replace(/[‘’‚‛´`]/g, "'")
    .replace(/[“”„‟«»]/g, '"')
    .replace(/…/g, '...')
    .replace(/\s*[•·|]\s*/g, ' | ')
    .replace(/(\d)[. ](?=\d{3}(?!\d))/g, '$1')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Text to search in: normalized, with "2025-02-05T12:04" split so the date stands alone. */
export function hay(...parts) {
  return parts.map(norm).join('\n').replace(/(\d{4}-\d\d-\d\d)t(?=\d)/g, '$1 ');
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when the fact stands in the text as a whole word run (so "1 loc" is not in "21 locuri"). */
export function contains(hay, fact) {
  const f = norm(fact);
  if (!f) return true;
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc(f)}(?![\\p{L}\\p{N}])`, 'u').test(hay);
}

export function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}
