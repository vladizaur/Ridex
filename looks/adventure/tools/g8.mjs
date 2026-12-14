// G8-style motion check for the adventure prototypes, modelled on scripts/golden/g8-motion.mjs
// (which only knows the real site's paths). Per direction, page and view, two runs:
//   motion on  - a trace from the first byte, one long real scroll gesture to the end, a few mouse moves on desktop;
//                passes with no long animation frame, no frame gap or main-thread task over 50 ms, CLS < 0.05,
//                and every scroll reveal shown;
//   reduced    - prefers-reduced-motion: reduce; passes when no animation or transition starts on load, scroll
//                or hover, nothing is waiting at opacity < 1, and scrolling is not smooth.
// Usage (server from tools/serve.mjs running): node looks/adventure/tools/g8.mjs [--dirs a,b,c] [--pages home,camp]
// Writes looks/adventure/shots/g8-stats.json and prints one line per run.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep, VIEWS, url, BASE } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'shots');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DIRS = arg('dirs', 'a,b,c').split(',');
const PAGES = arg('pages', 'home,camp').split(',');
const FRAME_MS = 50, CLS_MAX = 0.05;

const WATCHER = `(() => {
  const S = window.__g8 = { cls: 0, shifts: [], loaf: [], raf: [], firstPaint: 0, anim: [], trans: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) {
    S.cls += e.value;
    S.shifts.push({ value: +e.value.toFixed(4), at: Math.round(e.startTime), from: (e.sources || []).map((s) => s.node ? (s.node.className || s.node.nodeName) + '' : '?').slice(0, 3) });
  } }).observe({ type: 'layout-shift', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) S.loaf.push({ ms: Math.round(e.duration), at: Math.round(e.startTime), blocking: Math.round(e.blockingDuration || 0) }); }).observe({ type: 'long-animation-frame', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-paint') S.firstPaint = e.startTime; }).observe({ type: 'paint', buffered: true }); } catch {}
  let last = 0;
  const tick = (t) => { if (last && document.visibilityState === 'visible') S.raf.push([Math.round(t), +(t - last).toFixed(1)]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const who = (e) => { const t = e.target; return (t.id ? '#' + t.id : (t.className && t.className.baseVal !== undefined ? t.className.baseVal : t.className) || t.nodeName) + (e.pseudoElement || '') + ' ' + (e.animationName || e.propertyName); };
  addEventListener('animationstart', (e) => S.anim.push(who(e)), true);
  addEventListener('transitionrun', (e) => S.trans.push(who(e)), true);
})();`;

const CATEGORIES = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'loading', 'blink.user_timing'];

function pct(xs, p) {
  if (!xs.length) return 0;
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

/** Main-thread tasks over 50 ms in the page's renderer and the layout shifts, from the trace. */
function readTrace(ev, pageUrl) {
  const nav = ev.find((e) => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL === pageUrl)
    || ev.find((e) => e.name === 'navigationStart' && String(e.args?.data?.documentLoaderURL || '').startsWith(BASE));
  const pid = nav?.pid;
  const mains = new Set(ev.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && e.pid === pid).map((e) => e.tid));
  const t0 = nav?.ts ?? 0;
  const tasks = ev.filter((e) => e.pid === pid && mains.has(e.tid) && e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.dur);
  const long = tasks.filter((e) => e.dur > FRAME_MS * 1000).map((e) => ({ ms: +(e.dur / 1000).toFixed(1), at: Math.round((e.ts - t0) / 1000) }));
  const shifts = ev.filter((e) => e.pid === pid && e.name === 'LayoutShift' && !e.args?.data?.had_recent_input);
  const cls = shifts.reduce((s, e) => s + (e.args?.data?.weighted_score_delta ?? e.args?.data?.score ?? 0), 0);
  return { found: !!nav, tasks: tasks.length, longTasks: long, maxTaskMs: +(Math.max(0, ...tasks.map((e) => e.dur)) / 1000).toFixed(1), cls: +cls.toFixed(4) };
}

async function traced(t, fn) {
  const chunks = [];
  const offData = t.on('Tracing.dataCollected', (p) => chunks.push(...p.value));
  await t.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordContinuously', includedCategories: CATEGORIES } });
  await fn();
  const done = t.once('Tracing.tracingComplete', 90000);
  await t.send('Tracing.end');
  await done;
  offData();
  return chunks;
}

const scrollToEnd = async (t, speed) => {
  const v = t.view;
  const h = await t.js('document.documentElement.scrollHeight - innerHeight');
  await t.send('Input.synthesizeScrollGesture', {
    x: Math.round(v.width / 2), y: Math.round(v.height * 0.6), yDistance: -(h + 40), speed, // 40 px past the end, clamped by the page, covers touch slop
    gestureSourceType: v.mobile ? 'touch' : 'mouse', preventFling: true,
  });
  return h;
};
/** On desktop, sweep the mouse over the visible screen so hover leans and lifts run too. */
const sweep = async (t) => {
  if (t.view.mobile) return;
  for (const [x, y] of [[300, 300], [520, 420], [720, 460], [960, 420], [1160, 360], [720, 650]]) {
    await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await sleep(160);
  }
};
/** Reveal roots that are on the page (not inside a hidden panel). */
const REVEALS = `[...document.querySelectorAll('[data-reveal]')].filter((e) => e.getClientRects().length && !e.closest('[hidden], [inert]'))`;

