#!/usr/bin/env node
// G4: a phone visitor signs up for Off-Road Camp on a site at a given base URL, and the entry lands in test-inbox/.
// Plain Node (22+, for the global WebSocket) and the local Google Chrome, run headless over the DevTools protocol.
// No packages.
//
//   node scripts/golden/g4-signup.mjs --base http://127.0.0.1:4321 [--shots docs/shots/stage-3]
//        [--profile <folder for the throwaway Chrome profile>] [--chrome <path>] [--keep]
//
// At 375 px with touch: home -> "Vezi detalii" on Off-Road Camp -> "Înscrie-te" -> test data typed in
// (Level 1, the first date, GDPR, a signature drawn with a finger) -> send -> /inscriere-trimisa/ shown ->
// a new wpforms-537 entry in test-inbox/ holding what was typed.
// The select is set by script (a headless browser cannot open a native picker); everything else is tapped or typed.
// Screenshots go to --shots as g4-1-home.png ... g4-5-done.png, and the entry (signature cut short) as g4-entry.json.
// The inbox entry is removed afterwards unless --keep; the Chrome profile is always removed.
// Exit code 1 when any step fails.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { args, joinUrl, ROOT } from './lib.mjs';

const a = args();
const BASE = String(a.base || 'http://127.0.0.1:4321');
const SHOTS = resolve(ROOT, String(a.shots || 'docs/shots/stage-3'));
const INBOX = resolve(ROOT, 'test-inbox');
const CHROME = String(a.chrome || process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const FORM = '#form-537';
const F = (id) => `${FORM} [name="wpforms[fields][${id}]"]`;

// Test data only: nobody real, an address that cannot receive mail.
const TYPED = [
  [3, 'PRENUMELE', 'Test'],
  [28, 'NUMELE DE FAMILIE', 'G4 Robot'],
  [119, 'LOCALITATE', 'Zărnești'],
  [60, 'STRADĂ', 'Strada Testului'],
  [102, 'NUMĂR STRADĂ', '1'],
  [120, 'COD POȘTAL', '505800'],
  [5, 'E-MAIL', 'g4.test@example.invalid'],
  [29, 'TELEFON MOBIL', '0700000000'],
  [44, 'MARCA ȘI MODELUL', 'Honda CRF300L'],
  [123, 'ANUL FABRICAȚIEI', '2023'],
];
const LEVEL = 'Off-Road Camp 2026 Level 1 (Basic)';
const DATE = '29 - 31 Mai';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = [];
const log = (ok, what, more = '') => { steps.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? `  ${more}` : ''}`); };

/* ---------- Chrome and a tiny DevTools client ---------- */
mkdirSync(SHOTS, { recursive: true });
const parent = String(a.profile || tmpdir());
mkdirSync(parent, { recursive: true });
const PROFILE = mkdtempSync(join(parent, 'g4-chrome-'));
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
function send(method, params = {}, sessionId = sid) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((ok, no) => pending.set(id, { ok, no, method }));
}
async function connect() {
  ws = new WebSocket(await browserUrl());
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no DevTools socket')); });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    const p = m.id && pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    m.error ? p.no(new Error(`${p.method}: ${m.error.message}`)) : p.ok(m.result);
  };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null);
  ({ sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true }, null));
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
}

/* ---------- page helpers ---------- */
async function js(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function until(expression, what, ms = 10000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try { if (await js(expression)) return true; } catch { /* page is changing */ }
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${what}`);
}
/** Wait for the load, show every reveal at once (as a reader who scrolled would see it), let fonts settle. */
async function settle() {
  await until(`document.readyState === 'complete'`, 'the page to load', 15000);
  await js(`document.querySelectorAll('[data-reveal]').forEach((e) => e.classList.add('in')); document.fonts.ready.then(() => true)`);
  await sleep(700);
}
/** Scroll the first visible match to the middle of the screen; give back its box once it stops moving. */
async function box(sel) {
  const q = JSON.stringify(sel);
  const read = `(() => {
    const el = [...document.querySelectorAll(${q})].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, l: b.left, t: b.top, w: b.width, h: b.height };
  })()`;
  const ok = await js(`(() => {
    const el = [...document.querySelectorAll(${q})].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    return true;
  })()`);
  if (!ok) throw new Error(`not on the page: ${sel}`);
  let b = await js(read);
  for (let i = 0; i < 20; i++) {
    await sleep(80);
    const n = await js(read);
    if (Math.abs(n.x - b.x) < 0.5 && Math.abs(n.y - b.y) < 0.5) return n;
    b = n;
  }
  return b;
}
async function touch(points) {
  const [first, ...rest] = points;
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
  for (const p of rest) { await sleep(16); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function tap(sel) {
  const b = await box(sel);
  await touch([{ x: b.x, y: b.y }]);
  await sleep(120);
}
async function type(sel, text) {
  await tap(sel);
  await until(`document.activeElement?.matches(${JSON.stringify(sel)})`, `focus on ${sel}`, 3000);
  await send('Input.insertText', { text });
}
async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const out = join(SHOTS, name);
  writeFileSync(out, Buffer.from(data, 'base64'));
  return relative(ROOT, out);
}
async function step(what, fn) {
  try { const more = await fn(); log(true, what, more || ''); }
  catch (e) { log(false, what, e.message); throw e; }
}
const inboxFiles = () => (existsSync(INBOX) ? readdirSync(INBOX).filter((f) => f.endsWith('.json')) : []);

/* ---------- the visit ---------- */
let entryFile = null;
try {
  await connect();

  await step('home at 375 px', async () => {
    await send('Page.navigate', { url: joinUrl(BASE, '/') });
    await sleep(300);
    await settle();
    const w = await js('document.documentElement.clientWidth');
    const wide = await js('document.documentElement.scrollWidth');
    if (wide > w + 1) throw new Error(`page is ${wide}px wide on a ${w}px screen`);
    return await shot('g4-1-home.png');
  });

  await step('tap "Vezi detalii" on Off-Road Camp', async () => {
    await tap('main a.btn[href="/off-road-camp/"]');
    await until(`location.pathname === '/off-road-camp/'`, 'the Off-Road Camp page');
    await settle();
    return await shot('g4-2-course.png');
  });

  await step('tap "Înscrie-te"', async () => {
    await tap('main a.btn[href="#inscriere"]');
    await until(`location.hash === '#inscriere'`, 'the sign-up form');
    await sleep(900);
    await box(`${FORM} ${'[name="wpforms[fields][3]"]'}`);
    return await shot('g4-3-signup.png');
  });

  await step('type the test data', async () => {
    for (const [id, , text] of TYPED) await type(F(id), text);
    const wrong = await js(`${JSON.stringify(TYPED)}.filter(([id, , t]) => document.querySelector('${FORM} [name="wpforms[fields][' + id + ']"]').value !== t).map(([, l]) => l)`);
    if (wrong.length) throw new Error(`these did not take the text: ${wrong.join(', ')}`);
    return `${TYPED.length} fields`;
  });

  await step(`pick "${LEVEL}" and the date ${DATE}`, async () => {
    await box(F(33));
    await js(`(() => { const s = document.querySelector('${F(33)}'); s.value = ${JSON.stringify(LEVEL)};
      s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await until(`!document.querySelector('${FORM} [data-row="128"]').hidden`, 'the Level 1 dates to show', 3000);
    await tap(`${FORM} label.opt:has(input[name="wpforms[fields][129]"][value="${DATE}"])`);
    const picked = await js(`document.querySelector('${FORM} [name="wpforms[fields][129]"]:checked')?.value`);
    if (picked !== DATE) throw new Error(`date picked: ${picked}`);
    return `price shown: ${await js(`document.querySelector('${FORM} [data-price-out]')?.value || '(none)'`)}`;
  });

  await step('tick ACORD GDPR', async () => {
    await tap(`${FORM} label.opt:has(input[name="wpforms[fields][48][]"])`);
    if (!(await js(`document.querySelector('${FORM} [name="wpforms[fields][48][]"]').checked`))) throw new Error('box not ticked');
  });

  await step('sign with a finger', async () => {
    const b = await box(`${FORM} .sig canvas`);
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const x = b.l + 24 + (i / 24) * (b.w - 48);
      pts.push({ x, y: b.t + b.h / 2 + Math.sin(i / 2) * b.h * 0.28 });
    }
    await touch(pts);
    await until(`document.querySelector('${FORM} .sig-input').value.startsWith('data:image/png')`, 'the signature to be kept', 3000);
    const bad = await js(`[...document.querySelector('${FORM}').elements].filter((e) => e.willValidate && !e.checkValidity()).map((e) => e.name)`);
    if (bad.length) throw new Error(`the form is not ready: ${bad.join(', ')}`);
    await box(`${FORM} button[type="submit"]`);
    return await shot('g4-4-filled.png');
  });

  const before = new Set(inboxFiles());

  await step('tap "Trimite" and see the confirmation', async () => {
    await tap(`${FORM} button[type="submit"]`);
    await until(`location.pathname === '/inscriere-trimisa/'`, 'the confirmation page', 15000);
    await settle();
    const h1 = await js(`document.querySelector('h1')?.textContent.trim()`);
    if (!/trimis/i.test(h1 || '')) throw new Error(`heading: ${h1}`);
    return `"${h1}"  ${await shot('g4-5-done.png')}`;
  });

  await step('the entry is in test-inbox/ with what was typed', async () => {
    let fresh = [];
    for (let i = 0; i < 30 && !fresh.length; i++) { fresh = inboxFiles().filter((f) => !before.has(f)); if (!fresh.length) await sleep(100); }
    if (fresh.length !== 1) throw new Error(`${fresh.length} new entries`);
    entryFile = join(INBOX, fresh[0]);
    const e = JSON.parse(readFileSync(entryFile, 'utf8'));
    const f = e.fields || {};
    const miss = [];
    if (e.form !== 'wpforms-537') miss.push(`form ${e.form}`);
    if (e.page !== '/off-road-camp/') miss.push(`page ${e.page}`);
    for (const [id, label, text] of TYPED) if (f[`wpforms[fields][${id}]`] !== text) miss.push(label);
    if (f['wpforms[fields][33]'] !== LEVEL) miss.push('nivel');
    if (f['wpforms[fields][129]'] !== DATE) miss.push('data');
    if (![].concat(f['wpforms[fields][48][]'] || []).length) miss.push('ACORD GDPR');
    const sig = f['wpforms[fields][25]'] || '';
    if (!sig.startsWith('data:image/png;base64,')) miss.push('semnătura');
    if (miss.length) throw new Error(`missing or wrong: ${miss.join(', ')}`);
    const proof = { ...e, fields: { ...f, 'wpforms[fields][25]': `${sig.slice(0, 40)}… (${sig.length} chars, PNG)` } };
    writeFileSync(join(SHOTS, 'g4-entry.json'), JSON.stringify(proof, null, 2) + '\n');
    return `${relative(ROOT, entryFile)} -> copy in ${relative(ROOT, join(SHOTS, 'g4-entry.json'))}`;
  });
} catch {
  /* the failed step is already printed */
} finally {
  try { await send('Browser.close', {}, null); } catch { /* already gone */ }
  await Promise.race([exited, sleep(5000)]);
  if (chrome.exitCode === null) chrome.kill();
  rmSync(PROFILE, { recursive: true, force: true });
  if (entryFile && !a.keep) rmSync(entryFile, { force: true });
}

const done = steps.filter(Boolean).length;
const pass = steps.length === 9 && done === 9;
console.log(`\nG4 on ${BASE}: ${done}/9 steps ok${entryFile && !a.keep ? ' (test entry removed from test-inbox/; copy kept)' : ''} -> ${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
