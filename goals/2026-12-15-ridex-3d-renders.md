# RIDEX3D goal plan (2026-12-15)

Three photoreal Blender renders of riders on real bikes (off-road GS, touring, circuit), plus a brief covering all 8 site photos.
Main chat: GOAL · RIDEX3D (this chat). The separate RIDEX site plan (goals/2026-12-13-ridex-redesign.md) is still running. RIDEX3D touches only `docs/3d-render-brief.md`, this file, `scripts/blender/` and `~/Desktop/RideX-3D/`, never the site files.

## In the user's words
- "https://ridex-moto.vercel.app. - I need you to make me a brief which will help me turn the pictures in this site 3d, I want to render that in blender and have them the highest possible quality I need the render to be crazy good and close to reality so identify the object in each picture seach them up and lets start a rendering session. I have opened blender on my laptop now and  want to make the 3 man on bikes one for tou one for circuit and one for offroad touring like gs1250,"
- "/goal-plan use thisskill to make it in blender becuase it is more organized"

## Golden asks
| # | What I really do | What must happen | Checked by | Pass? |
|---|---|---|---|---|
| G1 | Read the brief | `docs/3d-render-brief.md` covers all 8 site photos (bike, rider, place, 3D asset pick) and the 3 hero scenes | `grep -c '^### Photo' docs/3d-render-brief.md` prints 8 | PASS (8), 2026-12-15 |
| G2 | Open each asset in my Blender | Every bike, rider and helmet in `~/Desktop/RideX-3D/assets` imports into the live Blender with 0 missing images. `assets/manifest.md` lists each file's source, licence, price and size | `scripts/blender/check_assets.py` prints one line per asset with `missing images: 0` | |
| G3 | Look at the off-road picture | `~/Desktop/RideX-3D/renders/offroad-gs.png` is 3840x2160, rendered by Cycles in the live Blender. `scenes/offroad-gs.blend` holds the real GS model and a posed rider. Hand-to-grip, foot-to-peg and tyre-to-ground gaps are under 1 cm, with 0 missing images. The picture is shown in the main chat | `scripts/blender/check_scene.py scenes/offroad-gs.blend`, plus `sips -g pixelWidth -g pixelHeight` | |
| G4 | Look at the touring picture | Same as G3, for `renders/touring.png` and `scenes/touring.blend` | Same as G3 | |
| G5 | Look at the circuit picture | Same as G3, for `renders/circuit-s1000rr.png` and `scenes/circuit-s1000rr.blend` | Same as G3 | |
| G6 | Reopen a scene later and render it | `blender -b <scene>.blend -f 1` exits 0 for all 3 scenes, and the log has no "missing" or "not found" lines | That command's output, shown in chat | |
| G7 | Judge the pictures | The user says each of the 3 final renders looks real (their words in the main chat) | The user's own words | |

## Stages
| # | What | Golden asks | Files | Waits on | Status | Tokens |
|---|---|---|---|---|---|---|
| 1 | Brief: 8 photos identified, 3 hero scenes, asset shortlist, realism rules, render settings | G1 | docs/3d-render-brief.md | none | done (main chat, while planning) | in planning |
| 2 | Blender setup and assets. Create `~/Desktop/RideX-3D/{scenes,assets,renders,looks}`. Turn Poly Haven on and fetch the HDRIs and textures. Check the store pages in the browser and send the main chat a buy list with totals (the user buys and downloads). Import and check every asset. Write the render preset and the check scripts | G2 | scripts/blender/ (setup.py, render_preset.py, check_assets.py, check_scene.py), ~/Desktop/RideX-3D/assets | 1 | waiting for yes | |
| 3 | Looks. For each scene, 2 or 3 quick previews (1280 px, low samples) of camera, light and place. Also show the touring bike, GS livery and rider choices. The user picks, and the picks are written here | picks written below | scripts/blender/looks_*.py, ~/Desktop/RideX-3D/looks | 2 | | |
| 4 | Off-road GS scene and final render | G3 | scripts/blender/scene_offroad_gs.py, scenes/offroad-gs.blend | 3 | | |
| 5 | Touring scene and final render | G4 | scripts/blender/scene_touring.py, scenes/touring.blend | 4 (one Blender) | | |
| 6 | Circuit scene and final render | G5 | scripts/blender/scene_circuit.py, scenes/circuit-s1000rr.blend | 5 (one Blender) | | |
| 7 | Final checks. Run every check in one go, re-render headless, show the 3 pictures and the proof | G6, G7 | scripts/blender/check_all.sh | 4, 5, 6 | | |

Only one live Blender exists, so only one RIDEX3D builder drives it at a time. Never run two side by side.

