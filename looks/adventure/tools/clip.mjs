// A phone scroll clip of each prototype: the page is filmed with the DevTools screencast while real touch
// scroll gestures move it, about 11 s, then the frames become an H.264 mp4 through tools/enc.swift.
//
//   node looks/adventure/tools/clip.mjs [--dirs a,b,c] [--page home] [--out looks/adventure/shots]
// Needs the server (node looks/adventure/tools/serve.mjs) and swiftc (Xcode command line tools).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep, url, VIEWS } from './cdp.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const DIRS = String(arg('dirs', 'a,b,c')).split(',');
const PAGE = arg('page', 'home');
const OUT = resolve(arg('out', 'looks/adventure/shots'));
const FPS = 30, W = 540, H = 1170; // 375 x 812 at 1.44x, even sides for H.264
const HOLD = 1200, RUN = 9800, TAIL = 600, STEP = 900; // ms: still at the top, scrolling, still at the end; one swipe
mkdirSync(OUT, { recursive: true });

const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'adv-clip-'));
const enc = join(tmp, 'enc');
execFileSync('swiftc', ['-O', join(dirname(fileURLToPath(import.meta.url)), 'enc.swift'), '-o', enc], { stdio: 'inherit' });

const b = await launch();
try {
  for (const dir of DIRS) {
    const t = await b.tab(VIEWS.phone);
    await t.load(url(dir, PAGE));
    await t.js(`Promise.race([new Promise((r) => setTimeout(r, 4000)), Promise.all([...document.images]
      .filter((i) => i.getBoundingClientRect().top < innerHeight)
      .map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))])`);
    await sleep(900);

    const frames = [];
    const off = t.on('Page.screencastFrame', (p) => {
      frames.push({ at: Date.now(), data: p.data });
      t.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
    });
    await t.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 750, maxHeight: 1624 });
    const start = Date.now();
    await sleep(HOLD);
    while (Date.now() - start + STEP < HOLD + RUN) { // a swipe (520 px at 900 px/s) and a pause take about STEP
      await t.gesture(520, 900);
      await sleep(260);
    }
    await sleep(TAIL);
    const end = Date.now();
    await t.send('Page.stopScreencast');
    off();
    const scrolled = await t.js('Math.round(scrollY)');
    await t.close();
    if (!frames.length) throw new Error(`${dir}: no frames`);

    // one output frame every 1/30 s, each showing the newest screen captured by then
    const dirTmp = join(tmp, dir);
    mkdirSync(dirTmp);
    frames.forEach((f, i) => writeFileSync(join(dirTmp, `${i}.jpg`), Buffer.from(f.data, 'base64')));
    const list = [];
    let k = 0;
    for (let ms = start; ms < end; ms += 1000 / FPS) {
      while (k + 1 < frames.length && frames[k + 1].at <= ms) k++;
      list.push(join(dirTmp, `${k}.jpg`));
    }
    writeFileSync(join(dirTmp, 'list.txt'), list.join('\n'));
    const file = join(OUT, `${dir}-phone-scroll.mp4`);
    execFileSync(enc, [join(dirTmp, 'list.txt'), file, String(W), String(H), String(FPS)], { stdio: 'pipe' });
    console.log(`${dir}: ${((end - start) / 1000).toFixed(1)} s, ${frames.length} screens, scrolled ${scrolled}px -> ${file}`);
  }
} finally {
  await b.close();
  rmSync(tmp, { recursive: true, force: true });
}
