#!/usr/bin/env python3
"""Import the live RideX WordPress site into content/ and public/media/.

Read only: plain GET requests to https://www.ridex.ro (sitemaps, WP REST API, the public
pages and the images in wp-content/uploads they use). No login, no form is ever sent.

    python3 -I scripts/import/import.py            # reuse scripts/import/.cache
    python3 -I scripts/import/import.py --refresh  # fetch everything again

Stdlib only. Every run rebuilds what it owns from scratch:
    content/pages/*.md     one file per old page and archive (front matter + Markdown body)
    content/posts/*.md     one file per article
    content/data/*.json    site, courses, team, videos, forms, partners, home, categories
    content/media.json     every image the pages use, with its alt text and where it is used
    content/old-urls.json  every old URL and its new path
    public/media/YYYY/MM/  the images themselves (only the ones the pages use)
"""
import hashlib
import html
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlparse

SITE = 'https://www.ridex.ro'
HOSTS = {'www.ridex.ro', 'ridex.ro'}
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/131.0 Safari/537.36')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(ROOT, 'scripts', 'import', '.cache')
CONTENT = os.path.join(ROOT, 'content')
MEDIA = os.path.join(ROOT, 'public', 'media')
REFRESH = '--refresh' in sys.argv
MEDIA_LIMIT = 300 * 1024 * 1024

# Intended new paths. Default: the new site keeps the old path (answers 200 there).
# Only these move, each with a 301 from the old path.
MOVED = {
    '/abonare-brevo-build/': '/abonare/',  # a Brevo test copy of the sign-up page
}
TAG_TARGET = '/news/'                     # tag archives fold into the news list
# Links on the old pages that point to a path the old site answers 404 for: the content
# links to the page they meant instead (listed in old-urls.json brokenLinks).
BROKEN_LINKS = {
    '/transilvania-tour/': '/ridex-transylvania-tour/',
    '/off-road-camp-by-honda/': '/off-road-camp/',
}


# ---------------------------------------------------------------- fetching

def fetch(url, binary=False):
    """GET with a disk cache. Returns (body, meta); meta has status, final url, headers."""
    key = hashlib.sha1(url.encode()).hexdigest()[:20]
    path = os.path.join(CACHE, key)
    if not REFRESH and os.path.exists(path) and os.path.exists(path + '.json'):
        with open(path + '.json') as f:
            meta = json.load(f)
        with open(path, 'rb') as f:
            data = f.read()
        return (data if binary else data.decode('utf-8', 'replace')), meta
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={
                'User-Agent': UA, 'Accept': '*/*', 'Accept-Language': 'ro,en;q=0.8'})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
                meta = {'url': url, 'final': r.geturl(), 'status': r.status,
                        'headers': {k.lower(): v for k, v in r.headers.items()}}
            break
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                data, meta = b'', {'url': url, 'final': url, 'status': e.code, 'headers': {}}
                break
            last = e
        except Exception as e:  # network hiccup: retry
            last = e
        time.sleep(2 * (attempt + 1))
    else:
        raise SystemExit(f'fetch failed: {url}: {last}')
    os.makedirs(CACHE, exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data)
    with open(path + '.json', 'w') as f:
        json.dump(meta, f)
    time.sleep(0.25)  # be gentle with the live site
    return (data if binary else data.decode('utf-8', 'replace')), meta


def rest(kind):
    items, page = [], 1
    while True:
        body, meta = fetch(f'{SITE}/wp-json/wp/v2/{kind}?per_page=100&page={page}')
        items += json.loads(body)
        if page >= int(meta['headers'].get('x-wp-totalpages', '1')):
            return items
        page += 1


# ---------------------------------------------------------------- helpers

def path_of(url):
    p = urlparse(url).path or '/'
    return p if p.endswith('/') else p + '/'


def abs_url(u, base=SITE + '/'):
    u = html.unescape(u.strip())
    if u.startswith('//'):
        u = 'https:' + u
    return urljoin(base, u)


def is_upload(u):
    p = urlparse(u)
    return p.netloc in HOSTS and p.path.startswith('/wp-content/uploads/')


def upload_key(u):
    """Comparable key for an upload URL (host and scheme dropped)."""
    return unquote(urlparse(u).path)


def local_media(u):
    """/wp-content/uploads/2025/01/x.jpg -> /media/2025/01/x.jpg"""
    return '/media/' + upload_key(u)[len('/wp-content/uploads/'):]


def clean(s):
    return re.sub(r'\s+', ' ', html.unescape(s or '')).strip()


def strip_tags(s):
    return clean(re.sub(r'<[^>]+>', ' ', s or ''))


def cf_decode(hexs):
    b = bytes.fromhex(hexs)
    return bytes(x ^ b[0] for x in b[1:]).decode('utf-8')


def decode_emails(h):
    """Undo Cloudflare e-mail obfuscation so the real addresses are kept."""
    h = re.sub(r'<(a|span)\b[^>]*data-cfemail="([0-9a-fA-F]+)"[^>]*>.*?</\1>',
               lambda m: cf_decode(m.group(2)), h, flags=re.S)
    return re.sub(r'(?:https?://www\.ridex\.ro)?/cdn-cgi/l/email-protection#([0-9a-fA-F]+)',
                  lambda m: 'mailto:' + cf_decode(m.group(1)), h)


def area(h, marker, end_markers):
    i = h.find(marker)
    if i < 0:
        return ''
    i = h.rfind('<', 0, i)
    ends = [j for j in (h.find(m, i + 1) for m in end_markers) if j > 0]
    j = min(ends) if ends else len(h)
    return h[i:h.rfind('<', 0, j) if j < len(h) else j]


def meta_tag(h, attr, name):
    m = re.search(r'<meta\s+[^>]*%s="%s"[^>]*>' % (attr, re.escape(name)), h)
    if not m:
        return None
    c = re.search(r'content="([^"]*)"', m.group(0))
    return html.unescape(c.group(1)) if c else None


