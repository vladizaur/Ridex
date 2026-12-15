// G10 · Brevo wiring, proven against a local mock. It never talks to the real Brevo.
// What it starts, and stops again at the end:
//   - a mock Brevo API on 127.0.0.1 that records every request it gets;
//   - the built site (dist/server/entry.mjs) several times, each on its own free port, with a
//     fake key and BREVO_API_BASE pointing at the mock (or with no key, for the old paths).
// It fills the real forms from the built pages the way a browser posts them and prints what
// Brevo would have received. Any test-inbox/ entry it causes is removed again.
// Run after a local `npm run build` (not VERCEL=1):  node scripts/golden/g10-brevo.mjs
import { createServer } from 'node:http';
import { createServer as netServer } from 'node:net';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const FAKE_KEY = 'test-key-not-real';
const LIST_ID = '7';
const NOTIFY_TO = 'scoala@example.com';
const SENDER = 'site@example.com';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const SIGNUP_FORM = 'wpforms-537';
const INBOX = join(ROOT, 'test-inbox');
const ENTRY = join(ROOT, 'dist', 'server', 'entry.mjs');

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

// ---------- the mock Brevo ----------
const calls = [];
const fail = {}; // path -> status the mock answers with instead of success
const mock = createServer((req, res) => {
  let data = '';
  req.setEncoding('utf8');
  req.on('data', (c) => { data += c; });
  req.on('end', () => {
    let body; try { body = JSON.parse(data); } catch { body = data; }
    calls.push({
      method: req.method, path: req.url,
      apiKey: req.headers['api-key'] === FAKE_KEY ? 'the fake test key' : 'WRONG OR MISSING',
      contentType: req.headers['content-type'], body,
    });
    const status = fail[req.url] ?? (req.url === '/v3/smtp/email' || req.url === '/v3/contacts' ? 201 : 404);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(status === 201 ? JSON.stringify(req.url.endsWith('email') ? { messageId: '<mock@local>' } : { id: 1 })
      : JSON.stringify({ code: 'mock_error', message: 'the mock said no' }));
  });
});

// ---------- the site ----------
const children = [];
async function freePort() {
  return new Promise((ok, no) => {
    const s = netServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
    s.on('error', no);
  });
}
async function startSite(extraEnv) {
  const port = await freePort();
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(BREVO_|FORM_)/.test(k) || k === 'VERCEL' || k === 'SITE_LIVE') delete env[k];
  Object.assign(env, { HOST: '127.0.0.1', PORT: String(port) }, extraEnv);
  const child = spawn(process.execPath, [ENTRY], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const out = [];
  const keep = (b) => out.push(...String(b).split('\n').filter(Boolean));
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(base + '/')).ok) return { base, out, child }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`site did not start on ${port}: ${out.slice(-5).join(' | ')}`);
}
function stop(site) { if (site?.child && site.child.exitCode === null) site.child.kill('SIGTERM'); }

async function post(site, pairs) {
  const body = new URLSearchParams(pairs).toString();
  const res = await fetch(site.base + '/api/inbox/', {
    method: 'POST', redirect: 'manual', body,
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: site.base },
  });
  await res.arrayBuffer();
  return { status: res.status, to: res.headers.get('location') ?? '' };
}

