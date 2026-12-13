#!/usr/bin/env node
// G8: the motion of look A runs smooth and steady, and stops for readers who ask for less motion.
// Plain Node (22+, for the global WebSocket) and the local Google Chrome, run headless over the DevTools protocol.
// No packages.
//
//   node scripts/golden/g8-motion.mjs --base http://127.0.0.1:4321 [--shots docs/shots/stage-5]
//        [--traces <folder to keep the Chrome traces in>] [--profile <folder>] [--chrome <path>]
//
// For / and /off-road-camp/, at 1440 x 900 (mouse) and at 375 x 812 (phone, touch), no CPU throttling:
//   motion on   load the page with a Chrome trace running, wait out the opening sequence, scroll to the end
//               as a reader would (a real scroll gesture), hover and press a button and a card (1440 only).
//               Pass: no frame over 50 ms (long-animation-frame entries, gaps between animation frames
//               after the first paint, main-thread tasks in the trace), CLS < 0.05, the opening animations ran,
//               every scroll reveal showed, smooth anchor scrolling is on, the next page comes in through a
//               view transition.
//   reduced     the same with prefers-reduced-motion: reduce.
//               Pass: not one animation or transition starts (load, scroll, hover, press), every [data-reveal]
//               is fully shown right after the load without scrolling, no view transition, no smooth scrolling.
// Then 3 motion frames per page (opening sequence paused at set times, 1440 x 900) as PNG in --shots,
// with every number in g8-stats.json. Traces go to --traces (outside the repo) or are deleted.
// Exit code 1 when any check fails.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { args, joinUrl, ROOT } from './lib.mjs';

const a = args();
const BASE = String(a.base || 'http://127.0.0.1:4321');
const SHOTS = resolve(ROOT, String(a.shots || 'docs/shots/stage-5'));
const CHROME = String(a.chrome || process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const PAGES = [
  { path: '/', key: 'home', next: '/contact/', frames: [350, 850, 1600] },
  { path: '/off-road-camp/', key: 'off-road-camp', next: '/', frames: [450, 900, 1500] },
];
const VIEWS = [
  { key: '1440', width: 1440, height: 900, scale: 1, mobile: false },
  { key: '375', width: 375, height: 812, scale: 2, mobile: true },
];
const FRAME_MS = 50;
const CLS_MAX = 0.05;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (row, ok, what, more = '') => {
  row.checks.push({ ok, what, more });
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${more ? `  ${more}` : ''}`);
};

/* ---------- Chrome and a tiny DevTools client ---------- */
mkdirSync(SHOTS, { recursive: true });
const parent = String(a.profile || tmpdir());
mkdirSync(parent, { recursive: true });
const PROFILE = mkdtempSync(join(parent, 'g8-chrome-'));
const TRACES = a.traces ? resolve(String(a.traces)) : mkdtempSync(join(tmpdir(), 'g8-traces-'));
mkdirSync(TRACES, { recursive: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${PROFILE}`, '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-sync',
  '--disable-component-update', '--mute-audio', '--hide-scrollbars', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const exited = new Promise((r) => chrome.on('exit', r));

function browserUrl() {
  return new Promise((ok, no) => {
    let buf = '';
    const t = setTimeout(() => no(new Error('Chrome did not start')), 20000);
    chrome.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); ok(m[1]); }
    });
    chrome.on('error', (e) => { clearTimeout(t); no(e); });
  });
}

let ws, sid, seq = 0;
const pending = new Map();
const waiters = [];
function send(method, params = {}, sessionId = sid) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((ok, no) => pending.set(id, { ok, no, method }));
}
/** Resolve on the next event of this name from the page session. */
function event(method, ms = 60000) {
  return new Promise((ok, no) => {
    const w = { method, ok, t: setTimeout(() => no(new Error(`no ${method}`)), ms) };
    waiters.push(w);
  });
}
async function connect() {
  ws = new WebSocket(await browserUrl());
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no DevTools socket')); });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      m.error ? p.no(new Error(`${p.method}: ${m.error.message}`)) : p.ok(m.result);
      return;
    }
    const i = waiters.findIndex((w) => w.method === m.method);
    if (i >= 0) { const [w] = waiters.splice(i, 1); clearTimeout(w.t); w.ok(m.params); }
  };
}
/** A fresh tab for every run: its own size, media and watcher script. */
async function openTab(view, reduced, watcher) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  ({ sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true }, null));
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: view.scale, mobile: view.mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: view.mobile, ...(view.mobile ? { maxTouchPoints: 5 } : {}) });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: watcher });
  return targetId;
}
async function closeTab(targetId) {
  try { await send('Target.closeTarget', { targetId }, null); } catch { /* gone */ }
  sid = undefined;
}