## Cost
Estimate: about 120M tokens, range 80M to 250M. Basis: the last plan used 219M over 20 chats, with builders at 7M to 64M each. This plan has 6 build stages, each heavy with Blender pictures and with fix rounds expected, plus the main chat and spares at about 0.1M each to open. Measure with `python3 -I ~/.claude/tools/credit/credits.py --goal goals/2026-12-15-ridex-3d-renders.md`.
Hand-off size: 200k. Each scene step must keep the whole scene in mind and Blender pictures fill a chat, but the .blend and the scripts hold the work, so a hand-over is cheap. `.handoff-k` already holds 200 for the running site plan, so it stays as it is.
Chats: 1 main, 6 builders (stages 2 to 7), and 15 spares to start (big plan: 15 to 21 sub-chats in all). The half option is 8 spares.

## Yes sheet
| Item | Today | After |
|---|---|---|
| 1. Chats | Only this chat. The RIDEX site chats run on their own. | This chat is renamed "GOAL · RIDEX3D". "RIDEX3D 1 · blender setup" (stage 2 builder) and RIDEX3D 2 to 16 (15 spares) start, each in its own worktree. The main chat messages them and archives finished ones (never deletes). The RIDEX chats are not touched. |
| 2. Live Blender | Your open Blender shows the default cube, and nothing is saved. | One RIDEX3D chat at a time drives it: builds scenes, saves .blend files in ~/Desktop/RideX-3D/scenes, and runs Cycles GPU renders (minutes to about an hour each, laptop busy and warm). Nothing is saved outside ~/Desktop/RideX-3D. |
| 3. Free downloads | The Poly Haven library is off in the Blender add-on. Nothing is downloaded. | Poly Haven is turned on. Free CC0 HDRIs and textures (about 1 to 3 GB) go into ~/Desktop/RideX-3D/assets. The free MPFB2 extension from extensions.blender.org is installed in your Blender. Each file's name, source and size is listed in assets/manifest.md. |
| 4. Git on this laptop | main is at c04c96f. The brief and this plan file are new and not committed. | The brief, this plan file and scripts/blender/ are committed to main, and each finished stage branch is merged into main, on this laptop only. Never pushed, because a push redeploys ridex-moto.vercel.app. No site files change. |
| 5. Keep awake | The Mac may sleep during a long render. | It is kept awake while a render runs, and that stops when the render ends. |
Answer, word for word: "Yes, whole sheet" (2026-12-15). Spares: 15.
Never here: money, passwords, permission edits, permanent deletes.
Always asked at the moment: buying any model (item and total), store sign-ins (the user signs in), a Sketchfab API key (the user pastes it into the add-on), any other download (name, source, size).
Not done: the Blender MCP add-on update from 2.3 to 2.7. It needs Blender and the Claude app restarted, which would stop every running chat. 2.3 works.

## Builder rules (every RIDEX3D builder and spare)
- Main chat: GOAL · RIDEX3D, id `local_9a69dd14-da83-4e49-b2a4-8ef999990744`. Report there with SendMessage, and ask the user nothing.
- Build only your stage. Files you own are in that stage's row. Never touch site files (src/, public/, astro config) or the other RIDEX plan.
- Only one RIDEX3D chat drives the live Blender at a time: the one the main chat names. Save Blender work only in `~/Desktop/RideX-3D/`. Do not update the Blender MCP add-on.
- Never buy, sign in, or type or paste a key or password. The user does those. Downloads beyond the free Poly Haven and MPFB2 ones on the yes sheet go to the main chat first, with name, source and size.
- Work in your own worktree, commit to your own branch, never merge, push, send or deploy.
- Helper agents on Sonnet, plain reading on Haiku. Questions go to the main chat as Today -> After choices with a recommended one.
- At the first "[credit relay]" warning, finish the step and use the relay skill: write the handoff, commit, and tell the main chat "ready to relay: <path>, branch <branch>".
- Put back every setting a test changes, close what you open, remove test data. Delete the old way instead of patching on top of it.
- A golden ask passes only with its proof run on the real thing (command output, plus the picture for renders).
- Report in 15 lines or less: done / not done / proof / branch. Send pictures as file paths the main chat can show.

## Chats
| Name | Id | Job | Branch | State |
|---|---|---|---|---|
| GOAL · RIDEX3D | local_9a69dd14-da83-4e49-b2a4-8ef999990744 | main chat | main | reporting |

## Added on the way
| The user's words | Where it goes | Done? |
|---|---|---|

## Needs the user
- Stage 2: the buy list (each model's item and total), asked at the moment.
- Stage 3: pick the looks (touring bike, GS livery, rider, camera and light per scene).

## Looks picked
(stage 3 writes the user's picks here)

## Score log
2026-12-15: 1/7 golden asks pass (G1), planning only.