// ---------- the forms, read from the built pages ----------
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attr = (tag, a) => { const m = new RegExp(`\\b${a}="([^"]*)"`).exec(tag); return m ? decode(m[1]) : undefined; };
function pageWith(formValue) {
  const dir = join(ROOT, 'dist', 'client');
  for (const f of readdirSync(dir, { recursive: true })) {
    if (!String(f).endsWith('index.html')) continue;
    const html = readFileSync(join(dir, f), 'utf8');
    if (html.includes(`name="_form" value="${formValue}"`)) return html;
  }
  throw new Error(`no built page has form ${formValue}`);
}
const FIRST = { [SIGNUP_FORM]: 'wpforms[fields][3]', 'wpforms-262': 'wpforms[fields][1]', newsletter: 'FIRSTNAME' };
const LAST = { [SIGNUP_FORM]: 'wpforms[fields][28]', newsletter: 'LASTNAME' };
/** The form's controls filled like a careful visitor would, as [name, value] pairs. */
function fill(formValue, who, { tick = true } = {}) {
  const html = pageWith(formValue);
  const at = html.indexOf(`name="_form" value="${formValue}"`);
  const part = html.slice(html.lastIndexOf('<form', at), html.indexOf('</form>', at));
  const pairs = [];
  const seen = new Set();
  for (const m of part.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const [, tag, a] = m;
    const name = attr(a, 'name');
    const type = (attr(a, 'type') ?? 'text').toLowerCase();
    if (!name) continue;
    if (type === 'checkbox' || type === 'radio') {
      if (seen.has(name) || !tick) continue;
      seen.add(name);
      pairs.push([name, attr(a, 'value') ?? 'on']);
      continue;
    }
    let v;
    if (name === 'website') v = '';
    else if (type === 'hidden') v = attr(a, 'value') ?? '';
    else if (type === 'email') v = who.email;
    else if (type === 'tel') v = '0722 000 111';
    else if (name === FIRST[formValue] || name.endsWith('[first]')) v = who.first;
    else if (name === LAST[formValue] || name.endsWith('[last]')) v = who.last;
    else if (name === 'wpforms[fields][25]' && formValue.startsWith('wpforms-5')) v = `data:image/png;base64,${PNG}`;
    else if (tag === 'textarea') v = 'Rând unu de test,\nrând doi <b>fără</b> HTML.';
    else if (tag === 'select') {
      const sel = part.slice(m.index, part.indexOf('</select>', m.index));
      const opt = [...sel.matchAll(/<option\b([^>]*)>([^<]*)/g)].find(([, oa, t]) => (attr(oa, 'value') ?? t).trim());
      v = opt ? attr(opt[1], 'value') ?? opt[2].trim() : '';
    } else if (/inputmode="numeric"/.test(a)) v = '1990';
    else v = `exemplu-${(/\[(\d+)\]/.exec(name) ?? [, name])[1]}`;
    pairs.push([name, v]);
  }
  return pairs;
}
const without = (pairs, name) => pairs.filter(([k]) => k !== name);
const withPair = (pairs, name, value) => [...without(pairs, name), [name, value]];

// ---------- print helpers ----------
function show(title, call) {
  if (!call) { console.log(`\n--- ${title}: no request recorded`); return; }
  const b = typeof call.body === 'object' ? { ...call.body } : call.body;
  if (b?.htmlContent) b.htmlContent = `${b.htmlContent.slice(0, 160)}… (${b.htmlContent.length} chars of HTML)`;
  if (b?.attachment) b.attachment = b.attachment.map((x) => ({ name: x.name, content: `${x.content.slice(0, 24)}… (${x.content.length} chars base64)` }));
  const text = b?.textContent;
  if (text) b.textContent = '(printed below)';
  console.log(`\n--- ${title}: ${call.method} ${call.path}  api-key: ${call.apiKey}  content-type: ${call.contentType}`);
  console.log(JSON.stringify(b, null, 2));
  if (text) console.log(`textContent:\n${text.replace(/^/gm, '  | ')}`);
}

