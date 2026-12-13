// The new ridex.ro, look A · Pe traseu.
// Pages are prerendered; only /api/inbox/ (the local test inbox) runs on demand.
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { oldSiteRedirects } from './src/lib/redirects.mjs';

export default defineConfig({
  site: 'https://www.ridex.ro',
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'always',
  redirects: oldSiteRedirects(),
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  // Trust the Host header only for local test hosts, so the form origin check sees 127.0.0.1 too.
  security: { allowedDomains: [{ hostname: "127.0.0.1" }, { hostname: "localhost" }] },
});
