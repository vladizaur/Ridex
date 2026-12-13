#!/usr/bin/env node
// G9 helper: a pass-through on 127.0.0.1 in front of the protected Vercel preview, so the
// unchanged G2-G8 scripts can run against the preview with --base http://127.0.0.1:<port>.
//
//   VERCEL_AUTOMATION_BYPASS_SECRET=... node scripts/golden/g9-proxy.mjs --target https://<preview>.vercel.app [--port 4399]
//
// Every answer comes from the preview as it is (status, headers, body, compression). The proxy only:
//   - adds the x-vercel-protection-bypass header on the way to the preview (the secret comes from
//     the environment, is never printed and never goes to any other host),
//   - sets Host, and Origin/Referer when present, to the preview's origin (the form endpoint checks Origin),
//   - turns a Location that names the preview back into the proxy's address,
//   - never follows redirects.
// It listens on 127.0.0.1 only and stops on Ctrl-C (or when the parent stops it).
import http from 'node:http';
import https from 'node:https';
import { args } from './lib.mjs';

export function startProxy({ target, port = 0, secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET }) {
  const up = new URL(target);
  if (up.protocol !== 'https:') throw new Error('target must be https');
  if (/(^|\.)ridex\.ro$/.test(up.hostname)) throw new Error('target must be the preview, never ridex.ro');
  if (up.hostname === 'ridex.vercel.app') throw new Error('ridex.vercel.app is not ours: never test it');
  if (!secret) throw new Error('VERCEL_AUTOMATION_BYPASS_SECRET is not set');
  const upOrigin = up.origin;

  const server = http.createServer((req, res) => {
    const self = `http://${req.headers.host}`;
    const h = { ...req.headers, host: up.host, 'x-vercel-protection-bypass': secret };
    for (const k of ['origin', 'referer']) if (h[k]) h[k] = String(h[k]).replace(self, upOrigin);
    delete h.connection;
    const out = https.request({ host: up.hostname, port: 443, servername: up.hostname, path: req.url,
      method: req.method, headers: h }, (r) => {
      const rh = { ...r.headers };
      if (rh.location) rh.location = rh.location.replace(upOrigin, self);
      res.writeHead(r.statusCode, rh);
      r.pipe(res);
    });
    out.setTimeout(30000, () => out.destroy(new Error('timeout')));
    out.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(out);
  });
  return new Promise((ok, no) => {
    server.on('error', no);
    server.listen(port, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args();
  if (typeof a.target !== 'string') {
    console.error('usage: VERCEL_AUTOMATION_BYPASS_SECRET=... g9-proxy.mjs --target https://<preview>.vercel.app [--port N]');
    process.exit(2);
  }
  const { server, url } = await startProxy({ target: a.target, port: Number(a.port || 4399) });
  console.log(`g9-proxy: ${url} -> ${new URL(a.target).origin}`);
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