const rows = [];
const line = (r) => console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.dir} ${r.page.padEnd(4)} ${r.view.padEnd(4)} ${r.mode.padEnd(7)} ${r.note}`);

async function motionOn(B, dir, page, view) {
  const t = await B.tab(view, { before: WATCHER });
  const u = url(dir, page);
  const row = { dir, page, view: view.key, mode: 'motion' };
  try {
    let S, h;
    const ev = await traced(t, async () => {
      await t.load(u);
      await sleep(1800);
      h = await scrollToEnd(t, 1800);
      await sleep(1200);
      await sweep(t);
      await sleep(400);
      S = await t.js(`(() => { const roots = ${REVEALS}; return { ...window.__g8, roots: roots.length,
        hidden: roots.filter((e) => !e.classList.contains('in')).map((e) => e.className || e.nodeName),
        scrolled: Math.round(scrollY), end: document.documentElement.scrollHeight - innerHeight, scroll: getComputedStyle(document.documentElement).scrollBehavior }; })()`);
    });
    const T = readTrace(ev, u);
    const gaps = S.raf.filter(([at]) => at > S.firstPaint).map((g) => g[1]);
    Object.assign(row, {
      scrollPx: h, scrolled: S.scrolled, frames: gaps.length, frameP50Ms: pct(gaps, 0.5), frameP95Ms: pct(gaps, 0.95),
      frameMaxMs: Math.max(0, ...gaps), framesOver50: gaps.filter((d) => d > FRAME_MS).length, loaf: S.loaf,
      clsObserver: +S.cls.toFixed(4), clsTrace: T.cls, shifts: S.shifts, trace: T, animations: S.anim.length,
      transitions: S.trans.length, reveals: S.roots, hiddenReveals: S.hidden,
    });
    const fails = [];
    if (!T.found) fails.push('trace: page not found');
    if (S.loaf.length) fails.push(`LoAF ${JSON.stringify(S.loaf)}`);
    if (row.framesOver50) fails.push(`${row.framesOver50} frame gaps > 50 ms (max ${row.frameMaxMs})`);
    if (T.longTasks.length) fails.push(`long tasks ${JSON.stringify(T.longTasks)}`);
    if (!(S.cls < CLS_MAX && T.cls < CLS_MAX)) fails.push(`CLS ${row.clsObserver}/${T.cls}`);
    if (S.hidden.length) fails.push(`reveals not shown: ${S.hidden.join(', ')}`);
    if (S.scrolled < S.end - 2) fails.push(`scroll stopped at ${S.scrolled}/${S.end}`);
    row.ok = fails.length === 0;
    row.note = row.ok
      ? `${gaps.length} frames, p95 ${row.frameP95Ms} ms, max ${row.frameMaxMs} ms, longest task ${T.maxTaskMs} ms, CLS ${row.clsObserver}/${T.cls}, ${S.roots} reveals`
      : fails.join('; ');
  } catch (e) {
    row.ok = false; row.note = `run: ${e.message}`;
  } finally {
    await t.close();
  }
  rows.push(row); line(row);
}

async function reduced(B, dir, page, view) {
  const t = await B.tab(view, { reduced: true, before: WATCHER });
  const row = { dir, page, view: view.key, mode: 'reduced' };
  try {
    await t.load(url(dir, page));
    await sleep(300);
    const atLoad = await t.js('document.getAnimations().length');
    await scrollToEnd(t, 3000);
    await sleep(600);
    await sweep(t);
    await sleep(300);
    const S = await t.js(`(() => {
      const roots = ${REVEALS};
      const waiting = roots.filter((e) => !e.classList.contains('in') || getComputedStyle(e).opacity !== '1').map((e) => e.className || e.nodeName);
      return { ...window.__g8, live: document.getAnimations().length, waiting, roots: roots.length,
        motionClass: document.documentElement.classList.contains('motion'), scroll: getComputedStyle(document.documentElement).scrollBehavior };
    })()`);
    Object.assign(row, { animations: S.anim, transitions: S.trans, liveAnimations: S.live, atLoad, reveals: S.roots, waiting: S.waiting, cls: +S.cls.toFixed(4), scroll: S.scroll });
    const fails = [];
    if (S.motionClass) fails.push('.motion set');
    if (atLoad || S.live || S.anim.length) fails.push(`animations ${S.anim.slice(0, 5).join(', ') || atLoad + '/' + S.live}`);
    if (S.trans.length) fails.push(`transitions ${S.trans.slice(0, 5).join(', ')}`);
    if (S.waiting.length) fails.push(`waiting at opacity < 1: ${S.waiting.join(', ')}`);
    if (S.scroll === 'smooth') fails.push('smooth scrolling');
    row.ok = fails.length === 0;
    row.note = row.ok ? `0 animations, 0 transitions, ${S.roots} reveals shown at once, scroll ${S.scroll}` : fails.join('; ');
  } catch (e) {
    row.ok = false; row.note = `run: ${e.message}`;
  } finally {
    await t.close();
  }
  rows.push(row); line(row);
}

const B = await launch();
try {
  for (const dir of DIRS) for (const page of PAGES) for (const view of [VIEWS.phone, VIEWS.desktop]) {
    await motionOn(B, dir, page, view);
    await reduced(B, dir, page, view);
  }
} finally {
  await B.close();
}
mkdirSync(OUT, { recursive: true });
const pass = rows.every((r) => r.ok);
writeFileSync(join(OUT, 'g8-stats.json'), JSON.stringify({ when: new Date().toISOString(), frameMs: FRAME_MS, clsMax: CLS_MAX, pass, rows }, null, 2) + '\n');
console.log(`\nG8 prototypes: ${rows.filter((r) => r.ok).length}/${rows.length} runs ok -> ${pass ? 'PASS' : 'FAIL'} (looks/adventure/shots/g8-stats.json)`);
process.exit(pass ? 0 : 1);
