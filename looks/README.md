# RideX looks (stage 1)

Three design directions for the new ridex.ro, each a plain HTML/CSS/JS page with no build step.
Each shows the home hero and the Off-Road Camp course block, with a hero animation, a scroll reveal and hover states.

| Folder | Direction | Idea |
| --- | --- | --- |
| `a/` | Pe traseu | The site reads like a precise trail map: a red route draws itself from the headline across the photo to a Zărnești pin, and the course dates are stops on that route. |
| `b/` | Carpați | A 1960s Carpathian travel poster: sun, ridges and firs print into place behind the rider, and the course is a tear-off ticket with a stamped 1.950 RON. |
| `c/` | Turație | Full throttle and cinematic: the logo's flame slash cuts the page open onto a rider in a water splash, and the course card leans forward as if moving. |

## Look at them

```bash
python3 -m http.server 8000 --directory looks
```

Then open http://localhost:8000/ (links to all three).

## Screenshots

`looks/shoot.sh [a|b|c]` (no argument: all three) uses headless Google Chrome and writes to `looks/shots/`:

- `<x>-desktop.png`: full page, 1440 px wide
- `<x>-phone.png`: full page, 375 px wide at 2x (headless Chrome will not lay out a window under ~500 px, so the page runs in a 375 px iframe in `shared/frame.html`, drawn 2x)
- `<x>-motion-1.png` … `-3.png`: 1440x900 still frames of the motion, one per line of `<x>/motion.txt`

Frames are frozen by `shared/shot.js`, which reads URL parameters (`?vh`, `?still`, `?t`, `?reveal`, `?hover`, `?measure`; see its header). On a normal visit it does nothing.

## Sources

Text is from www.ridex.ro. Photos and the logo in `img/` are copied from ridex.ro `wp-content/uploads` (resized to 1600 px wide at most).