// ---------- the run ----------
const inboxBefore = existsSync(INBOX) ? new Set(readdirSync(INBOX)) : null;
const sites = [];
let shown = {};
try {
  if (!existsSync(ENTRY)) throw new Error('dist/server/entry.mjs is missing: run `npm run build` first');
  await new Promise((ok) => mock.listen(0, '127.0.0.1', ok));
  const MOCK = `http://127.0.0.1:${mock.address().port}/v3`;
  const keyed = { BREVO_API_KEY: FAKE_KEY, BREVO_API_BASE: MOCK, BREVO_LIST_ID: LIST_ID, FORM_NOTIFY_TO: NOTIFY_TO, FORM_SENDER_EMAIL: SENDER };
  const ion = { first: 'Ion', last: 'Popescu', email: 'ion.popescu@example.org' };
  const ana = { first: 'Ana', last: 'Ionescu', email: 'ana.ionescu@example.org' };
  const dan = { first: 'Dan', last: 'Marin', email: 'dan.marin@example.org' };

  console.log('G10 · Brevo wiring against a local mock (the real Brevo is never called)\n');
  const A = await startSite(keyed); sites.push(A);

  // 1. Sign-up form: one e-mail to the school, every field, reply-to the visitor, signature attached.
  let n = calls.length;
  const signup = fill(SIGNUP_FORM, ion);
  let r = await post(A, signup);
  const mail = calls[n];
  check('sign-up 537 -> 303 /inscriere-trimisa/', r.status === 303 && r.to === '/inscriere-trimisa/', `${r.status} ${r.to}`);
  check('sign-up 537 -> exactly one POST /smtp/email, no contact made', calls.length === n + 1 && mail?.path === '/v3/smtp/email');
  if (mail) {
    const b = mail.body;
    const typed = signup.filter(([k, v]) => v && !k.startsWith('_') && k !== 'wpforms[fields][25]' && k !== 'wpforms[fields][70]');
    const missing = typed.filter(([, v]) => !b.textContent.includes(v));
    check('email: to = FORM_NOTIFY_TO, sender = FORM_SENDER_EMAIL', b.to?.[0]?.email === NOTIFY_TO && b.sender?.email === SENDER);
    check('email: replyTo = the visitor', b.replyTo?.email === ion.email && b.replyTo?.name === 'Ion Popescu');
    check('email: subject names the course and the person', /^Înscriere nouă · .+ · Ion Popescu$/.test(b.subject), b.subject);
    check(`email: all ${typed.length} filled fields are in it`, missing.length === 0, missing.map(([k]) => k).join(', '));
    check('email: signature attached as semnatura.png', b.attachment?.[0]?.name === 'semnatura.png' && b.attachment[0].content === PNG);
    check('email: HTML escaped, line breaks kept', b.htmlContent.includes('&lt;b&gt;fără&lt;/b&gt;') && b.htmlContent.includes('<br>'));
    check('mock saw the key header and JSON', mail.apiKey === 'the fake test key' && /json/.test(mail.contentType));
  }
  shown.signup = mail;

  // 2. Newsletter band: one contact on the list, with consent.
  n = calls.length;
  const nl = fill('newsletter', ana);
  r = await post(A, nl);
  const contact = calls[n];
  check('newsletter -> 303 /abonare-trimisa/', r.status === 303 && r.to === '/abonare-trimisa/', `${r.status} ${r.to}`);
  check('newsletter -> POST /contacts {email, names, listIds:[7], updateEnabled:true}', contact?.path === '/v3/contacts'
    && contact.body.email === ana.email && contact.body.attributes?.FIRSTNAME === 'Ana' && contact.body.attributes?.LASTNAME === 'Ionescu'
    && JSON.stringify(contact.body.listIds) === '[7]' && contact.body.updateEnabled === true);
  shown.newsletter = contact;

  // 3. The /abonare/ page form (365) also makes a contact; 4. the contact form (262) an e-mail.
  n = calls.length;
  r = await post(A, fill('wpforms-365', dan));
  check('abonare 365 -> 303 /abonare-trimisa/ + POST /contacts', r.to === '/abonare-trimisa/' && calls[n]?.path === '/v3/contacts'
    && calls[n].body.email === dan.email && calls[n].body.attributes?.FIRSTNAME === 'Dan', `${r.status} ${r.to}`);
  shown.abonare = calls[n];
  n = calls.length;
  r = await post(A, fill('wpforms-262', dan));
  check('contact 262 -> 303 /mesaj-trimis/ + POST /smtp/email', r.to === '/mesaj-trimis/' && calls[n]?.path === '/v3/smtp/email'
    && calls[n].body.replyTo?.email === dan.email && calls[n].body.subject.startsWith('Mesaj nou de pe site'), `${r.status} ${r.to}`);
  shown.contact = calls[n];

  // 5. Newsletter without the consent box: nothing sent, no success page.
  n = calls.length;
  r = await post(A, without(nl, 'OPT_IN'));
  check('newsletter without consent -> /trimitere-esuata/, nothing sent', r.to === '/trimitere-esuata/' && calls.length === n, `${r.status} ${r.to}`);

  // 6. Honeypot filled: dropped silently, nothing sent.
  n = calls.length;
  r = await post(A, withPair(nl, 'website', 'http://spam.example'));
  check('honeypot filled -> dropped, nothing sent', r.status === 303 && calls.length === n, `${r.status} ${r.to}`);

  // 7. Brevo answers with an error: the visitor lands on the error page, never on success.
  fail['/v3/smtp/email'] = 500;
  n = calls.length;
  r = await post(A, signup);
  check('Brevo 500 on e-mail -> /trimitere-esuata/', r.to === '/trimitere-esuata/' && calls.length === n + 1, `${r.status} ${r.to}`);
  fail['/v3/contacts'] = 400;
  r = await post(A, nl);
  check('Brevo 400 on contact -> /trimitere-esuata/', r.to === '/trimitere-esuata/', `${r.status} ${r.to}`);
  delete fail['/v3/smtp/email']; delete fail['/v3/contacts'];
  const errPage = await fetch(A.base + '/trimitere-esuata/');
  const errHtml = await errPage.text();
  check('error page: 200, says nothing was saved, points to office@ridex.ro, noindex', errPage.status === 200
    && errHtml.includes('nu s-a înregistrat nimic') && errHtml.includes('mailto:office@ridex.ro')
    && /<meta name="robots" content="noindex/.test(errHtml));

  // 8. Size cap and unknown form.
  r = await post(A, [['_form', 'newsletter'], ['EMAIL', 'x'.repeat(1_100_000)]]);
  check('body over 1 MB -> 413', r.status === 413, String(r.status));
  r = await post(A, [['_form', 'no-such-form']]);
  check('unknown form -> 400', r.status === 400, String(r.status));

  // 9. Logs: form id + status only, never field values or the key.
  await new Promise((res) => setTimeout(res, 200));
  const inboxLines = A.out.filter((l) => l.includes('[inbox]'));
  const leaks = A.out.filter((l) => [FAKE_KEY, ion.email, ana.email, dan.email, 'Popescu', 'Ionescu', '0722', 'exemplu-'].some((s) => l.includes(s)));
  check('server log: no key, no field values', leaks.length === 0 && inboxLines.length > 0, `${inboxLines.length} [inbox] lines`);
  console.log(inboxLines.map((l) => `  log | ${l.trim()}`).join('\n'));
  stop(A);

  // 10. Rate limit: 10 posts per IP per 10 minutes, the 11th fails and sends nothing.
  const B = await startSite(keyed); sites.push(B);
  n = calls.length;
  const answers = [];
  for (let i = 0; i < 11; i++) answers.push((await post(B, nl)).to);
  check('rate limit: 10 go through, the 11th -> /trimitere-esuata/ and sends nothing',
    answers.slice(0, 10).every((t) => t === '/abonare-trimisa/') && answers[10] === '/trimitere-esuata/' && calls.length === n + 10);
  stop(B);

  // 11. No key, local build: exactly as before (test-inbox/), nothing sent to Brevo.
  const C = await startSite({ BREVO_API_BASE: MOCK, BREVO_LIST_ID: LIST_ID, FORM_NOTIFY_TO: NOTIFY_TO, FORM_SENDER_EMAIL: SENDER }); sites.push(C);
  n = calls.length;
  const before = new Set(existsSync(INBOX) ? readdirSync(INBOX) : []);
  r = await post(C, signup);
  const fresh = (existsSync(INBOX) ? readdirSync(INBOX) : []).filter((f) => !before.has(f));
  const saved = fresh.length === 1 ? JSON.parse(readFileSync(join(INBOX, fresh[0]), 'utf8')) : null;
  check('no key, local -> /inscriere-trimisa/, saved to test-inbox/, nothing sent', r.to === '/inscriere-trimisa/' && calls.length === n
    && saved?.form === SIGNUP_FORM && saved.fields['wpforms[fields][5]'] === ion.email && !('website' in saved.fields), fresh.join(', '));
  stop(C);

  // 12. No key on Vercel: discarded and logged, nothing saved, nothing sent.
  const D = await startSite({ VERCEL: '1', BREVO_API_BASE: MOCK }); sites.push(D);
  n = calls.length;
  const before2 = new Set(existsSync(INBOX) ? readdirSync(INBOX) : []);
  r = await post(D, nl);
  await new Promise((res) => setTimeout(res, 200));
  const fresh2 = (existsSync(INBOX) ? readdirSync(INBOX) : []).filter((f) => !before2.has(f));
  check('no key, Vercel -> /abonare-trimisa/, discarded + logged, nothing saved or sent', r.to === '/abonare-trimisa/'
    && calls.length === n && fresh2.length === 0 && D.out.some((l) => l.includes('[inbox] preview: discarded newsletter')));
  stop(D);

  console.log('\n=== Recorded payloads (what Brevo would have received) ===');
  show('sign-up form 537 -> e-mail', shown.signup);
  show('newsletter band -> contact', shown.newsletter);
  show('abonare page 365 -> contact', shown.abonare);
  show('contact form 262 -> e-mail', shown.contact);
  console.log(`\nMock recorded ${calls.length} requests in all; every one carried ${calls.every((c) => c.apiKey === 'the fake test key') ? 'the fake test key' : 'A WRONG KEY'}.`);
} catch (e) {
  check(`run finished (${e.message})`, false);
} finally {
  for (const s of sites) stop(s);
  for (const c of children) if (c.exitCode === null) c.kill('SIGKILL');
  mock.close();
  if (existsSync(INBOX)) {
    for (const f of readdirSync(INBOX)) if (!inboxBefore?.has(f)) rmSync(join(INBOX, f));
    if (!inboxBefore && readdirSync(INBOX).length === 0) rmdirSync(INBOX);
  }
}
const failed = results.filter((x) => !x.ok).length;
console.log(`\nG10 ${results.length - failed}/${results.length} ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
