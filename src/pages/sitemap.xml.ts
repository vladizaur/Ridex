// Stage 4: every indexable page (the noindex ones, like forms and "sent" pages, stay out).
import type { APIRoute } from 'astro';
import { entries, urlOf, abs, bucharest } from '../components/seo/registry';

export const prerender = true;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = () => {
  const urls = entries().filter((e) => e.index).map((e) => {
    const d = e.doc?.data;
    const when = d?.modified || d?.date;
    return [
      '  <url>',
      `    <loc>${esc(urlOf(e.path))}</loc>`,
      when ? `    <lastmod>${bucharest(String(when))}</lastmod>` : '',
      `    <image:image><image:loc>${esc(abs(e.image.src))}</image:loc></image:image>`,
      '  </url>',
    ].filter(Boolean).join('\n');
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
