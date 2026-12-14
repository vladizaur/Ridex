// Contact sheet: lays several screenshots side by side, scaled, into one JPEG (for quick visual review).
//   node looks/adventure/tools/sheet.mjs <out.jpg> <cell width px> <img...>
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from './cdp.mjs';

const [out, cw, ...files] = process.argv.slice(2);
const b = await launch();
try {
  const s = await b.tab({ width: 400, height: 400, scale: 1, mobile: false });
  const urls = files.map((f) => `data:image/jpeg;base64,${readFileSync(f).toString('base64')}`);
  const jpg = await s.js(`(async () => {
    const ims = await Promise.all(${JSON.stringify(urls)}.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; })));
    const w = ${Number(cw)}, gap = 6, hs = ims.map((i) => Math.round(i.height * w / i.width)), h = Math.max(...hs);
    const c = Object.assign(document.createElement('canvas'), { width: ims.length * (w + gap) - gap, height: h });
    const g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((i, k) => g.drawImage(i, k * (w + gap), 0, w, hs[k]));
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  })()`);
  writeFileSync(out, Buffer.from(jpg, 'base64'));
} finally { await b.close(); }