/* ---------- page helpers ---------- */
async function js(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function until(expression, what, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try { if (await js(expression)) return true; } catch { /* page is changing */ }
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${what}`);
}
async function load(url) {
  const loaded = event('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded;
  await js('document.fonts.ready.then(() => true)');
}
/** The centre of the first visible match, scrolled into the middle of the screen. */
async function centre(sel) {
  const r = await js(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.getClientRects().length);
    if (!el) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  })()`);
  if (!r) throw new Error(`not on the page: ${sel}`);
  await sleep(150);
  return r;
}
const transformOf = (sel) => js(`getComputedStyle(document.querySelector(${JSON.stringify(sel)})).transform`);
const mouse = (type, { x, y }, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...extra });

/**
 * Watches the page from its first byte: layout shifts, long animation frames, the gap between animation frames,
 * every animation and transition that starts, and whether the page came in through a view transition.
 */
const WATCHER = `(() => {
  const S = window.__g8 = { cls: 0, shifts: [], loaf: [], raf: [], firstPaint: 0, anim: [], trans: [], vt: null };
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
  addEventListener('pagereveal', (e) => { S.vt = e.viewTransition ? 'view transition' : 'none'; });
})();`;

/** Pauses the opening sequence as soon as it exists, so a frame can be shown at any moment of it. */
const FREEZER = `document.addEventListener('DOMContentLoaded', () => { for (const x of document.getAnimations()) x.pause(); });
window.__seek = (ms) => { for (const x of document.getAnimations()) { x.pause(); x.currentTime = ms; } };`;

