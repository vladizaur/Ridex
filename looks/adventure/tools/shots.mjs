// Whole-page shots of the prototypes, made the honest way: scroll one screen at a time like a reader,
// let the scroll effects settle, capture the screen, and stitch the screens into one tall JPEG.
// (A one-go full-page capture would stretch 100svh and skip the sticky story, so it would lie.)
//
//   node looks/adventure/tools/shots.mjs [--dirs a,b,c] [--pages home,camp] [--views phone,desktop]
//        [--out looks/adventure/shots] [--reduced] [--preview <folder>]   (--preview: separate screens at 1x)
// Needs the server: node looks/adventure/tools/serve.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, sleep, url, VIEWS } from './cdp.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const DIRS = String(arg('dirs', 'a,b,c')).split(',');
const PAGES = String(arg('pages', 'home,camp')).split(',');
const VIEWNAMES = String(arg('views', 'phone,desktop')).split(',');
const OUT = resolve(String(arg('out', 'looks/adventure/shots')));
const PREVIEW = arg('preview', '');
const REDUCED = !!arg('reduced', false);
const SETTLE = Number(arg('settle', 1400));
mkdirSync(PREVIEW ? resolve(String(PREVIEW)) : OUT, { recursive: true });

const inView = `Promise.race([new Promise((r) => setTimeout(r, 4000)), Promise.all([...document.images].filter((i) => {
  const b = i.getBoundingClientRect(); return b.bottom > -200 && b.top < innerHeight + 200; })
  .map((i) => i.complete ? 0 : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })))])`;

const b = await launch();
try {
  for (const dir of DIRS) for (const page of PAGES) for (const vn of VIEWNAMES) {
    const view = { ...VIEWS[vn], ...(PREVIEW ? { scale: 1 } : {}) };
    const t = await b.tab(view, { reduced: REDUCED });
    await t.load(url(dir, page));
    await sleep(900);
    const H = await t.js('document.documentElement.scrollHeight');
    const vh = view.height;
    const stops = [];
    for (let y = 0; y < H - vh; y += vh) stops.push(y);
    stops.push(Math.max(0, H - vh));
    const tiles = [];
    for (const [i, y] of stops.entries()) {
      // after the first screen, hide the header so each screen shows what is under it
      await t.js(`(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, ${y});
        let s = document.getElementById('__shot'); if (!s) { s = document.createElement('style'); s.id = '__shot'; document.head.append(s); }
        s.textContent = ${i > 0} ? '.top{visibility:hidden!important}' : ''; return true; })()`);
      await sleep(250);
      await t.js(inView);
      await sleep(SETTLE);
      const at = await t.js('scrollY');
      const { data } = await t.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      if (PREVIEW) writeFileSync(join(resolve(String(PREVIEW)), `${dir}-${page}-${view.key}${REDUCED ? '-rm' : ''}-${String(i).padStart(2, '0')}.jpg`), Buffer.from(data, 'base64'));
      tiles.push({ at, data });
    }
    await t.js(`document.getElementById('__shot')?.remove(), true`);
    if (!PREVIEW) {
      // stitch in a blank tab's canvas
      const s = await b.tab({ width: 400, height: 400, scale: 1, mobile: false });
      const W = view.width * view.scale, total = H * view.scale;
      const k = Math.min(1, 32000 / total);
      await s.js(`window.__c = Object.assign(document.createElement('canvas'), { width: ${Math.round(W * k)}, height: ${Math.round(total * k)} }); true`);
      for (const tile of tiles) {
        await s.js(`new Promise((r) => { const im = new Image(); im.onload = () => {
          __c.getContext('2d').drawImage(im, 0, ${tile.at * view.scale * k}, ${W * k}, ${vh * view.scale * k}); r(true); };
          im.src = 'data:image/jpeg;base64,${tile.data}'; })`);
      }
      const jpg = await s.js(`__c.toDataURL('image/jpeg', 0.8).split(',')[1]`);
      const file = join(OUT, `${dir}-${page}-${view.key}${REDUCED ? '-reduced' : ''}.jpg`);
      writeFileSync(file, Buffer.from(jpg, 'base64'));
      console.log(`${file}  ${Math.round(W * k)}x${Math.round(total * k)}  ${tiles.length} screens`);
      await s.close();
    } else console.log(`${dir} ${page} ${view.key}: ${tiles.length} screens, page ${H}px`);
    await t.close();
  }
} finally { await b.close(); }
