# Adventure looks: three directions on top of look A

Stage 7, looks only. These are working prototypes of the home page and /off-road-camp/, built from the real
text in `content/` and the real photos and videos in `public/media/`, with nothing invented.
Nothing here is in `src/`.

Every direction keeps look A's colours (spruce, red, yellow), its Archivo and Source Serif 4 type, and its contour
lines. Each one is phone first. Everything that moves changes only transform or opacity, and only under
`prefers-reduced-motion: no-preference` (the `.motion` class). With reduced motion every part still works
and nothing moves.

| | A · O zi pe traseu | B · Alege terenul | C · Motoadrenalină |
|---|---|---|---|
| Home | `a/index.html` | `b/index.html` | `c/index.html` |
| Camp | `a/off-road-camp.html` | `b/off-road-camp.html` | `c/off-road-camp.html` |
| Phone clip, 375 | `shots/a-phone-scroll.mp4` | `shots/b-phone-scroll.mp4` | `shots/c-phone-scroll.mp4` |
| Shots | `shots/a-{home,camp}-{375,1440}.jpg` | `shots/b-…` | `shots/c-…` |

## The three directions

**A · O zi pe traseu (a day on the trail).** Look A's light trail map becomes a ride you scroll.
- **The feel:** calm and readable, like reading a ride report.
- **What moves:** the hero photo, contour lines and words at three depths; a page-long route that fills in red as you go down; a pill that shows which leg or lesson you are on; one sticky photo per leg of the day, with a slow push-in; the nine lessons drawn as a route with a rider following it; the safety photo drifting.
- **The risk:** it is the closest to today's site, so it may not feel adventurous enough. The sticky legs make the phone page long.

**B · Alege terenul (pick your terrain).** Look A made hands-on.
- **The feel:** you choose, and the site answers.
- **What moves:** the hero switch (off-road, circuit, tour) changes the scene and the photo; two questions find your course; course cards lean into your swipe, with a counter and a bar; desktop cards tilt toward the pointer; on the camp page the Level 1 / Level 2 switch and the dates, a tank that fills as you tick the requirements, and the summit photo moving slower than the page.
- **The risk:** it has the most state to move into Astro islands (switch, picker, tank). It also has the most photos above the fold, so it only stays fast because the extra photos wait: the other scenes load on the first touch, hover or focus on the switch (or 3 s after load), and the course card photos load when the card row comes near the screen.

**C · Motoadrenalină.** Night colours, condensed heavy type, yellow and red as the dash lights.
- **The feel:** the strongest rush: your scroll speed is the throttle.
- **What moves:** one eased speed value drives a rev bar and gear number, a tunnel vignette, the headline lean, a sideways line of text and the lean of the cards. An engine sound is built only when you press its button, is off by default, and revs with your scroll.
- **The risk:** it is the furthest from look A (a dark page), and the motion can feel busy for a riding school that sells safety. The sound needs a clear off state.

## Numbers (one run each, this machine, served gzip by tools/serve.mjs)

Lighthouse 13.8 mobile (simulated slow 4G, 4× CPU). G8 style: a real touch scroll from top to bottom on a 375
phone (2× scale) and a 1440 desktop, traced in Chrome; the frame gap and longest task are the larger of the two views.
The G5 line is mobile Perf ≥90 and A11y ≥95. The G8 line is no frame over 50 ms and CLS under 0.05.

| Page | Perf | A11y | LCP | TBT | LH CLS | Weight | G8 max frame | Longest task | G8 CLS (375 / 1440) | Reduced motion |
|---|---|---|---|---|---|---|---|---|---|---|
| A home | 99 | 100 | 2.25 s | 0 ms | 0.033 | 848 KiB | 33.4 ms | 10.4 ms | 0.001 / 0 | ok |
| A camp | 92 | 100 | 3.38 s | 18 ms | 0 | 988 KiB | 33.4 ms | 25.0 ms | 0 / 0.004 | ok |
| B home | 99 | 100 | 2.25 s | 0 ms | 0 | 692 KiB | 33.4 ms | 10.3 ms | 0 / 0.005 | ok |
| B camp | 99 | 100 | 2.10 s | 0 ms | 0 | 810 KiB | 33.4 ms | 23.0 ms | 0 / 0.002 | ok |
| C home | 98 | 100 | 2.40 s | 0 ms | 0 | 926 KiB | 33.4 ms | 9.9 ms | 0 / 0.009 | ok |
| C camp | 100 | 100 | 1.73 s | 0 ms | 0 | 555 KiB | 33.4 ms | 10.7 ms | 0 / 0.006 | ok |

All 6 pages pass G5 and all 24 G8 runs pass (`shots/lighthouse.json`, `shots/g8-stats.json`). The 33.4 ms frames
are single skipped vsyncs (p95 is 16.8 ms everywhere). Reduced motion: 0 animations, 0 transitions, every reveal
shown at once, `scroll-behavior: auto`.

What it took: the first Lighthouse run had A home at 91 and B home at 89, because big photos started loading
before the hero photo and shared the line with it. Now only the first leg photo (A) and the first scene (B) load
with the page. A's other legs load when the story comes on screen. B's other scenes load on the first touch,
hover or focus on the switch (or 3 s after load), and B's course card photos load when the card row is near.
A camp (92) is the tightest page. It has the most photos, and every photo here is the full-size file from `public/media/`.
The real Astro build resizes images, which should add margin. The Google Fonts request is the same as in look A.

## How to run

```bash
node looks/adventure/build.mjs                 # writes the 6 HTML pages from content/
node looks/adventure/tools/serve.mjs           # http://127.0.0.1:8765/looks/adventure/a/index.html
node looks/adventure/tools/shots.mjs           # shots/<d>-<page>-<375|1440>.jpg, tall, stitched screens
node looks/adventure/tools/clip.mjs            # shots/<d>-phone-scroll.mp4 (needs swiftc)
node looks/adventure/tools/g8.mjs              # shots/g8-stats.json: frames, long tasks, CLS, reduced motion
LIGHTHOUSE=<node_modules/lighthouse> node looks/adventure/tools/lh.mjs   # shots/lighthouse.json
```

The tools need no packages except Lighthouse; they drive the local Google Chrome through the DevTools
protocol (`tools/cdp.mjs`).