def seo_of(h):
    head = h[:h.find('</head>')] if '</head>' in h else h[:200000]
    title = re.search(r'<title>(.*?)</title>', head, re.S)
    canon = re.search(r'<link rel="canonical" href="([^"]+)"', head)
    return {
        'title': clean(title.group(1)) if title else None,
        'description': meta_tag(head, 'name', 'description'),
        'robots': meta_tag(head, 'name', 'robots'),
        'canonical': canon.group(1) if canon else None,
        'ogTitle': meta_tag(head, 'property', 'og:title'),
        'ogDescription': meta_tag(head, 'property', 'og:description'),
        'ogImage': meta_tag(head, 'property', 'og:image'),
        'ogType': meta_tag(head, 'property', 'og:type'),
    }


# ---------------------------------------------------------------- HTML -> blocks

BLOCK = set('''p div section article aside header footer nav main ul ol li h1 h2 h3 h4 h5
h6 table thead tbody tr td th blockquote figure figcaption dl dt dd pre hr fieldset label
button sr7-slide sr7-txt sr7-bg sr7-content rs-slide rs-layer time'''.split())
SKIP = set('script style noscript svg template select textarea option'.split())
VOID = set('area base br col embed hr img input link meta source track wbr'.split())


class Blocks(HTMLParser):
    """Turns a page's main area into a list of blocks for Markdown.

    Forms, the newsletter and the video playlists become markers; their content goes
    to content/data/forms.json and videos.json instead.
    """

    def __init__(self, link, popup_titles=None):
        super().__init__(convert_charrefs=True)
        self.link = link          # href rewriter
        self.popup_titles = popup_titles or {}
        self.out = []
        self.buf = []
        self.kind = 'p'
        self.skip = None          # (tag, depth) while skipping an element
        self.anchors = []         # [href, start index in buf]
        self.images = []
        self.playlists = 0
        self.divs = 0             # open <div> depth (outside skipped parts)
        self.popups = []          # div depth of each open popup

    # buffer handling
    def flush(self):
        if self.anchors and self.anchors[-1][0]:
            href, start = self.anchors[-1]
            seg = ''.join(self.buf[start:]).strip()
            if seg:
                self.buf = self.buf[:start] + [f'[{seg}]({href})']
        text = ''.join(self.buf).replace(' ', '\n')
        text = '\n'.join(re.sub(r'[ \t\r\f\v]+', ' ', ln).strip() for ln in text.split('\n'))
        text = re.sub(r'\n{2,}', '\n', text).strip()
        if text and re.sub(r'[\s\[\]()]', '', text):
            self.out.append((self.kind, text))
        self.buf = []
        for a in self.anchors:
            a[1] = 0

    def emit(self, block):
        self.flush()
        self.out.append(block)

    def start_skip(self, tag, block=None):
        if block:
            self.emit(block)
        self.skip = [tag, 1]

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get('class') or ''
        if self.skip:
            if tag == self.skip[0] and tag not in VOID:
                self.skip[1] += 1
            return
        if tag in SKIP:
            if tag not in VOID:
                self.start_skip(tag)
            return
        if tag == 'form' and (a.get('id') or '').startswith('wpforms-form-'):
            return self.start_skip('form', ('form', 'wpforms-' + a['id'].rsplit('-', 1)[1]))
        if tag == 'div' and re.search(r'\bsib-form\b', cls):
            return self.start_skip('div', ('newsletter',))
        if tag == 'div' and 'tdm-pm-header' in cls:
            return self.start_skip('div')  # popup title: kept in the popup marker
        if tag == 'div' and 'tdm-popup-modal-wrap' in cls:
            self.divs += 1
            self.popups.append(self.divs)
            uid = (a.get('id') or '').replace('tdm-popup-modal-', '')
            self.emit(('popup', uid, self.popup_titles.get(uid)))
            return
        if tag == 'div':
            self.divs += 1
        if tag == 'div' and re.search(r'\btd_video_playlist_column_\d', cls):
            self.playlists += 1
            return self.start_skip('div', ('playlist', self.playlists))
        if tag == 'span' and re.search(r'display:\s*none', a.get('style') or ''):
            return self.start_skip(tag)  # hidden icon label (shown again as text next to it)
        if tag == 'iframe':
            src = a.get('data-lazy-src') or a.get('data-src') or a.get('src') or ''
            m = re.search(r'youtube(?:-nocookie)?\.com/embed/([\w-]{11})', src)
            self.emit(('video', m.group(1)) if m else ('iframe', src))
            return self.start_skip('iframe')
        if tag in BLOCK:
            self.flush()
            if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
                self.kind = tag
            elif tag in ('li', 'dt', 'dd'):
                self.kind = 'li'
            elif tag == 'hr':
                self.out.append(('hr',))
        if tag == 'br':
            self.buf.append(' ' if self.kind.startswith('h') else ' ')
        if tag == 'a':
            self.anchors.append([self.link(a.get('href')), len(self.buf)])
        img = None
        if tag == 'img':
            src = a.get('data-lazy-src') or a.get('data-src') or a.get('src') or ''
            if src and not src.startswith('data:'):
                img = (src, a.get('alt'))
        if a.get('data-img-url'):
            img = (a['data-img-url'], a.get('alt') or a.get('title'))
        if a.get('data-bg'):  # WP Rocket lazy background (news thumbnails)
            img = (a['data-bg'], a.get('alt') or a.get('title'))
        if img:
            href = self.anchors[-1][0] if self.anchors else None
            if tag == 'a':
                href = self.anchors[-1][0]
            self.images.append({'url': abs_url(img[0]), 'alt': img[1]})
            self.emit(('img', abs_url(img[0]), img[1], href))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip[0]:
                self.skip[1] -= 1
                if self.skip[1] == 0:
                    self.skip = None
            return
        if tag == 'div':
            if self.popups and self.popups[-1] == self.divs:
                self.popups.pop()
                self.emit(('popup-end',))
            self.divs -= 1
        if tag == 'a' and self.anchors:
            href, start = self.anchors.pop()
            seg = ''.join(self.buf[start:]).strip()
            if href and seg:
                lead = ' ' if ''.join(self.buf[start:])[:1].isspace() else ''
                self.buf = self.buf[:start] + [f'{lead}[{seg}]({href}) ']
        if tag in BLOCK:
            self.flush()
            self.kind = 'p'

    def handle_data(self, data):
        if not self.skip:
            self.buf.append(data)

    def blocks(self):
        self.flush()
        return self.out


