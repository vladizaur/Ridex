// Test endpoint for every form on the site. Locally it saves the entry as JSON in test-inbox/
// (gitignored); on the Vercel preview it discards it. Either way it sends the visitor to the
// right "sent" page and nothing goes anywhere else: wiring the forms to the real inbox or Brevo
// waits for the user's yes.
import type { APIRoute } from 'astro';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const prerender = false;

const NEXT: Record<string, string> = {
  'wpforms-537': '/inscriere-trimisa/',
  'wpforms-557': '/inscriere-trimisa/',
  'wpforms-550': '/inscriere-trimisa/',
  'wpforms-547': '/inscriere-trimisa/',
  'wpforms-262': '/mesaj-trimis/',
  'wpforms-365': '/abonare-trimisa/',
  newsletter: '/abonare-trimisa/',
};
const MAX_BYTES = 1_000_000; // a drawn signature arrives as a data URL, so allow room for it

export const POST: APIRoute = async ({ request, redirect }) => {
  const raw = await request.text();
  if (Buffer.byteLength(raw) > MAX_BYTES) return new Response('Prea mare.', { status: 413 });

  const params = new URLSearchParams(raw);
  const form = params.get('_form') ?? '';
  const next = NEXT[form];
  if (!next) return new Response('Formular necunoscut.', { status: 400 });

  const fields: Record<string, string | string[]> = {};
  for (const [k, v] of params) {
    if (k.startsWith('_')) continue;
    const had = fields[k];
    fields[k] = had === undefined ? v : Array.isArray(had) ? [...had, v] : [had, v];
  }

  const receivedAt = new Date().toISOString();
  // On the Vercel preview nothing is kept or sent: only the form id and field count go to the
  // function log (no values), then the visitor sees the same "sent" page.
  if (process.env.VERCEL) {
    console.log(`[inbox] preview: discarded ${form} (${Object.keys(fields).length} fields) at ${receivedAt}`);
    return redirect(next, 303);
  }
  const dir = path.resolve(process.cwd(), 'test-inbox');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${receivedAt.replace(/[:.]/g, '-')}-${form}.json`);
  await writeFile(file, JSON.stringify({ form, page: params.get('_page') ?? '', receivedAt, fields }, null, 2) + '\n');

  return redirect(next, 303);
};
