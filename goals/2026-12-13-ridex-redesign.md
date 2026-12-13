# RIDEX goal plan (2026-12-13)

## In the user's words
- "http://ridex.ro/. - Rossi, sei tu ăsta. Și te uiți un pic pe el. Și să-l adaptăm mult mai frumos, pentru că vreau să-i facem SEO, GEO, AEO, totul. Și pe lângă asta vreau să facem un pic motion graphics, să lipim un pic, să fie totul mai fluid, să aducem și noi la un standard de modern și frumos site-ul ăsta, nu cum e el acum, pentru că nu e ce trebuie. Și da, după aia mai vorbim."

## What the site is today (checked 2026-12-13, read only)
- WordPress: Newspaper theme (tagDiv) + Revolution Slider + WP Rocket + Rank Math + WPForms + MailOptin/Brevo newsletter. Cloudflare in front (blocks curl; a real browser works).
- 14 URLs in the sitemap: home, /off-road-camp/, /cornering-experience/, /classic-tour/, /ridex-transylvania-tour/, /news/, /contact/, /generale/, /cursuri/, 5 articles. Plus pages not in the sitemap: 4 sign-up forms (formular-inscriere-*), gdpr, termeni-si-conditii, abonare, confirmare-abonare-newsletter, abonare-brevo-build.
- WP REST API is open (/wp-json/wp/v2/pages, /posts): content can be read without a login.
- Facts on the home page: Off-Road Camp 1.950 RON, max 15, Level 1: 29-31 Mai, 26-28 Iunie 2026; Cornering Experience 1.490 RON, max 20, 19 Mai, 2/9/30 Iunie 2026; Classic Tour, Transylvania Tour (5 days, max 20); 6 instructors; 15 YouTube lessons; "10 ani, 1500+ cursanți, 6 instructori".
- SEO today: one JSON-LD graph (Organization/Place, address only "RO"), no Course/Event/FAQ/Person/Video schema, no llms.txt, 5 of 23 images without alt, H1 and H2 the same text.

## Route (default; the user can pick B with the yes)
- A (in the plan): a new, fast site (Astro), every text, price, date, image and video copied once from WordPress. The live WordPress stays untouched; ridex.ro switches only when the user says so, at the end. After: full control of motion and schema, pages that load fast; new articles are written as files (an editor can come later).
- B: restyle inside WordPress (new theme). After: WP admin stays as it is, but it needs an admin login (the user types it), the theme and plugins limit speed and motion, and every change happens on the live site.