def md_escape(t):
    return re.sub(r'^(\s*)([#>*+-]|\d+\.\s)', r'\1\\\2', t)


def to_markdown(blocks, media_alt):
    lines, prev = [], None
    for b in blocks:
        k = b[0]
        if k in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            s = '#' * int(k[1]) + ' ' + b[1].replace('\n', ' ')
        elif k == 'p':
            s = '\n'.join(md_escape(x) + ('  ' if i < len(b[1].split('\n')) - 1 else '')
                          for i, x in enumerate(b[1].split('\n')))
        elif k == 'li':
            s = '- ' + b[1].replace('\n', ' ')
        elif k == 'img':
            url, alt, href = b[1], b[2], b[3]
            if not is_upload(url):
                continue
            alt = alt if alt is not None else media_alt(url)
            s = f'![{(alt or "").replace("]", "")}]({local_media(url)})'
            if href:
                s = f'[{s}]({href})'
        elif k == 'video':
            s = f'<!-- youtube:{b[1]} -->'
        elif k == 'iframe':
            s = f'<!-- iframe:{b[1]} -->'
        elif k == 'form':
            s = f'<!-- form:{b[1]} (fields in content/data/forms.json) -->'
        elif k == 'newsletter':
            s = '<!-- newsletter (fields in content/data/forms.json) -->'
        elif k == 'playlist':
            s = f'<!-- videos:playlist-{b[1]} (content/data/videos.json) -->'
        elif k == 'popup':
            s = f'<!-- popup:{b[1]} "{b[2] or ""}" (opens from the button above) -->'
        elif k == 'popup-end':
            s = f'<!-- /popup -->'
        elif k == 'hr':
            s = '---'
        else:
            continue
        if s == prev and k != 'hr':
            continue  # same block twice in a row (desktop + mobile copies)
        sep = '\n' if (k == 'li' and lines and lines[-1].startswith('- ')) else '\n\n'
        lines.append((sep if lines else '') + s)
        prev = s
    return ''.join(lines).strip() + '\n'


# ---------------------------------------------------------------- forms

class FormParser(HTMLParser):
    """Reads one WPForms form into a list of fields."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.fields, self.stack, self.depth = [], [], 0
        self.capture = None       # (field, key) text is going to
        self.cap_tag = None
        self.submit = None
        self.in_button = False
        self.opt = None

    def cur(self):
        return self.stack[-1][0] if self.stack else None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = a.get('class') or ''
        if tag == 'div':
            self.depth += 1
            m = re.match(r'wpforms-\d+-field_(\d+)-container$', a.get('id') or '')
            if m:
                ftype = a.get('data-field-type') or re.search(r'wpforms-field-([\w-]+)', cls).group(1)
                f = {'id': int(m.group(1)), 'type': ftype, 'label': '', 'required': False}
                if self.cur():
                    f['parent'] = self.cur()['id']
                if 'display:none' in (a.get('style') or '').replace(' ', ''):
                    f['conditional'] = True
                if 'wpforms-calculations-field' in cls:
                    f['calculated'] = True
                self.fields.append(f)
                self.stack.append((f, self.depth))
                return
            f = self.cur()
            if f and 'wpforms-field-description' in cls:
                self.capture, self.cap_tag = (f, 'description'), 'div'
            elif f and ftype_text(f) and not self.capture:
                self.capture, self.cap_tag = (f, 'text'), None
        f = self.cur()
        if tag == 'label' and f is not None:
            if 'wpforms-field-sublabel' in cls:
                f.setdefault('sublabels', []).append('')
                self.capture, self.cap_tag = (f, 'sublabels'), 'label'
            elif 'wpforms-field-label-inline' in cls:
                f.setdefault('options', []).append('')
                self.capture, self.cap_tag = (f, 'options'), 'label'
            elif 'wpforms-field-label' in cls:
                self.capture, self.cap_tag = (f, 'label'), 'label'
        if tag == 'legend' and f is not None and 'wpforms-field-label' in cls:
            self.capture, self.cap_tag = (f, 'label'), 'legend'  # radio, checkbox, name
        if tag in ('label', 'legend') and f is not None and 'wpforms-label-hide' in cls:
            f['labelHidden'] = True
        if tag == 'span' and 'wpforms-required-label' in cls and f is not None:
            f['required'] = True
            self.capture_pause = True
        if tag in ('input', 'textarea', 'select') and f is not None:
            t = a.get('type') or tag
            if t not in ('hidden', 'radio', 'checkbox') or f['type'] in ('hidden',):
                f.setdefault('inputs', []).append({k: v for k, v in (
                    ('name', a.get('name')), ('type', t), ('placeholder', a.get('placeholder')),
                    ('value', a.get('value') if t == 'hidden' else None),
                    ('required', 'required' in a or None)) if v})
            if 'required' in a:
                f['required'] = True
        if tag == 'option' and f is not None:
            if 'placeholder' not in cls:
                f.setdefault('options', []).append('')
                self.opt = f
            else:
                self.opt = None
                f['placeholder'] = ''
                self.capture, self.cap_tag = (f, 'placeholder'), 'option'
        if tag == 'button' and a.get('type') == 'submit':
            self.in_button = True
            self.submit = {'text': '', 'altText': a.get('data-alt-text')}

    def handle_endtag(self, tag):
        if tag == 'div':
            if self.stack and self.stack[-1][1] == self.depth:
                self.stack.pop()
                self.capture = None
            if self.capture and self.cap_tag == 'div':
                self.capture = None
            self.depth -= 1
        if self.capture and tag == self.cap_tag:
            self.capture = None
        if tag == 'span':
            self.capture_pause = False
        if tag == 'option':
            self.opt = None
        if tag == 'button':
            self.in_button = False

    def handle_data(self, data):
        if self.in_button and self.submit is not None:
            self.submit['text'] += data
            return
        if getattr(self, 'capture_pause', False):
            return
        if self.opt is not None:
            self.opt['options'][-1] += data
            return
        if self.capture:
            f, key = self.capture
            if key in ('sublabels', 'options'):
                f[key][-1] += data
            else:
                f[key] = f.get(key, '') + data

    def result(self):
        out = []
        for f in self.fields:
            for k in ('label', 'description', 'text', 'placeholder'):
                if k in f:
                    f[k] = clean(f[k])
                    if not f[k] and k != 'label':
                        del f[k]
            for k in ('sublabels', 'options'):
                if k in f:
                    f[k] = [clean(x) for x in f[k] if clean(x)]
            out.append(f)
        sub = clean(self.submit['text']) if self.submit else None
        return out, {'text': sub, 'altText': self.submit.get('altText')} if self.submit else None


def ftype_text(f):
    return f['type'] in ('content', 'html', 'payment-single', 'payment-total', 'divider')


def parse_wpforms(h):
    # WPForms adds an anti-spam decoy field to each form, hidden off screen by this rule;
    # its label is made of words from the other labels. It is not content: left out.
    decoys = set(re.findall(r'#wpforms-(\d+-field_\d+)-container\s*\{\s*position:\s*absolute', h))
    forms = {}
    for m in re.finditer(r'<form\b[^>]*id="wpforms-form-(\d+)"[^>]*>(.*?)</form>', h, re.S):
        p = FormParser()
        p.feed(m.group(2))
        fields, submit = p.result()
        fields = [f for f in fields if f"{m.group(1)}-field_{f['id']}" not in decoys]
        forms['wpforms-' + m.group(1)] = {'fields': fields, 'submit': submit}
    return forms


class TextAndInputs(HTMLParser):
    """Text lines and inputs, in order (for the Brevo newsletter form)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.items, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('script', 'style', 'svg'):
            self.skip += 1
        if 'input--hidden' in (a.get('class') or ''):
            return  # Brevo's hidden anti-spam field
        if tag in ('input', 'textarea', 'button') and not self.skip:
            self.items.append({'input': {k: v for k, v in (
                ('name', a.get('name')), ('type', a.get('type') or tag),
                ('placeholder', a.get('placeholder')), ('required', 'required' in a or None)) if v}})

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'svg') and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip and clean(data):
            self.items.append({'text': clean(data)})


