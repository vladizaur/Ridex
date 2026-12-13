// The new ridex.ro, look A · Pe traseu.
// Pages are prerendered; only /api/inbox/ (the form endpoint) runs on demand.
// Local builds use the Node adapter (npm run serve, npm run golden). A build on Vercel
// (VERCEL=1, set by `vercel build` and by Vercel's own builders) uses the Vercel adapter.
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { oldSiteRedirects } from './src/lib/redirects.mjs';

const onVercel = !!process.env.VERCEL;

export default defineConfig({
  site: 'https://www.ridex.ro',
  output: 'static',
  adapter: onVercel ? vercel() : node({ mode: 'standalone' }),
  trailingSlash: 'always',
  redirects: oldSiteRedirects(),
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  // Trust the Host header only for local test hosts, so the form origin check sees 127.0.0.1 too.
  security: { allowedDomains: [{ hostname: "127.0.0.1" }, { hostname: "localhost" }] },
});