## Golden asks
One command runs G2-G8: `npm run golden` (G1 is the user's pick, G9 needs the preview).
| # | What I really do | What must happen | Checked by | Pass? |
|---|---|---|---|---|
| G1 | Look at 3 directions for the new site in the main chat and pick one | 3 real pages (home hero + one course block), desktop and phone, plus 3 frames of the motion each; the pick is written here and is what gets built | pictures in chat, pick in this file | |
| G2 | Open every page of the new site | every page of the old site exists (14 sitemap URLs + 4 sign-up forms + contact, gdpr, termeni) and nothing is lost: every price, date, place count, instructor, video and article of the old page is on the new one | script: old text vs new text, "0 missing" | |
| G3 | Open every old ridex.ro address on the new site | each answers 200, or 301 to the matching new page | script: URL -> status -> target table | |
| G4 | On a 375px phone: home -> Off-Road Camp -> Înscrie-te -> fill with test data -> send | confirmation page shows; the entry lands in the local test inbox file; nothing leaves the machine | screenshots + the saved entry | |
| G5 | Run Lighthouse (mobile) on home, a course, a tour, an article | SEO 100, Accessibility >= 95, Best Practices >= 95, Performance >= 90; unique title + description, canonical, OG image per page; every image has alt; sitemap.xml lists every page | scores table from Lighthouse JSON | |
| G6 | Validate the structured data of every page | JSON-LD parses, 0 errors on a local validator: Organization/LocalBusiness, Course + CourseInstance (dates) + Offer (RON), tours as Event/TouristTrip, Person for the 6 instructors, VideoObject for the 15 videos, FAQPage, Article, BreadcrumbList | validator output | |
| G7 | Ask 12 real questions a rider asks ("Cât costă Off-Road Camp?", "Când e în 2026?", "Câte locuri?", "Cine sunt instructorii?"...) | each answer sits in the first two sentences of an FAQ on the right page and in /llms.txt; robots.txt lets GPTBot, ClaudeBot, PerplexityBot, Google-Extended in. Only real facts: a question the site cannot answer goes to "Needs the user", never made up | script output 12/12 + robots.txt | |
| G8 | Scroll home and a course page, desktop and phone | hero motion, scroll reveals and page transitions run; no frame over 50 ms in a Chrome trace; CLS < 0.05; with "reduce motion" on, nothing moves | frame stats + frames as pictures | |
| G9 | Open the protected preview link | every page 200 on a Vercel preview URL (not ridex.ro), every page carries noindex there, G5 re-run on that URL | URL/status list + header + scores | |

## Stages
| # | What | Golden asks | Files | Waits on | Status | Tokens |
|---|---|---|---|---|---|---|
| 1 | Looks: 3 directions as real HTML (hero + one course block, with motion), screenshots desktop + phone + motion frames; user picks | G1 | `looks/` only | none (runs beside 2) | building | |
| 2 | Content import: every text, price, date, team member, image, video, article and form field from the WP REST API / pages into `content/`; old-URL map; the G2/G3 check scripts | G2 (data), G3 (map) | `content/`, `public/media/`, `scripts/import/`, `scripts/golden/` | none (runs beside 1) | building | |
| 3 | Build the site in the picked look: all pages, phone first, forms to a local test inbox, redirects | G2, G3, G4 | `src/`, `package.json`, `astro.config.*`, `redirects` | 1, 2 | not started | |
| 4 | SEO + AEO + GEO: meta, canonical, OG images, sitemap, robots (AI crawlers), JSON-LD on every page, FAQ blocks with direct answers, llms.txt / llms-full.txt | G5, G6, G7 | `src/components/seo/`, `src/layouts/` head, `public/robots.txt`, `public/llms*.txt`, `content/faq/` | 3 | not started | |
| 5 | Motion + speed: hero motion, smooth scroll, scroll reveals, page transitions, micro-interactions; reduced motion; performance budget held | G8, G5 (perf stays) | `src/motion/`, `src/styles/`, component motion hooks | 4 | not started | |
| 6 | Preview online + full run: protected Vercel preview with noindex, every golden ask re-run on it, fixes | G9, all re-run | `vercel.json`, `scripts/golden/` | 5 | not started | |

## Cost
Estimate: ~150M tokens, range 120-250M. From the last plan (2026-12-11-raport-unificat: 219M in 20 chats for 6 stages + 2 apps; builders 7-64M each, main chat 35M, a spare 91k to open). A website has fewer lines of logic but many screenshots, so builders run about the same.
Hand-off size: 200k, because it is a normal build: pictures fill a chat fast, but helper agents do the crawling and reading, and 200k worked on the last plan.
Chats: 1 main + 18 sub-chats in all (6 stages x 3). Start now: 2 builders (stages 1 and 2 side by side) + 15 spares. Half (8 spares) is possible to save usage; risk: the work stops when they run out and nobody is there to start more. Disk: 689 GB free.

## Yes sheet
| Item | Today | After |
|---|---|---|
| 1. Project folder | this chat runs in an app scratch folder, no git | new folder ~/Desktop/RideX with git; this plan moves there; this chat moves into it; every builder gets its own worktree |
| 2. Node.js | not installed on this Mac | Node.js LTS installed for this user (official build from nodejs.org), needed to build and test the site |
| 3. Read and download from ridex.ro | nothing copied | public pages, WP REST API, and the images/files in wp-content/uploads used by the pages copied into the project (read only, no login; est. under 300 MB) |
| 4. Start chats | only this chat | 2 builders + 15 spares, Opus, fresh, own worktree, named "RIDEX n · job"; topped up to 18 in all |
| 5. Manage chats | none | message, rename and archive (never delete) the RIDEX chats |
| 6. Main chat compact | default | "autoCompactWindow": 180000 in ~/Desktop/RideX/.claude/settings.local.json (other keys kept) |
| 7. Merge stages | nothing merged | a stage whose golden asks pass is merged into the local main branch (no push anywhere) |
| 8. Vercel preview | nothing online | a new Vercel project in your account; the site on a protected preview URL with noindex, redeployed per stage; never on ridex.ro |
| 9. Switch ridex.ro to the new site | WordPress live | NOT now (recommended): asked at the end, after you have seen it |
Answer, word for word: "Da la tot" (2026-12-13, all 9 items as written; item 9 stays "not now")
Never here: money, passwords and keys (incl. WP admin), permission edits, permanent deletes. Not on the sheet (asked at the end): wiring forms and newsletter to the real inbox/Brevo, any DNS or hosting change, anything on the live WordPress.

## Builder rules (every builder and every spare that takes a job)
- Main chat: GOAL · RIDEX (local_10d243e3-91a7-4ebb-81d9-1b8ed702bc48). Report there with SendMessage; it is the only chat that talks to the user.
- Build only your stage, touch only its files (see Stages). Work in your own worktree, commit to your own branch; never merge, push, send or deploy.
- Done means your stage's golden asks pass on the real thing, proof shown.
- Helper agents on Sonnet, plain reading on Haiku. Ask the user nothing: questions go to the main chat with Today -> After choices.
- At the first "[credit relay]" warning finish the step and use the relay skill: write the handoff, commit, tell the main chat "ready to relay: <path>, branch <branch>".
- Put back every setting a test changes, close what you open, remove test data.
- Delete the old way instead of patching on top of it.
- Report in 15 lines or less: done / not done / proof / branch.
- Rename yourself "RIDEX <n> · <job in 2-4 words>" when you get a job (set_session_title "self"); add "(done)" when finished.

## Chats
| Name | Id | Job | Branch | State |
|---|---|---|---|---|

## Added on the way
| The user's words | Where it goes | Done? |
|---|---|---|

## Needs the user
- The pick in G1.
- Facts the site does not state yet, if G7 questions need them (place of the camps, which motorcycle, what to bring, how to pay).

## Score log
2026-12-13: 0/9 golden asks pass, plan written, nothing built.
