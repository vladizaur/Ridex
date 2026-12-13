# RideX content (stage 2)

Every page and post of the old site at https://www.ridex.ro, copied on 2026-12-13 by
`scripts/import/import.py`. It was read only, with no login, no forms and no sign-ups.

| Where | What |
|---|---|
| `pages/*.md`, `posts/*.md` | One file per old URL: frontmatter (title, oldUrl, newPath, redirect, dates, seo, images) and the body as Markdown |
| `data/site.json` | Name, nav, footer, social links, emails, phones, company details |
| `data/courses.json` | The 4 courses: prices, places, dates, location, sign-up form |
| `data/forms.json` | The 4 sign-up forms, contact and the Brevo newsletter: every field, choice and required mark |
| `data/home.json`, `team.json`, `videos.json`, `partners.json`, `categories.json` | Hero slides and stats, the 6 instructors, 14 YouTube videos, 5 partners, blog categories and tags |
| `media.json` | Every image the pages use: local path in `public/media/`, alt text, size, pages |
| `old-urls.json` | Every old URL, with its new path: 200 at the same path, or 301 to `new` |

Re-import: `python3 -I scripts/import/import.py` (add `--refresh` to skip the cache).

## The checks

- `node scripts/golden/g2-parity.mjs --base URL`: every fact of each old page (prices, dates,
  places, instructors, videos, article titles, emails, company ids, form fields) must be on the
  new site at its new path. The facts are frozen in `scripts/golden/g2-facts.json`.
  `--content` checks this folder instead. `--paths old` checks the old paths.
- `node scripts/golden/g3-redirects.mjs --base URL`: each old URL must answer 200, or 301/308
  to its new path, on the same host. `--old` checks the old site as it is, plus its sitemap.

## Known points

- Classic Tour: the page says single 1.990 / double 2.450 RON; the old sign-up form had the
  pair the other way round. The user chose "Ca pe pagină", so the form now says the same as
  the page: Dublă 2.450 / Single 1.990 RON.
- Two links on the old site are broken (404): `/off-road-camp-by-honda/` (from /contact/) and
  `/transilvania-tour/` (from / and /contact/). See `old-urls.json` → `brokenLinks`.
- The new `/news/` and `/abonare/` need the newsletter's PRENUMELE field. The old pages there lack it.
