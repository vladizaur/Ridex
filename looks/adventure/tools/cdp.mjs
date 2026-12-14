// A tiny DevTools client for the adventure prototypes: local Google Chrome, headless, no packages (Node 22+).
// Modelled on scripts/golden/g8-motion.mjs. Every run gets its own throwaway profile, removed on close().
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const BASE = process.env.BASE || 'http://127.0.0.1:8765';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const VIEWS = {
  desktop: { key: '1440', width: 1440, height: 900, scale: 1, mobile: false },
  phone: { key: '375', width: 375, height: 812, scale: 2, mobile: true },
};
export const PAGES = { home: 'index.html', camp: 'off-road-camp.html' };
export const url = (dir, page) => `${BASE}/looks/adventure/${dir}/${PAGES[page] || page}`;

export async function launch() {
  const profile = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'adv-chrome-'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-sync',
    '--disable-component-update', '--mute-audio', '--hide-scrollbars', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise((r) => chrome.on('exit', r));
  const wsUrl = await new Promise((ok, no) => {
    let buf = '';
    const t = setTimeout(() => no(new Error('Chrome did not start')), 20000);
    chrome.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); ok(m[1]); }
    });
    chrome.on('error', (e) => { clearTimeout(t); no(e); });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no DevTools socket')); });
  let seq = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      m.error ? p.no(new Error(`${p.method}: ${m.error.message}`)) : p.ok(m.result);
      return;
    }
    for (const l of listeners) l(m);
  };
  const raw = (method, params = {}, sessionId) => {
    const id = ++seq;
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((ok, no) => pending.set(id, { ok, no, method }));
  };

  /** A fresh tab with its own size, media and an optional script that runs before the page. */
  async function tab(view, { reduced = false, before = '' } = {}) {
    const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
    const send = (m, p) => raw(m, p, sessionId);
    const on = (method, fn) => { const l = (m) => { if (m.sessionId === sessionId && m.method === method) fn(m.params); }; listeners.add(l); return () => listeners.delete(l); };
    const once = (method, ms = 60000) => new Promise((ok, no) => {
      const t = setTimeout(() => { off(); no(new Error(`no ${method}`)); }, ms);
      const off = on(method, (p) => { clearTimeout(t); off(); ok(p); });
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: view.scale, mobile: view.mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: view.mobile, ...(view.mobile ? { maxTouchPoints: 5 } : {}) });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
    if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
    const js = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const load = async (u) => {
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url: u });
      await loaded;
      await js('document.fonts.ready.then(() => true)');
    };
    /** A real scroll gesture (the page sees wheel/touch scrolling, not a jump). */
    const gesture = (dy, speed = 1400) => send('Input.synthesizeScrollGesture', {
      x: Math.round(view.width / 2), y: Math.round(view.height * 0.6), yDistance: -dy, speed,
      gestureSourceType: view.mobile ? 'touch' : 'mouse', repeatCount: 1,
    });
    const close = async () => { try { await raw('Target.closeTarget', { targetId }); } catch { /* gone */ } };
    return { send, on, once, js, load, gesture, close, view };
  }

  async function close() {
    try { ws.close(); } catch { /* closed */ }
    chrome.kill('SIGTERM');
    await Promise.race([exited, sleep(3000)]);
    try { chrome.kill('SIGKILL'); } catch { /* gone */ }
    rmSync(profile, { recursive: true, force: true });
  }
  return { tab, close };
}
