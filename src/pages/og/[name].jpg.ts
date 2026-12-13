// Stage 4: the Open Graph image of every page, 1200x630, made at build time from the page's own
// picture (registry.ts, ogImageOf) with the RideX logo on a light card. No text, so no font is needed.
import type { APIRoute, GetStaticPaths } from 'astro';
import path from 'node:path';
import sharp from 'sharp';
import { entries } from '../../components/seo/registry';
import { site } from '../../lib/content';

export const prerender = true;
const W = 1200, H = 630;
const file = (src: string) => path.join(process.cwd(), 'public', decodeURI(src));

export const getStaticPaths = (() =>
  entries().map((e) => ({ params: { name: e.name }, props: { src: e.image.src } }))) satisfies GetStaticPaths;

const made = new Map<string, Promise<Buffer>>();
async function make(src: string): Promise<Buffer> {
  const logoW = 300, padX = 22, padY = 18;
  const logo = await sharp(file((site as any).logo.src)).resize({ width: logoW }).png().toBuffer();
  const logoH = (await sharp(logo).metadata()).height!;
  const cardW = logoW + 2 * padX, cardH = logoH + 2 * padY;
  const card = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cardW}" height="${cardH}"><rect width="${cardW}" height="${cardH}" rx="14" fill="#EEF1EC" fill-opacity="0.94"/></svg>`);
  const shade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#12261E" stop-opacity="0"/><stop offset="1" stop-color="#12261E" stop-opacity="0.55"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`);
  const left = 44, top = H - cardH - 40;
  return sharp(file(src))
    .resize(W, H, { fit: 'cover', position: sharp.strategy.attention })
    .composite([
      { input: shade, left: 0, top: 0 },
      { input: card, left, top },
      { input: logo, left: left + padX, top: top + padY },
    ])
    .jpeg({ quality: 82, progressive: true, mozjpeg: true })
    .toBuffer();
}

export const GET: APIRoute = async ({ props }) => {
  const src = (props as { src: string }).src;
  if (!made.has(src)) made.set(src, make(src));
  return new Response(new Uint8Array(await made.get(src)!), { headers: { 'Content-Type': 'image/jpeg' } });
};