def popup_titles(h):
    """tagDiv popup id -> its title, e.g. 'off-road-camp' -> 'Înscriere RideX Off-Road Camp'."""
    out = {}
    for m in re.finditer(r'id="tdm-popup-modal-([\w-]+)"', h):
        t = re.search(r'<h3 class="tdm-pmh-title">(.*?)</h3>', h[m.end():m.end() + 3000], re.S)
        out[m.group(1)] = strip_tags(t.group(1)) if t else None
    return out


def parse_newsletter(h):
    i = h.find('class="sib-form"')
    if i < 0:
        return None
    i = h.rfind('<', 0, i)
    j = h.find('</form>', i)
    p = TextAndInputs()
    p.feed(h[i:j + 7])
    title = re.search(r'<h3 class="tdm-pmh-title">(.*?)</h3>', h[max(0, i - 3000):i], re.S)
    texts = [x['text'] for x in p.items if 'text' in x]
    inputs = [x['input'] for x in p.items if 'input' in x and x['input'].get('type') != 'hidden']
    return {'title': strip_tags(title.group(1)) if title else None, 'texts': texts,
            'fields': [x for x in inputs if x.get('type') not in ('submit', 'button')],
            'submit': next((t for t in reversed(texts) if t.isupper()), None)}


# ---------------------------------------------------------------- structured bits

def parse_nav(header):
    m = re.search(r'<ul[^>]*id="menu-[^"]*"[^>]*>', header)
    if not m:
        return []
    root, stack, depth = [], [], 0
    pos = m.end()
    for t in re.finditer(r'<(/?)(ul|li|a)\b([^>]*)>|<[^>]*>|([^<]+)', header[pos:]):
        close, tag, attrs, text = t.groups()
        if tag is None and text is None:
            continue  # another tag (div, i, span): its text still counts
        if text is not None:
            if stack and stack[-1].get('_in_a') and clean(text):
                stack[-1]['label'] = (stack[-1].get('label', '') + ' ' + clean(text)).strip()
            continue
        if tag == 'ul':
            depth += -1 if close else 1
            if depth < 0:
                break
        elif tag == 'li' and not close:
            node = {'label': '', 'href': None, 'children': []}
            (stack[-1]['children'] if stack else root).append(node)
            stack.append(node)
        elif tag == 'li' and close and stack:
            stack.pop()
        elif tag == 'a' and stack:
            if close:
                stack[-1].pop('_in_a', None)
            else:
                href = re.search(r'href="([^"]*)"', attrs)
                stack[-1]['href'] = href.group(1) if href else None
                stack[-1]['_in_a'] = True

    def tidy(n):
        n.pop('_in_a', None)
        return {'label': n['label'], 'href': n['href'],
                **({'children': [tidy(c) for c in n['children']]} if n['children'] else {})}
    return [tidy(n) for n in root]


def parse_playlists(h):
    out = []
    parts = h.split('td_video_playlist_title')[1:]
    for seg in parts:
        title = re.search(r'td_video_title_text">(.*?)</div>', seg, re.S)
        vids = re.findall(r'data-video-id="([\w-]{11})".*?class="td_video_title">(.*?)</div>'
                          r'\s*<div class="td_video_time">(.*?)</div>', seg, re.S)
        out.append({'title': strip_tags(title.group(1)).rstrip(' /') if title else None,
                    'videos': [{'id': v, 'title': strip_tags(t), 'duration': clean(d),
                                'url': f'https://www.youtube.com/watch?v={v}'} for v, t, d in vids]})
    return out


