// 301s from the old site's URL map (content/old-urls.json):
// every old URL whose new path differs, plus the old links that give 404 today.
import { readFileSync } from 'node:fs';

export function oldSiteRedirects() {
  const map = JSON.parse(readFileSync(new URL('../../content/old-urls.json', import.meta.url), 'utf8'));
  const out = {};
  const add = (from, to) => {
    const key = from.replace(/\/$/, '') || '/';
    if (key === '/' || from === to) return;
    out[key] = { status: 301, destination: to };
  };
  for (const u of map.urls) {
    const from = new URL(u.old, 'https://www.ridex.ro').pathname;
    if (u.new && u.new !== from) add(from, u.new);
  }
  for (const b of map.brokenLinks || []) {
    const from = new URL(b.path ?? b.old, 'https://www.ridex.ro').pathname;
    add(from, b.contentLinksTo ?? b.new ?? b.to);
  }
  return out;
}