/* ---------- the trace ---------- */
const CATEGORIES = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'loading', 'blink.user_timing'];
async function traceStart() {
  await send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordContinuously', includedCategories: CATEGORIES } });
}
async function traceEnd(file) {
  const done = event('Tracing.tracingComplete', 60000);
  await send('Tracing.end');
  const { stream } = await done;
  let text = '';
  for (;;) {
    const r = await send('IO.read', { handle: stream, size: 1 << 20 });
    text += r.base64Encoded ? Buffer.from(r.data, 'base64').toString() : r.data;
    if (r.eof) break;
  }
  await send('IO.close', { handle: stream });
  writeFileSync(file, text);
  const t = JSON.parse(text);
  return Array.isArray(t) ? t : t.traceEvents;
}
/** Main-thread tasks over 50 ms in the page's renderer, frames drawn, and layout shifts, from the trace. */
function readTrace(ev, url) {
  const nav = ev.find((e) => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL === url)
    || ev.find((e) => e.name === 'navigationStart' && String(e.args?.data?.documentLoaderURL || '').startsWith(BASE));
  const pid = nav?.pid;
  const mains = new Set(ev.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && e.pid === pid).map((e) => e.tid));
  const t0 = nav?.ts ?? 0;
  const tasks = ev.filter((e) => e.pid === pid && mains.has(e.tid) && e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.dur);
  const long = tasks.filter((e) => e.dur > FRAME_MS * 1000).map((e) => ({ ms: +(e.dur / 1000).toFixed(1), at: Math.round((e.ts - t0) / 1000) }));
  const draws = ev.filter((e) => e.pid === pid && e.name === 'DrawFrame').length;
  const pipes = ev.filter((e) => e.name === 'PipelineReporter' && (e.ph === 'b' || e.ph === 'e'));
  const open = new Map(), frames = [];
  for (const e of pipes) {
    const k = `${e.pid}:${e.id2?.local ?? e.id}`;
    if (e.ph === 'b') open.set(k, e.ts);
    else if (open.has(k)) { frames.push((e.ts - open.get(k)) / 1000); open.delete(k); }
  }
  const shifts = ev.filter((e) => e.pid === pid && e.name === 'LayoutShift' && !e.args?.data?.had_recent_input);
  const cls = shifts.reduce((s, e) => s + (e.args?.data?.weighted_score_delta ?? e.args?.data?.score ?? 0), 0);
  return {
    tasks: tasks.length, longTasks: long, maxTaskMs: +(Math.max(0, ...tasks.map((e) => e.dur)) / 1000).toFixed(1),
    draws, pipelineFrames: frames.length, pipelineP95Ms: +pct(frames, 0.95).toFixed(1), cls: +cls.toFixed(4),
  };
}
function pct(xs, p) {
  if (!xs.length) return 0;
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

/* ---------- one run: motion on ---------- */
async function motionOn(page, view) {
  const row = { page: page.path, view: view.key, mode: 'motion', checks: [] };
  console.log(`\n${page.path} at ${view.key}, motion on`);
  const tab = await openTab(view, false, WATCHER);
  const url = joinUrl(BASE, page.path);
  const traceFile = join(TRACES, `g8-${page.key}-${view.key}.json`);
  try {
    await traceStart();
    await load(url);
    await sleep(2600); // the opening sequence ends by about 2.3 s
    const opening = await js('window.__g8.anim.length');
    const h = await js('document.documentElement.scrollHeight - innerHeight');
    await send('Input.synthesizeScrollGesture', {
      x: Math.round(view.width / 2), y: Math.round(view.height * 0.6), yDistance: -h, speed: 1800,
      gestureSourceType: view.mobile ? 'touch' : 'mouse', preventFling: true,
    });
    await sleep(1500);
    let press = null, hover = null;
    if (!view.mobile) {
      const card = await js(`!!document.querySelector('.card')`);
      const c = await centre(card ? '.card' : '.r-actions .btn');
      await mouse('mouseMoved', c);
      await sleep(500);
      hover = await transformOf(card ? '.card' : '.r-actions .btn');
      const b = await centre('main .btn');
      await mouse('mouseMoved', b);
      await sleep(400);
      await mouse('mousePressed', b, { button: 'left', clickCount: 1 });
      await sleep(250);
      press = await transformOf('main .btn');
      await mouse('mouseMoved', { x: 5, y: view.height - 5 }, { button: 'left' });
      await mouse('mouseReleased', { x: 5, y: view.height - 5 }, { button: 'left', clickCount: 1 });
      await sleep(400);
    }
    const S = await js(`(() => {
      const g = window.__g8, roots = [...document.querySelectorAll('[data-reveal]')].filter((e) => e.dataset.reveal !== 'load' && !e.parentElement.closest('[data-reveal]'));
      return { ...g, roots: roots.length, hidden: roots.filter((e) => !e.classList.contains('in')).map((e) => e.className || e.nodeName),
        scroll: getComputedStyle(document.documentElement).scrollBehavior };
    })()`);
    const T = readTrace(await traceEnd(traceFile), url);

    const gaps = S.raf.filter(([at]) => at > S.firstPaint);
    const slowGaps = gaps.filter(([, d]) => d > FRAME_MS);
    row.stats = {
      frames: gaps.length, frameP50Ms: pct(gaps.map((g) => g[1]), 0.5), frameP95Ms: pct(gaps.map((g) => g[1]), 0.95),
      frameMaxMs: Math.max(0, ...gaps.map((g) => g[1])), framesOver50: slowGaps.length,
      longAnimationFrames: S.loaf, cls: +S.cls.toFixed(4), shifts: S.shifts, firstPaintMs: Math.round(S.firstPaint),
      animationsStarted: S.anim.length, transitionsStarted: S.trans.length, trace: T, hover, press,
    };
    check(row, S.loaf.length === 0, 'no long animation frame (> 50 ms)', S.loaf.length ? JSON.stringify(S.loaf) : `${gaps.length} frames`);
    check(row, slowGaps.length === 0, 'no gap over 50 ms between frames after the first paint',
      `p50 ${row.stats.frameP50Ms} ms, p95 ${row.stats.frameP95Ms} ms, max ${row.stats.frameMaxMs} ms`);
    check(row, T.longTasks.length === 0, 'no main-thread task over 50 ms in the trace',
      T.longTasks.length ? JSON.stringify(T.longTasks) : `${T.tasks} tasks, longest ${T.maxTaskMs} ms`);
    check(row, S.cls < CLS_MAX && T.cls < CLS_MAX, `CLS < ${CLS_MAX}`, `observer ${row.stats.cls}, trace ${T.cls}`);
    check(row, opening >= 5, 'the opening sequence ran', `${opening} animations by 2.6 s`);
    check(row, S.hidden.length === 0, 'every scroll reveal showed', S.hidden.length ? S.hidden.join(', ') : `${S.roots} reveal roots`);
    check(row, S.scroll === 'smooth', 'smooth anchor scrolling', S.scroll);
    if (!view.mobile) {
      check(row, hover && hover !== 'none', 'hover lifts the card', hover);
      check(row, press && press !== 'none', 'a pressed button gives', press);
    }
    const loaded = event('Page.loadEventFired');
    await js(`location.href = ${JSON.stringify(joinUrl(BASE, page.next))}`);
    await loaded;
    await until('window.__g8 && window.__g8.vt !== null', 'pagereveal', 5000).catch(() => {});
    const vt = await js('window.__g8.vt');
    check(row, vt === 'view transition', `the next page (${page.next}) comes in through a view transition`, String(vt));
  } catch (e) {
    check(row, false, 'run', e.message);
  } finally {
    await closeTab(tab);
  }
  results.push(row);
}

/* ---------- one run: reduced motion ---------- */
async function reduced(page, view) {
  const row = { page: page.path, view: view.key, mode: 'reduced motion', checks: [] };
  console.log(`\n${page.path} at ${view.key}, prefers-reduced-motion: reduce`);
  const tab = await openTab(view, true, WATCHER);
  try {
    await load(joinUrl(BASE, page.path));
    await sleep(300);
    const shown = await js(`[...document.querySelectorAll('[data-reveal], .hero > :not(.contours), .hero-photo, .phead > .wrap > *, .rstop')]
      .filter((e) => getComputedStyle(e).opacity !== '1').map((e) => e.className || e.nodeName)`);
    const atLoad = await js('document.getAnimations().length');
    const h = await js('document.documentElement.scrollHeight - innerHeight');
    await send('Input.synthesizeScrollGesture', {
      x: Math.round(view.width / 2), y: Math.round(view.height * 0.6), yDistance: -h, speed: 3000,
      gestureSourceType: view.mobile ? 'touch' : 'mouse', preventFling: true,
    });
    await sleep(600);
    let hover = null, press = null;
    if (!view.mobile) {
      const card = await js(`!!document.querySelector('.card')`);
      const c = await centre(card ? '.card' : '.r-actions .btn');
      await mouse('mouseMoved', c);
      await sleep(400);
      hover = await transformOf(card ? '.card' : '.r-actions .btn');
      const b = await centre('main .btn');
      await mouse('mouseMoved', b);
      await mouse('mousePressed', b, { button: 'left', clickCount: 1 });
      await sleep(200);
      press = await transformOf('main .btn');
      await mouse('mouseMoved', { x: 5, y: view.height - 5 }, { button: 'left' });
      await mouse('mouseReleased', { x: 5, y: view.height - 5 }, { button: 'left', clickCount: 1 });
      await sleep(200);
    }
    const S = await js(`({ ...window.__g8, live: document.getAnimations().length, scroll: getComputedStyle(document.documentElement).scrollBehavior })`);
    row.stats = { animationsStarted: S.anim, transitionsStarted: S.trans, liveAnimations: S.live, cls: +S.cls.toFixed(4), hover, press };
    check(row, shown.length === 0, 'everything shows at once after the load', shown.length ? shown.join(', ') : 'all at opacity 1');
    check(row, S.anim.length === 0 && atLoad === 0 && S.live === 0, 'no animation starts (load, scroll, hover, press)', S.anim.slice(0, 6).join(', ') || '0');
    check(row, S.trans.length === 0, 'no transition starts', S.trans.slice(0, 6).join(', ') || '0');
    if (!view.mobile) check(row, hover === 'none' && press === 'none', 'hover and press move nothing', `${hover} / ${press}`);
    check(row, S.scroll === 'auto', 'no smooth scrolling', S.scroll);
    const loaded = event('Page.loadEventFired');
    await js(`location.href = ${JSON.stringify(joinUrl(BASE, page.next))}`);
    await loaded;
    await until('window.__g8 && window.__g8.vt !== null', 'pagereveal', 5000).catch(() => {});
    const vt = await js('window.__g8.vt');
    check(row, vt === 'none', 'no view transition to the next page', String(vt));
  } catch (e) {
    check(row, false, 'run', e.message);
  } finally {
    await closeTab(tab);
  }
  results.push(row);
}

/* ---------- motion frames ---------- */
async function frames(page) {
  const row = { page: page.path, view: '1440', mode: 'frames', checks: [], files: [] };
  console.log(`\n${page.path}, motion frames`);
  const tab = await openTab(VIEWS[0], false, FREEZER);
  try {
    await load(joinUrl(BASE, page.path));
    await sleep(500);
    const n = await js('document.getAnimations().length');
    for (const [i, ms] of page.frames.entries()) {
      await js(`window.__seek(${ms})`);
      await sleep(250);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const file = join(SHOTS, `g8-${page.key}-${i + 1}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      row.files.push({ file: relative(ROOT, file), at: `${ms} ms` });
    }
    check(row, n >= 5, '3 frames of the opening sequence', `${n} animations paused; ${row.files.map((f) => `${f.file} @ ${f.at}`).join(', ')}`);
  } catch (e) {
    check(row, false, 'frames', e.message);
  } finally {
    await closeTab(tab);
  }
  results.push(row);
}

/* ---------- run ---------- */
try {
  await connect();
  const only = a.only ? String(a.only) : ''; // e.g. --only home-1440 while looking into one case
  for (const page of PAGES) {
    for (const view of VIEWS) {
      if (only && only !== `${page.key}-${view.key}`) continue;
      await motionOn(page, view);
      await reduced(page, view);
    }
    if (!only) await frames(page);
  }
} catch (e) {
  results.push({ page: '-', view: '-', mode: 'setup', checks: [{ ok: false, what: 'setup', more: e.message }] });
  console.log(`FAIL setup  ${e.message}`);
} finally {
  try { await send('Browser.close', {}, null); } catch { /* already gone */ }
  await Promise.race([exited, sleep(5000)]);
  if (chrome.exitCode === null) chrome.kill();
  rmSync(PROFILE, { recursive: true, force: true });
  if (!a.traces) rmSync(TRACES, { recursive: true, force: true });
}

const all = results.flatMap((r) => r.checks);
const okCount = all.filter((c) => c.ok).length;
const pass = results.length === PAGES.length * (VIEWS.length * 2 + 1) && okCount === all.length;
writeFileSync(join(SHOTS, 'g8-stats.json'), JSON.stringify({ base: BASE, pass, results }, null, 2) + '\n');
console.log('\npage            view  mode            frames  p95 ms  max ms  >50ms  LoAF  long tasks  CLS');
for (const r of results.filter((x) => x.mode === 'motion')) {
  const s = r.stats || {};
  console.log(`${r.page.padEnd(16)}${r.view.padEnd(6)}${r.mode.padEnd(16)}${String(s.frames ?? '-').padEnd(8)}${String(s.frameP95Ms ?? '-').padEnd(8)}${String(s.frameMaxMs ?? '-').padEnd(8)}${String(s.framesOver50 ?? '-').padEnd(7)}${String(s.longAnimationFrames?.length ?? '-').padEnd(6)}${String(s.trace?.longTasks?.length ?? '-').padEnd(12)}${s.cls ?? '-'}`);
}
console.log(`\nG8 on ${BASE}: ${okCount}/${all.length} checks ok, stats in ${relative(ROOT, join(SHOTS, 'g8-stats.json'))}${a.traces ? `, traces in ${TRACES}` : ''} -> ${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