def parse_team(h):
    team = []
    for col in re.split(r'(?=<div class="vc_column_inner )', h):
        name = re.search(r'<h3 class="tdm-title tdm-title-sm">(.*?)</h3>', col, re.S)
        role = re.search(r'<p class="tdm-descr">(.*?)</div>', col, re.S)
        img = re.search(r'data-img-url="([^"]+)"', col)
        if name and role and img and re.search(r'instructor|fondator|ceo', strip_tags(role.group(1)), re.I):
            team.append({'name': strip_tags(name.group(1)), 'role': strip_tags(role.group(1)),
                         'photo': abs_url(img.group(1))})
    return team


def parse_partners(h):
    i = h.find('parteneri</span>')
    if i < 0:
        return []
    seg = h[i:]
    out = []
    for m in re.finditer(r'<a\b[^>]*data-img-url="([^"]+)"[^>]*>', seg):
        href = re.search(r'href="([^"]+)"', m.group(0))
        out.append({'logo': abs_url(m.group(1)), 'href': href.group(1) if href else None})
    return out


def parse_hero(h):
    slides = []
    for s in re.findall(r'<sr7-slide\b[^>]*>(.*?)</sr7-slide>', h, re.S):
        texts = [strip_tags(re.sub(r'<br\s*/?>', ' ', t)) for t in
                 re.findall(r'<sr7-txt\b[^>]*>(.*?)</sr7-txt>', s, re.S)]
        texts = [t for t in texts if t]
        img = re.search(r'<sr7-bg\b.*?<img[^>]*src="([^"]+)"[^>]*?(?:alt="([^"]*)")?', s, re.S)
        if texts:
            slides.append({'title': texts[0], 'subtitle': texts[1] if len(texts) > 1 else None,
                           'image': abs_url(img.group(1)) if img else None})
    imgs = [abs_url(u) for u in re.findall(r'<image_lists[^>]*>(.*?)</image_lists>', h, re.S)
            for u in re.findall(r'data-src="([^"]+)"', u)]
    return slides, imgs


def stats_of(md_lines):
    out = []
    md_lines = [x.lstrip('#').strip() for x in md_lines]
    for a, b in zip(md_lines, md_lines[1:]):
        if re.fullmatch(r'\d+\+?', a) and not re.fullmatch(r'\d+\+?', b) and len(b) < 40:
            out.append({'value': a, 'label': b})
    return out


DATE_RE = re.compile(r'\b\d{1,2}(?:\s*-\s*\d{1,2})?\s+(?:ianuarie|februarie|martie|aprilie|mai|'
                     r'iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie)\b', re.I)


def course_of(rec, text_lines, forms):
    top = []
    for ln in text_lines:
        if ln.startswith('<!-- form:'):
            break
        top.append(ln)
    def find(rx, lines=top):
        return [x for x in lines if re.search(rx, x, re.I) and len(x) < 90]
    cal = []
    if any(re.match(r'calendar \d{4}$', x, re.I) for x in top):
        i = next(i for i, x in enumerate(top) if re.match(r'calendar \d{4}$', x, re.I))
        for x in top[i + 1:]:
            if len(x) > 80 or 'RON' in x or re.search(r'locuri|zile|o zi\b|disponibilitate', x, re.I):
                break
            cal.append(x)
    avail = None
    for i, x in enumerate(top[:-1]):
        if re.match(r'disponibilitate:?$', x, re.I):
            avail = top[i + 1]
    loc = next((re.sub(r'^.*?Localizare:\s*', '', x) for x in text_lines if 'Localizare:' in x), None)
    form_id = next((ln.split(':')[1].split()[0] for ln in text_lines if ln.startswith('<!-- form:')), None)
    choices = {}
    if form_id and form_id in forms:
        for f in forms[form_id]['fields']:
            if f['type'] in ('radio', 'select') and f.get('options'):
                choices[f['label'] or f"field {f['id']}"] = f['options']
    return {
        'slug': rec['slug'], 'title': rec['title'], 'path': rec['new'],
        'summary': next((x for x in top if len(x) > 80), None),
        'duration': (find(r'\bzile\b|\bo zi\b') or [None])[0],
        'prices': find(r'\d\s*RON'),
        'places': find(r'locuri|participanți'),
        'availability': avail,
        'calendar': cal,
        'dates': sorted(set(m.group(0) for x in text_lines for m in DATE_RE.finditer(x)),
                        key=lambda s: text_lines.__str__().find(s)),
        'location': loc,
        'formId': form_id,
        'formChoices': choices,
    }


# ---------------------------------------------------------------- YAML front matter

def scalar(x):
    if x is None:
        return 'null'
    if isinstance(x, bool):
        return 'true' if x else 'false'
    if isinstance(x, (int, float)):
        return str(x)
    if isinstance(x, dict):
        return '{}'
    if isinstance(x, list):
        return '[]'
    return json.dumps(x, ensure_ascii=False)


def yaml(v, ind=0):
    sp = '  ' * ind
    lines = []
    if isinstance(v, dict):
        for k, x in v.items():
            if isinstance(x, (dict, list)) and x:
                lines.append(f'{sp}{k}:')
                lines.append(yaml(x, ind + 1))
            else:
                lines.append(f'{sp}{k}: {scalar(x)}')
    else:
        for x in v:
            if isinstance(x, dict) and x:
                sub = yaml(x, ind + 1).split('\n')
                lines.append(f'{sp}- ' + sub[0].lstrip())
                lines += sub[1:]
            else:
                lines.append(f'{sp}- {scalar(x)}')
    return '\n'.join(lines)


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def write_json(path, data):
    write(path, json.dumps(data, ensure_ascii=False, indent=2) + '\n')


# ---------------------------------------------------------------- main

