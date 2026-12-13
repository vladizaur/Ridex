// A small renderer for the markdown stage 2 wrote from the old site.
// It knows only what that content uses: headings, "- " lists, paragraphs
// with hard breaks, images, linked images, links and marker comments.

export type Block =
  | { t: 'h'; level: number; text: string }
  | { t: 'p'; lines: string[] }
  | { t: 'ul'; items: string[] }
  | { t: 'img'; items: { alt: string; src: string; href?: string }[] }
  | { t: 'marker'; kind: string; arg: string; title?: string };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const unescapeMd = (s: string) => s.replace(/\\([0-9#*_\-\[\]()!.+>|"\\])/g, '$1');

/** Inline markdown -> HTML. */
export function inline(src: string): string {
  let s = esc(unescapeMd(src));
  // linked image
  s = s.replace(/\[!\[([^\]]*)\]\(([^)\s]+)\)\]\(([^)\s]+)\)/g, (_, alt, img, href) =>
    `<a href="${fixHref(href)}"><img src="${img}" alt="${alt}" loading="lazy" decoding="async"></a>`);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, img) => `<img src="${img}" alt="${alt}" loading="lazy" decoding="async">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
    const h = fixHref(href);
    const ext = /^https?:/.test(h) && !/ridex\.ro/.test(h);
    return `<a href="${h}"${ext ? ' rel="noopener" target="_blank"' : ''}>${text}</a>`;
  });
  // bare e-mail addresses become mailto links
  s = s.replace(/(^|[\s(>])([a-z0-9._-]+@ridex\.ro)\b/gi, (_, pre, mail) => `${pre}<a href="mailto:${mail}">${mail}</a>`);
  return s;
}

/** Old links that 404 today point at the page they meant. */
export function fixHref(h: string): string {
  return h
    .replace(/^https?:\/\/(www\.)?ridex\.ro/, '')
    .replace(/^\/off-road-camp-by-honda\/?/, '/off-road-camp/')
    .replace(/^\/transilvania-tour\/?$/, '/ridex-transylvania-tour/') || '/';
}

export function parse(body: string): Block[] {
  const out: Block[] = [];
  const lines = body.replace(/\r/g, '').split('\n');
  let buf: string[] = [];
  const flush = () => {
    if (!buf.length) return;
    const b = buf;
    buf = [];
    if (b.every((l) => /^[-*] /.test(l))) return void out.push({ t: 'ul', items: b.map((l) => l.slice(2)) });
    const imgRe = /^\s*(\[)?!\[([^\]]*)\]\(([^)\s]+)\)(?:\]\(([^)\s]+)\))?\s*$/;
    if (b.every((l) => imgRe.test(l))) {
      return void out.push({
        t: 'img',
        items: b.map((l) => { const m = l.match(imgRe)!; return { alt: m[2], src: m[3], href: m[4] }; }),
      });
    }
    out.push({ t: 'p', lines: b });
  };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, (m) => (m.length >= 2 && m.startsWith('  ') ? '  ' : ''));
    const trimmed = line.trim();
    if (!trimmed) { flush(); continue; }
    const c = trimmed.match(/^<!--\s*(.*?)\s*-->$/);
    if (c) {
      flush();
      const m = c[1].match(/^(\/?[a-z]+)(?::(\S+))?(?:\s+"([^"]*)")?/);
      if (m) out.push({ t: 'marker', kind: m[1], arg: m[2] ?? '', title: m[3] });
      continue;
    }
    const h = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (h) { flush(); out.push({ t: 'h', level: h[1].length, text: h[2] }); continue; }
    // a list item starts a new block when the paragraph before it was not a list
    if (/^[-*] /.test(trimmed) && buf.length && !/^[-*] /.test(buf[buf.length - 1])) flush();
    if (!/^[-*] /.test(trimmed) && buf.length && /^[-*] /.test(buf[buf.length - 1])) flush();
    buf.push(line.replace(/^\s+/, ''));
  }
  flush();
  return out;
}

export function para(lines: string[]): string {
  return lines
    .map((l, i) => inline(l.replace(/\s+$/, '')) + (i < lines.length - 1 ? (/ {2}$/.test(l) ? '<br>' : ' ') : ''))
    .join('');
}

/** Blocks -> HTML. Markers are dropped; pages place forms and videos themselves. */
export function render(blocks: Block[], opts: { shift?: number } = {}): string {
  const shift = opts.shift ?? 0;
  return blocks
    .map((b) => {
      switch (b.t) {
        case 'h': {
          const lv = Math.min(6, Math.max(2, b.level + shift));
          return `<h${lv}>${inline(b.text)}</h${lv}>`;
        }
        case 'p': return `<p>${para(b.lines)}</p>`;
        case 'ul': return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`;
        case 'img':
          return b.items
            .map((i) => {
              const img = `<img src="${esc(i.src)}" alt="${esc(i.alt)}" loading="lazy" decoding="async">`;
              return `<figure class="prose-fig">${i.href ? `<a href="${esc(fixHref(i.href))}">${img}</a>` : img}</figure>`;
            })
            .join('');
        default: return '';
      }
    })
    .join('\n');
}

export const md = (body: string, opts?: { shift?: number }) => render(parse(body), opts);

/** Cut the shared tail (sign-up links + newsletter) the old theme put on every page. */
export function stripTail(blocks: Block[]): Block[] {
  const i = blocks.findIndex(
    (b) => (b.t === 'h' && /^Vino la RideX Training/i.test(b.text)) ||
      (b.t === 'p' && /^Abonează-te la RideX Newsletter/i.test(b.lines[0] ?? '')),
  );
  return i === -1 ? blocks : blocks.slice(0, i);
}

/** Split blocks at headings of a given level: [{title, blocks}]. Blocks before the first heading get title ''. */
export function sections(blocks: Block[], level: number) {
  const out: { title: string; blocks: Block[] }[] = [{ title: '', blocks: [] }];
  for (const b of blocks) {
    if (b.t === 'h' && b.level === level) out.push({ title: b.text, blocks: [] });
    else out[out.length - 1].blocks.push(b);
  }
  return out.filter((s) => s.title || s.blocks.length);
}

export const plain = (s: string) => unescapeMd(s).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+$/, '');
