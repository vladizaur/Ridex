// Every form on the site posts here (the sign-up forms, contact, the newsletter band and the
// /abonare/ page). What happens to an entry depends on the environment (see lib/env.ts):
//   BREVO_API_KEY set     -> sent through Brevo: sign-ups and contact messages as an e-mail to
//                            FORM_NOTIFY_TO (from FORM_SENDER_EMAIL, reply-to the visitor);
//                            newsletter sign-ups as a contact added to list BREVO_LIST_ID, only
//                            with the consent box ticked. If Brevo says no, the visitor lands on
//                            /trimitere-esuata/ and nothing claims success.
//   no key, on Vercel     -> discarded and logged (the public preview keeps nothing).
//   no key, local build   -> saved as JSON in test-inbox/ (the golden checks read it).
// BREVO_API_BASE (default https://api.brevo.com/v3) lets the tests point at a local mock.
// Logs carry the form id and a status only: never field values, never the key.
// Guards in every mode: a body size cap, a hidden trap field ("website") and a per-IP limit.
// The sign-up forms add nobody to the newsletter: their only optional box (121) is about photos,
// and the GDPR box (48) must be ticked to send at all, so it is no free newsletter yes.
import type { APIRoute } from 'astro';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import formsData from '../../../content/data/forms.json';
import coursesData from '../../../content/data/courses.json';

export const prerender = false;

type Kind = 'signup' | 'message' | 'subscribe';
type Spec = { next: string; kind: Kind; email: string; first: string; last?: string; consent?: string };
const SIGNUP: Spec = { next: '/inscriere-trimisa/', kind: 'signup', email: 'wpforms[fields][5]', first: 'wpforms[fields][3]', last: 'wpforms[fields][28]' };
const FORMS: Record<string, Spec> = {
  'wpforms-537': SIGNUP,
  'wpforms-557': SIGNUP,
  'wpforms-550': SIGNUP,
  'wpforms-547': SIGNUP,
  'wpforms-262': { next: '/mesaj-trimis/', kind: 'message', email: 'wpforms[fields][2]', first: 'wpforms[fields][1]' },
  'wpforms-365': { next: '/abonare-trimisa/', kind: 'subscribe', email: 'wpforms[fields][2]', first: 'wpforms[fields][1][first]', last: 'wpforms[fields][1][last]', consent: 'wpforms[fields][4][]' },
  newsletter: { next: '/abonare-trimisa/', kind: 'subscribe', email: 'EMAIL', first: 'FIRSTNAME', last: 'LASTNAME', consent: 'OPT_IN' },
};
const FAILED = '/trimitere-esuata/';
const TRAP = 'website';
const MAX_BYTES = 1_000_000; // a drawn signature arrives as a data URL
const WINDOW_MS = 10 * 60_000;
const MAX_POSTS = 10; // per IP per window
const TIMEOUT_MS = 8_000;

type Fields = Record<string, string | string[]>;
const log = (form: string, status: string) => console.log(`[inbox] ${form} ${status}`);