def main():
    print('reading the live site (read only)...')
    root_info = json.loads(fetch(SITE + '/wp-json/')[0])
    pages, posts = rest('pages'), rest('posts')
    media_lib, cats, tags = rest('media'), rest('categories'), rest('tags')

    # 1. every old URL
    recs = {}

    def add(url, source, **kw):
        p = path_of(url)
        r = recs.setdefault(p, {'old': p, 'sources': []})
        if source not in r['sources']:
            r['sources'].append(source)
        for k, v in kw.items():
            r.setdefault(k, v)

    idx = fetch(SITE + '/sitemap_index.xml')[0]
    for sm in re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', idx):
        name = os.path.basename(urlparse(sm).path)
        for u in re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', fetch(html.unescape(sm))[0]):
            add(html.unescape(u), name)
    for x in pages:
        add(x['link'], 'rest:pages', kind='page', wpId=x['id'], slug=x['slug'],
            title=clean(x['title']['rendered']), item=x)
    for x in posts:
        add(x['link'], 'rest:posts', kind='post', wpId=x['id'], slug=x['slug'],
            title=clean(x['title']['rendered']), item=x)
    for x in cats:
        add(x['link'], 'rest:categories', kind='category', wpId=x['id'], slug=x['slug'],
            title=clean(x['name']), item=x)
    for x in tags:
        add(x['link'], 'rest:tags', kind='tag', wpId=x['id'], slug=x['slug'],
            title=clean(x['name']), item=x)
    add(SITE + '/news/', 'brief')
    add(SITE + '/generale/', 'brief')
    add(SITE + '/cursuri/', 'brief')

    # 2. live HTML of each
    for p, r in recs.items():
        body, meta = fetch(SITE + p)
        r['status'] = meta['status']
        r['html'] = decode_emails(body) if meta['status'] == 200 else ''
        r['new'] = MOVED.get(p) or (TAG_TARGET if r.get('kind') == 'tag' else p)
        if r['status'] != 200:
            print(f'  note: {p} answers {r["status"]} on the live site')
    live = {p: r for p, r in recs.items() if r['status'] == 200}
    new_of = {p: r['new'] for p, r in live.items()}
    linked = {}  # internal path not in the URL list -> pages linking to it
    current = ['']

    def link(href):
        if not href:
            return None
        href = html.unescape(href.strip())
        if href.startswith(('mailto:', 'tel:')):
            return href
        if href.startswith('#') or href.lower().startswith('javascript'):
            return None
        u = urlparse(abs_url(href))
        if u.netloc in HOSTS:
            if u.path.startswith('/wp-content/uploads/'):
                return local_media(abs_url(href))
            p = path_of(abs_url(href))
            if p not in new_of and not p.startswith(('/wp-', '/feed', '/cdn-cgi')):
                linked.setdefault(p, set()).add(current[0])
            p = BROKEN_LINKS.get(p, p)
            return new_of.get(p, p) + (('?' + u.query) if u.query else '') + \
                (('#' + u.fragment) if u.fragment else '')
        return abs_url(href)

    lib = {}
    for m in media_lib:
        lib[upload_key(m['source_url'])] = m
        for s in (m.get('media_details') or {}).get('sizes', {}).values():
            lib.setdefault(upload_key(s['source_url']), m)

    def lib_alt(url):
        m = lib.get(upload_key(url))
        return clean(m['alt_text']) if m and m.get('alt_text') else None

    used = {}  # upload url -> {alt, usedOn}

    def use(url, page, alt=None):
        url = abs_url(url)
        if not is_upload(url):
            return
        u = used.setdefault(upload_key(url), {'url': url, 'alts': [], 'usedOn': []})
        if alt and alt not in u['alts']:
            u['alts'].append(alt)
        if page not in u['usedOn']:
            u['usedOn'].append(page)

    first = live['/']['html']
    header = area(first, 'class="td-header-template-wrap', ['class="td-main-content-wrap'])
    forms, form_pages, newsletter = {}, {}, None
    playlists, team, partners, hero, home_stats = [], [], [], [], []
    page_files, courses = [], []

    for p, r in live.items():
        h = r['html']
        main = area(h, 'class="td-main-content-wrap', ['class="td-footer-template-wrap'])
        r['seo'] = seo_of(h)
        for fid, f in parse_wpforms(main).items():
            forms.setdefault(fid, f)
            form_pages.setdefault(fid, []).append(new_of[p])
        newsletter = newsletter or parse_newsletter(h)
        for pl in parse_playlists(main):
            pl['page'] = new_of[p]
            if not any(x['title'] == pl['title'] and x['videos'] == pl['videos'] for x in playlists):
                playlists.append(pl)
        for t in parse_team(main):
            if t['name'] not in [x['name'] for x in team]:
                team.append({**t, 'page': new_of[p]})
        if p == '/':
            partners = parse_partners(main)
            hero, hero_imgs = parse_hero(main)
        # CSS backgrounds in the page's own styles are images the page uses too
        r['backgrounds'] = sorted(set(abs_url(u) for u in re.findall(
            r'url\(\s*[\'"]?((?:https?:)?//www\.ridex\.ro/wp-content/uploads/[^\'")\s]+)', main)))
        item = r.get('item') or {}
        if r.get('kind') == 'post':
            body_html = decode_emails(item['content']['rendered'])
        else:
            body_html = main
        current[0] = new_of[p]
        bp = Blocks(link, popup_titles(body_html))
        bp.feed(body_html)
        r['blocks'] = bp.blocks()
        r['images'] = bp.images
        for im in bp.images:
            use(im['url'], new_of[p], im['alt'])
        for bg in r['backgrounds']:
            use(bg, new_of[p])

    # featured images, logo, site icon, social image
    for p, r in live.items():
        item = r.get('item') or {}
        fm = item.get('featured_media')
        if fm:
            m = next((x for x in media_lib if x['id'] == fm), None)
            if m:
                r['featured'] = m['source_url']
                use(m['source_url'], new_of[p], clean(m.get('alt_text')) or None)
        if r['seo'].get('ogImage'):
            use(r['seo']['ogImage'], new_of[p])
    logo = re.search(r'<img[^>]*class="[^"]*tdb-logo-img[^"]*"[^>]*>', header) or \
        re.search(r'<img[^>]*src="([^"]*logo[^"]*)"[^>]*>', header)
    logo_tag = logo.group(0) if logo else ''
    logo_src = re.search(r'(?:data-src|src)="((?!data:)[^"]+)"', logo_tag)
    logo_alt = re.search(r'alt="([^"]*)"', logo_tag)
    logo_url = abs_url(logo_src.group(1)) if logo_src else None
    if logo_url:
        use(logo_url, 'layout', logo_alt.group(1) if logo_alt else None)
    icons = sorted(set(abs_url(u) for u in re.findall(
        r'<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"', first)))
    for u in icons:
        use(u, 'layout')
    for t in team:
        use(t['photo'], t['page'], t['name'])
    for x in partners:
        use(x['logo'], '/')

    # 3. images: download only what is used
    if os.path.exists(MEDIA):
        shutil.rmtree(MEDIA)
    media_out, total = [], 0
    for key, u in sorted(used.items()):
        data, meta = fetch(u['url'], binary=True)
        if meta['status'] != 200:
            print(f'  missing image: {u["url"]} ({meta["status"]})')
            continue
        dest = os.path.join(ROOT, 'public', local_media(u['url']).lstrip('/'))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, 'wb') as f:
            f.write(data)
        total += len(data)
        m = lib.get(key) or {}
        md = m.get('media_details') or {}
        size = next((s for s in md.get('sizes', {}).values() if upload_key(s['source_url']) == key), md)
        media_out.append({
            'src': local_media(u['url']), 'oldUrl': u['url'],
            'alt': (u['alts'][0] if u['alts'] else None) or lib_alt(u['url']) or '',
            'altsOnPages': u['alts'], 'libraryAlt': lib_alt(u['url']),
            'libraryTitle': clean(m['title']['rendered']) if m else None,
            'wpId': m.get('id'), 'width': size.get('width'), 'height': size.get('height'),
            'bytes': len(data), 'usedOn': u['usedOn']})
    if total > MEDIA_LIMIT:
        raise SystemExit(f'media is {total} bytes, over the 300 MB limit')
    alt_of = {x['oldUrl']: x['alt'] for x in media_out}

    def media_alt(url):
        return alt_of.get(abs_url(url)) or lib_alt(url) or ''

    def loc(url):
        return local_media(url) if url and is_upload(abs_url(url)) else url

    # 4. pages and posts as Markdown
    for d in ('pages', 'posts', 'data'):
        if os.path.exists(os.path.join(CONTENT, d)):
            shutil.rmtree(os.path.join(CONTENT, d))
    cat_name = {c['id']: clean(c['name']) for c in cats}
    tag_name = {t['id']: clean(t['name']) for t in tags}
    for p, r in live.items():
        item = r.get('item') or {}
        kind = r.get('kind') or 'page'
        slug = r.get('slug') or ('home' if p == '/' else p.strip('/').replace('/', '-'))
        if p == '/':
            slug, kind = 'home', 'page'
        body = to_markdown(r['blocks'], media_alt)
        r['md'] = body
        fm = {
            'title': r.get('title') or r['seo']['title'],
            'kind': kind, 'slug': slug, 'oldUrl': SITE + p, 'newPath': r['new'],
            'redirect': r['new'] != p, 'wpId': r.get('wpId'),
        }
        if kind in ('page', 'post'):
            fm['date'] = item.get('date')
            fm['modified'] = item.get('modified')
        if kind == 'post':
            fm['categories'] = [cat_name.get(c) for c in item.get('categories', [])]
            fm['tags'] = [tag_name.get(t) for t in item.get('tags', [])]
            fm['excerpt'] = strip_tags(item['excerpt']['rendered'])
            author = re.search(r'class="tdb-author-name"[^>]*>(.*?)</a>', r['html'], re.S)
            fm['author'] = strip_tags(author.group(1)) if author else None
        if kind in ('category', 'tag'):
            fm['description'] = clean(item.get('description')) or None
            fm['count'] = item.get('count')
        if r.get('featured'):
            fm['featuredImage'] = {'src': loc(r['featured']), 'alt': media_alt(r['featured'])}
        fm['seo'] = {k: (loc(v) if k == 'ogImage' else v) for k, v in r['seo'].items()}
        imgs = []
        for im in r['images'] + [{'url': b, 'alt': None} for b in r['backgrounds']]:
            if is_upload(im['url']) and loc(im['url']) not in [x['src'] for x in imgs]:
                imgs.append({'src': loc(im['url']),
                             'alt': im['alt'] if im['alt'] is not None else media_alt(im['url'])})
        fm['images'] = imgs
        folder = 'posts' if kind == 'post' else 'pages'
        name = slug if kind in ('page', 'post') else f'{kind}-{slug}'
        r['file'] = f'content/{folder}/{name}.md'
        page_files.append(r['file'])
        write(os.path.join(ROOT, r['file']), '---\n' + yaml(fm) + '\n---\n\n' + body)

    # 5. structured data
    def mdlines(r):
        return [ln.strip() for ln in r['md'].split('\n') if ln.strip()]

    nav = parse_nav(header)

    def nav_rewrite(items):
        return [{**n, 'href': link(n['href']) or n['href'],
                 **({'children': nav_rewrite(n['children'])} if n.get('children') else {})}
                for n in items]
    nav = nav_rewrite(nav)
    social = []
    for u in re.findall(r'href="(https?://(?:www\.)?(?:facebook|instagram|youtube|tiktok|linkedin)'
                        r'\.com/[^"]*)"', header + first):
        u = re.sub(r'^http://', 'https://', u)
        u = re.sub(r'^https://(facebook|instagram|youtube)\.com', r'https://www.\1.com', u)
        if u not in social:
            social.append(u)
    course_paths = {}
    for n in nav:
        for c in n.get('children', []):
            course_paths[c['href']] = n['label']
    for p, r in live.items():
        if r['new'] in course_paths and r.get('kind') == 'page':
            c = course_of(r, [re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', x) for x in mdlines(r)], forms)
            c['group'] = course_paths[r['new']]
            c['signupPage'] = next((x for x in form_pages.get(c['formId'], []) if x != r['new']), None)
            courses.append(c)

    contact = live.get('/contact/')
    ctext = contact['md'] if contact else ''
    emails = sorted(set(e.rstrip('.') for e in re.findall(
        r'[\w.+-]+@[\w-]+\.[\w.]+', ''.join(r['html'] for r in live.values()))))
    emails = [e for e in emails if not e.endswith(('.png', '.jpg', '.webp')) and 'sentry' not in e
              and 'example' not in e and 'wixpress' not in e]
    phones = sorted(set(re.findall(r'(?:\+40|\b0)[\s.]?7\d{2}[\s.]?\d{3}[\s.]?\d{3}\b', ctext)))
    company = {
        'name': (re.search(r'[A-Z][A-Z ]+ S\.?R\.?L\.?', ctext) or [None])[0],
        'cui': (re.search(r'\bRO\d{6,10}\b', ctext) or [None])[0],
        'registry': (re.search(r'\bJ\d{2}/\d+/\d{4}\b', ctext) or [None])[0],
        'contactPageText': [ln for ln in mdlines(contact)] if contact else [],
    }
    site = {
        'name': clean(root_info.get('name')), 'description': clean(root_info.get('description')),
        'url': SITE + '/', 'language': 'ro-RO',
        'logo': {'src': loc(logo_url), 'alt': logo_alt.group(1) if logo_alt else ''},
        'icons': [loc(u) for u in icons],
        'nav': nav, 'social': social, 'emails': emails, 'phones': phones, 'company': company,
        'footer': None,
        'notes': ['The old footer area is empty on every page (styles and scripts only).',
                  'Every page also carries the newsletter popup: see forms.json newsletter.'],
    }
    write_json(os.path.join(CONTENT, 'data', 'site.json'), site)

    for fid, f in forms.items():
        f['id'] = fid
        f['usedOn'] = form_pages[fid]
    write_json(os.path.join(CONTENT, 'data', 'forms.json'), {
        'note': 'Field lists of every form on the old site. The old forms posted to WordPress '
                '(WPForms) and Brevo; the new site must not send to either without a yes. '
                'Left out: the hidden anti-spam decoy fields WPForms and Brevo add to each form. '
                'conditional = shown only after a choice; calculated = filled in by the form.',
        'wpforms': list(forms.values()), 'newsletter': newsletter})
    write_json(os.path.join(CONTENT, 'data', 'courses.json'), courses)
    write_json(os.path.join(CONTENT, 'data', 'team.json'),
               [{**t, 'photo': {'src': loc(t['photo']), 'alt': media_alt(t['photo']) or t['name']}}
                for t in team])
    write_json(os.path.join(CONTENT, 'data', 'videos.json'), playlists)
    write_json(os.path.join(CONTENT, 'data', 'partners.json'),
               [{'logo': {'src': loc(x['logo']), 'alt': media_alt(x['logo'])}, 'href': x['href'],
                 'name': urlparse(x['href'] or '').netloc.replace('www.', '') or None}
                for x in partners])
    home = live['/']
    write_json(os.path.join(CONTENT, 'data', 'home.json'), {
        'hero': [{**s, 'image': loc(s['image'])} for s in hero],
        'heroImages': [loc(u) for u in hero_imgs],
        'stats': stats_of([re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', x) for x in mdlines(home)]),
        'badges': [{'src': loc(i['url']), 'alt': media_alt(i['url'])} for i in home['images']
                   if 'BMWMotorrad' in i['url']],
        'body': 'content/pages/home.md'})
    write_json(os.path.join(CONTENT, 'data', 'categories.json'), {
        'categories': [{'name': clean(c['name']), 'slug': c['slug'], 'count': c['count'],
                        'description': clean(c['description']) or None,
                        'oldPath': path_of(c['link']),
                        'live': recs.get(path_of(c['link']), {}).get('status') == 200,
                        'posts': [x['slug'] for x in posts if c['id'] in x['categories']]}
                       for c in cats],
        'tags': [{'name': clean(t['name']), 'slug': t['slug'], 'count': t['count'],
                  'oldPath': path_of(t['link']),
                  'posts': [x['slug'] for x in posts if t['id'] in x.get('tags', [])]} for t in tags]})
    write_json(os.path.join(CONTENT, 'media.json'), {
        'note': 'Images the old pages use, copied into public/media. alt is the text the page '
                'showed (or the media library alt when the page had none).',
        'count': len(media_out), 'bytes': total, 'images': media_out})

    # 6. old URL map
    order = {'page': 0, 'post': 1, 'category': 2, 'tag': 3}
    write_json(os.path.join(CONTENT, 'old-urls.json'), {
        'base': SITE,
        'note': 'Every URL of the old site. new = intended path on the new site: when it equals '
                'old the new site must answer 200 there, else 301 from old to new.',
        'urls': [{'old': r['old'], 'new': r['new'], 'expect': 200 if r['new'] == r['old'] else 301,
                  'kind': r.get('kind') or 'page', 'title': r.get('title') or r['seo']['title'],
                  'wpId': r.get('wpId'), 'sources': r['sources'], 'file': r.get('file')}
                 for r in sorted(live.values(), key=lambda r: (order.get(r.get('kind'), 0), r['old'] != '/'))],
        'notLive': [{'old': r['old'], 'status': r['status'], 'kind': r.get('kind')}
                    for r in recs.values() if r['status'] != 200],
        'brokenLinks': [{'path': q, 'status': fetch(SITE + q)[1]['status'],
                         'linkedFrom': sorted(src), 'contentLinksTo': BROKEN_LINKS.get(q)}
                        for q, src in sorted(linked.items())]})

    print(f'pages/posts written: {len(page_files)}; urls: {len(live)} live, '
          f'{len(recs) - len(live)} not live; forms: {len(forms)}; videos: '
          f'{sum(len(p["videos"]) for p in playlists)}; team: {len(team)}; courses: {len(courses)}; '
          f'partners: {len(partners)}; images: {len(media_out)} ({total / 1e6:.1f} MB)')


if __name__ == '__main__':
    main()
