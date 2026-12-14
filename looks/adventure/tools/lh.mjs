// Lighthouse mobile (its default: Moto G Power, slow 4G, 4x CPU) once per prototype page, performance and
// accessibility only. Needs the server from tools/serve.mjs and an installed lighthouse package:
//   LIGHTHOUSE=/path/to/node_modules/lighthouse node looks/adventure/tools/lh.mjs [--dirs a,b,c] [--pages home,camp]
// Writes the scores and key metrics to looks/adventure/shots/lighthouse.json (full reports stay in a temp folder).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHROME, url } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const LH = process.env.LIGHTHOUSE;
if (!LH) { console.error('Set LIGHTHOUSE to a lighthouse package folder.'); process.exit(2); }
const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'adv-lh-'));
const rows = [];
try {
  for (const dir of arg('dirs', 'a,b,c').split(',')) for (const page of arg('pages', 'home,camp').split(',')) {
    const out = join(tmp, `${dir}-${page}.json`);
    execFileSync(process.execPath, [join(LH, 'cli', 'index.js'), url(dir, page), '--only-categories=performance,accessibility',
      '--output=json', `--output-path=${out}`, '--quiet', '--chrome-flags=--headless=new'], { env: { ...process.env, CHROME_PATH: CHROME }, stdio: 'ignore' });
    const r = JSON.parse(readFileSync(out, 'utf8'));
    const a = r.audits, v = (k) => a[k]?.numericValue;
    const row = {
      dir, page, perf: Math.round(r.categories.performance.score * 100), a11y: Math.round(r.categories.accessibility.score * 100),
      fcpMs: Math.round(v('first-contentful-paint')), lcpMs: Math.round(v('largest-contentful-paint')), tbtMs: Math.round(v('total-blocking-time')),
      cls: +(v('cumulative-layout-shift') ?? 0).toFixed(4), siMs: Math.round(v('speed-index')), bytes: v('total-byte-weight'),
      a11yFails: Object.values(a).filter((x) => x.score === 0 && r.categories.accessibility.auditRefs.some((ref) => ref.id === x.id)).map((x) => x.id),
    };
    rows.push(row);
    console.log(`${row.perf >= 90 && row.a11y >= 95 ? 'ok  ' : 'FAIL'} ${dir} ${page.padEnd(4)} Perf ${row.perf} A11y ${row.a11y}  FCP ${row.fcpMs} LCP ${row.lcpMs} TBT ${row.tbtMs} CLS ${row.cls}  ${Math.round(row.bytes / 1024)} KiB${row.a11yFails.length ? '  a11y: ' + row.a11yFails.join(',') : ''}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
const pass = rows.every((r) => r.perf >= 90 && r.a11y >= 95);
writeFileSync(join(HERE, '..', 'shots', 'lighthouse.json'), JSON.stringify({ when: new Date().toISOString(), lighthouse: 'mobile default', pass, rows }, null, 2) + '\n');
console.log(`\nG5 prototypes: ${pass ? 'PASS' : 'FAIL'} (looks/adventure/shots/lighthouse.json)`);