export const POST: APIRoute = async (ctx) => {
  const { request, redirect } = ctx;
  const raw = await readCapped(request, MAX_BYTES);
  if (raw === null) return new Response('Prea mare.', { status: 413 });
  const params = new URLSearchParams(raw);
  const form = params.get('_form') ?? '';
  const spec = Object.hasOwn(FORMS, form) ? FORMS[form] : undefined;
  if (!spec) { log('unknown-form', '400'); return new Response('Formular necunoscut.', { status: 400 }); }

  if (tooMany(ipOf(ctx))) { log(form, 'rate-limited'); return redirect(FAILED, 303); }
  if ((params.get(TRAP) ?? '') !== '') { log(form, 'trap-filled, dropped'); return redirect(spec.next, 303); }

  const fields: Fields = {};
  for (const [k, v] of params) {
    if (k.startsWith('_') || k === TRAP) continue;
    const had = fields[k];
    fields[k] = had === undefined ? v : Array.isArray(had) ? [...had, v] : [had, v];
  }
  const receivedAt = new Date().toISOString();
  const page = params.get('_page') ?? '';

  const key = process.env.BREVO_API_KEY;
  if (key) {
    const status = await sendViaBrevo(form, spec, fields, page, key);
    log(form, status);
    return redirect(status === 'sent' || status === 'subscribed' ? spec.next : FAILED, 303);
  }

  if (process.env.VERCEL) {
    console.log(`[inbox] preview: discarded ${form} (${Object.keys(fields).length} fields) at ${receivedAt}`);
    return redirect(spec.next, 303);
  }

  const dir = path.resolve(process.cwd(), 'test-inbox');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${receivedAt.replace(/[:.]/g, '-')}-${form}.json`);
  await writeFile(file, JSON.stringify({ form, page, receivedAt, fields }, null, 2) + '\n');
  return redirect(spec.next, 303);
};

// ---------- Brevo ----------

async function sendViaBrevo(form: string, spec: Spec, fields: Fields, page: string, key: string): Promise<string> {
  const base = (process.env.BREVO_API_BASE || 'https://api.brevo.com/v3').replace(/\/+$/, '');
  const email = one(fields[spec.email]).trim();
  const first = one(fields[spec.first]).trim();
  const last = spec.last ? one(fields[spec.last]).trim() : '';

  if (spec.kind === 'subscribe') {
    if (!isEmail(email)) return 'bad-email';
    if (!one(fields[spec.consent!])) return 'no-consent';
    const listId = Number(process.env.BREVO_LIST_ID);
    if (!Number.isInteger(listId) || listId <= 0) return 'config-missing BREVO_LIST_ID';
    const attributes: Record<string, string> = {};
    if (first) attributes.FIRSTNAME = clean(first).slice(0, 100);
    if (last) attributes.LASTNAME = clean(last).slice(0, 100);
    const r = await brevo(base, '/contacts', key, { email, attributes, listIds: [listId], updateEnabled: true });
    return r === 201 || r === 204 ? 'subscribed' : `brevo-error ${r}`;
  }

  const to = process.env.FORM_NOTIFY_TO?.trim();
  const from = process.env.FORM_SENDER_EMAIL?.trim();
  if (!to) return 'config-missing FORM_NOTIFY_TO';
  if (!from) return 'config-missing FORM_SENDER_EMAIL';
  const who = clean([first, last].filter(Boolean).join(' ')).slice(0, 70);
  const what = spec.kind === 'signup' ? `Înscriere nouă · ${COURSE[form] ?? form}` : 'Mesaj nou de pe site';
  const { html, text, attachment } = letter(form, fields, page, what, who);
  const body: Record<string, unknown> = {
    sender: { email: from, name: 'Site RideX' },
    to: [{ email: to }],
    subject: clean(`${what}${who ? ` · ${who}` : ''}`).slice(0, 180),
    htmlContent: html,
    textContent: text,
  };
  if (isEmail(email)) body.replyTo = who ? { email, name: who } : { email };
  if (attachment) body.attachment = [attachment];
  const r = await brevo(base, '/smtp/email', key, body);
  return r === 201 || r === 202 ? 'sent' : `brevo-error ${r}`;
}

/** One POST to Brevo; returns the HTTP status, or a word when there was no answer. */
async function brevo(base: string, route: string, key: string, body: unknown): Promise<number | string> {
  try {
    const res = await fetch(base + route, {
      method: 'POST',
      headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.arrayBuffer().catch(() => undefined); // the answer may echo data: read it, never log it
    return res.status;
  } catch (e) {
    return (e as Error)?.name === 'TimeoutError' ? 'timeout' : 'unreachable';
  }
}

// Field labels and order from the form data, so the e-mail reads like the form.
type Label = { key: string; label: string; signature?: boolean };
const LABELS: Record<string, Label[]> = {};
for (const f of (formsData as any).wpforms) {
  const out: Label[] = [];
  for (const x of f.fields) {
    if (x.type === 'layout' || x.type === 'content') continue;
    const name = `wpforms[fields][${x.id}]`;
    // The sign-up forms carry two unlabeled price fields: 70 the base price, 105 the calculator's helper.
    const label = String(x.label || '').trim()
      || (x.type === 'hidden' && x.id === 70 ? 'Preț de bază (lei)' : x.calculated ? 'Calcul preț (intern)' : `Câmp ${x.id}`);
    if (x.type === 'name' && (x.inputs ?? []).length > 1) {
      for (const p of x.inputs) out.push({ key: p.name, label: `${label} (${String(p.placeholder ?? '').replace(/\s*\*$/, '').toLowerCase()})` });
    } else if (x.type === 'checkbox' || x.type === 'gdpr-checkbox') {
      out.push({ key: `${name}[]`, label });
    } else {
      out.push({ key: x.inputs?.[0]?.name ?? name, label, signature: x.type === 'signature' });
    }
  }
  LABELS[f.id] = out;
}
const COURSE: Record<string, string> = {};
for (const c of coursesData as any[]) if (c.formId) COURSE[c.formId] = c.title;

function letter(form: string, fields: Fields, page: string, what: string, who: string) {
  const rows: [string, string][] = [];
  let attachment: { content: string; name: string } | undefined;
  const seen = new Set<string>();
  const add = (label: string, key: string, signature = false) => {
    seen.add(key);
    const v = fields[key];
    if (signature) {
      const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(one(v));
      if (m) attachment = { content: m[1], name: 'semnatura.png' };
      rows.push([label, m ? 'atașată (semnatura.png)' : '—']);
      return;
    }
    const s = (Array.isArray(v) ? v.join(', ') : v ?? '').trim();
    rows.push([label, s || '—']);
  };
  for (const l of LABELS[form] ?? []) add(l.label, l.key, l.signature);
  for (const k of Object.keys(fields)) if (!seen.has(k)) add(k, k);
  const when = new Date().toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest' });
  const foot = `Trimis de pe ${page || 'site'} la ${when} (ora României).`;
  const reply = who ? `Răspunde la acest e-mail ca să-i scrii direct lui ${who}.` : 'Răspunde la acest e-mail ca să-i scrii direct.';
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1d1d1b">`
    + `<h2 style="margin:0 0 12px">${esc(what)}</h2>`
    + `<table cellpadding="6" style="border-collapse:collapse;font-size:14px">`
    + rows.map(([l, v]) => `<tr><th align="left" valign="top" style="border-bottom:1px solid #ddd;padding-right:16px">${esc(l)}</th>`
      + `<td style="border-bottom:1px solid #ddd">${esc(v).replace(/\r?\n/g, '<br>')}</td></tr>`).join('')
    + `</table><p style="font-size:13px;color:#555">${esc(foot)}<br>${esc(reply)}</p></body></html>`;
  const text = `${what}\n\n${rows.map(([l, v]) => `${l}: ${v}`).join('\n')}\n\n${foot}\n${reply}\n`;
  return { html, text, attachment };
}

// ---------- guards and small helpers ----------

async function readCapped(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel().catch(() => undefined); return null; }
    parts.push(value);
  }
  return Buffer.concat(parts).toString('utf8');
}

const hits = new Map<string, number[]>();
function tooMany(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5_000) for (const [k, ts] of hits) if (now - ts[ts.length - 1] >= WINDOW_MS) hits.delete(k);
  return recent.length > MAX_POSTS;
}
function ipOf(ctx: Parameters<APIRoute>[0]): string {
  let ip = '';
  try { ip = ctx.clientAddress ?? ''; } catch { /* the adapter may not know it */ }
  const h = ctx.request.headers;
  return ip || h.get('x-real-ip') || (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] ?? '' : v ?? '');
const isEmail = (s: string) => s.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/.test(s);
const clean = (s: string) => s.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
