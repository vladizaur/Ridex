# RIDEX3D goal plan (2026-12-15)

Three photoreal Blender renders of riders on our own bikes, built in Blender to look very close to (not identical to) the BMW R 1250 GS (off-road), R 1250 RT (touring) and S 1000 RR (circuit). $0 spent, no brand names or logos. Plus a brief covering all 8 site photos.
Main chat: GOAL · RIDEX3D (this chat). The separate RIDEX site plan (goals/2026-12-13-ridex-redesign.md) is still running. RIDEX3D touches only `docs/3d-render-brief.md`, this file, `scripts/blender/` and `~/Desktop/RideX-3D/`, never the site files.

## In the user's words
- "https://ridex-moto.vercel.app. - I need you to make me a brief which will help me turn the pictures in this site 3d, I want to render that in blender and have them the highest possible quality I need the render to be crazy good and close to reality so identify the object in each picture seach them up and lets start a rendering session. I have opened blender on my laptop now and  want to make the 3 man on bikes one for tou one for circuit and one for offroad touring like gs1250,"
- "/goal-plan use thisskill to make it in blender becuase it is more organized"
- "no money paid make them close to that without getting copywriten and stay fully leagal, i need to have a resemblance of it really close not identical" (2026-12-15, after the buy list)

## Legal rules (from the user, 2026-12-15)
- $0. Nothing is bought, from any store.
- Only files whose licence allows free commercial use: CC0 first (Poly Haven, MPFB2 bodies and clothes). Every file goes in `assets/manifest.md` with its source, licence and $0.
- No model of a real branded bike from anywhere, free or not: a free fan model of a BMW still copies BMW's design.
- The 3 bikes, the riding gear and the helmets are built in Blender as our own designs. They match the real bike's type, stance, proportions and wheelbase very closely, but are not exact copies. Signature parts (the GS beak, the S 1000 RR's uneven headlights, the RT fairing face) are redrawn, not copied.
- No brand names, logos, roundels, model badges or factory liveries anywhere: bikes, tyres, helmets, leathers, boots.
- Not legal advice: this is the usual safe line for look-alikes. The user decides if a lawyer should check the finals.

## Golden asks
| # | What I really do | What must happen | Checked by | Pass? |
|---|---|---|---|---|
| G1 | Read the brief | `docs/3d-render-brief.md` covers all 8 site photos (bike, rider, place, 3D asset pick) and the 3 hero scenes | `grep -c '^### Photo' docs/3d-render-brief.md` prints 8 | PASS (8), 2026-12-15 |
| G2 | Open each asset in my Blender | Every file in `~/Desktop/RideX-3D/assets` (HDRIs, textures, the MPFB2 rider body) imports into the live Blender with 0 missing images. `assets/manifest.md` lists each file's source, licence, price and size. Every licence is CC0 or our own, and the total is $0 | `scripts/blender/check_assets.py` prints one line per asset with `missing images: 0` and its licence, then `total paid: $0` | |
| G3 | Look at the off-road picture | `~/Desktop/RideX-3D/renders/offroad-gs.png` is 3840x2160, rendered by Cycles in the live Blender. `scenes/offroad-gs.blend` holds our own adventure bike, built in Blender to look very close to an R 1250 GS but not identical, with no brand marks, and a posed man in adventure gear. Hand-to-grip, foot-to-peg and tyre-to-ground gaps are under 1 cm, with 0 missing images. The picture is shown in the main chat | `scripts/blender/check_scene.py scenes/offroad-gs.blend` (also prints `files not in manifest: 0`), plus `sips -g pixelWidth -g pixelHeight` | |
| G4 | Look at the touring picture | Same as G3, for `renders/touring.png` and `scenes/touring.blend`: our own sport-tourer, very close to an R 1250 RT but not identical, with a man in touring gear | Same as G3 | |
| G5 | Look at the circuit picture | Same as G3, for `renders/circuit-s1000rr.png` and `scenes/circuit-s1000rr.blend`: our own superbike, very close to an S 1000 RR but not identical, with a man in race leathers | Same as G3 | |
| G6 | Reopen a scene later and render it | `blender -b <scene>.blend -f 1` exits 0 for all 3 scenes, and the log has no "missing" or "not found" lines | That command's output, shown in chat | |
| G7 | Judge the pictures | The user says each of the 3 final renders looks real and close enough to the bike they had in mind, with no brand marks (their words in the main chat) | The user's own words | |

## Stages
| # | What | Golden asks | Files | Waits on | Status | Tokens |
|---|---|---|---|---|---|---|
| 1 | Brief: 8 photos identified, 3 hero scenes, asset shortlist, realism rules, render settings | G1 | docs/3d-render-brief.md | none | done (main chat, while planning) | in planning |
| 2 | Blender setup and free assets. Create `~/Desktop/RideX-3D/{scenes,assets,renders,looks}`. Turn Poly Haven on and fetch the HDRIs and textures. Install MPFB2 and make the male rider body. Import and check every asset. Write the render preset and the check scripts, with the licence check. Rewrite the brief's asset and budget part for $0 and own-built bikes. (The buy list was dropped: the user chose $0 on 2026-12-15) | G2 | scripts/blender/ (setup.py, render_preset.py, check_assets.py, check_scene.py), docs/3d-render-brief.md (asset and budget part only), ~/Desktop/RideX-3D/assets | 1 | building (RIDEX3D 1), started 2026-12-15 | |
| 3 | Looks. For each bike, 2 or 3 grey clay side views of our own design next to the real bike's outline, so the user picks how close it sits. For each scene, 2 or 3 quick previews (1280 px, low samples) of camera, light and place, plus our own paint colours (no factory livery) and the rider's gear. The user picks, and the picks are written here | picks written below | scripts/blender/looks_*.py, ~/Desktop/RideX-3D/looks | 2 | | |
| 4 | Off-road: build our GS look-alike in full detail, the rider's adventure gear and helmet, the scene and the final render | G3 | scripts/blender/scene_offroad_gs.py, scenes/offroad-gs.blend | 3 | | |
| 5 | Touring: build our RT look-alike in full detail, the touring gear, the scene and the final render | G4 | scripts/blender/scene_touring.py, scenes/touring.blend | 4 (one Blender) | | |
| 6 | Circuit: build our S 1000 RR look-alike in full detail, the race leathers, the scene and the final render | G5 | scripts/blender/scene_circuit.py, scenes/circuit-s1000rr.blend | 5 (one Blender) | | |
| 7 | Final checks. Run every check in one go, re-render headless, show the 3 pictures and the proof | G6, G7 | scripts/blender/check_all.sh | 4, 5, 6 | | |

Only one live Blender exists, so only one RIDEX3D builder drives it at a time. Never run two side by side.

## Cost
Estimate (raised 2026-12-15, after the switch to own-built bikes): about 200M tokens, range 130M to 400M. Building three detailed bikes and the riding gear in Blender is the biggest job in the plan, and the one most likely to need extra fix rounds to look real. The first estimate was about 120M, range 80M to 250M. Basis: the last plan used 219M over 20 chats, with builders at 7M to 64M each. This plan has 6 build stages, each heavy with Blender pictures and with fix rounds expected, plus the main chat and spares at about 0.1M each to open. Measure with `python3 -I ~/.claude/tools/credit/credits.py --goal goals/2026-12-15-ridex-3d-renders.md`.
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
The user's call on 2026-12-15: no money at all, so nothing is bought (see Legal rules).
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
| RIDEX3D 1 · blender setup | local_5371a6d9-919a-42a0-a19b-26d7050f7c5e | stage 2 builder | ridex3d-1-blender-setup | building |
| RIDEX3D 2 · spare | local_321b80c7-9f46-496a-a2cb-1f913e71fe44 | spare | ridex3d-2-spare | waiting |
| RIDEX3D 3 · spare | local_18372c5e-e9c9-4cf7-b22e-c69ca488c78d | spare | ridex3d-3-spare | waiting |
| RIDEX3D 4 · spare | local_df6c22ff-df1a-4d0e-a5b2-19bde4fa2434 | spare | ridex3d-4-spare | waiting |
| RIDEX3D 5 · spare | local_b118dcc1-7892-4dec-bf73-65e325dfb8e6 | spare | ridex3d-5-spare | waiting |
| RIDEX3D 6 · spare | local_1f152f3e-19a9-4a1b-a787-3e48f98c03f5 | spare | ridex3d-6-spare | waiting |
| RIDEX3D 7 · spare | local_562e3108-2f99-4001-833a-cbc602328417 | spare | ridex3d-7-spare | waiting |
| RIDEX3D 8 · spare | local_a1d3f3d8-7b10-4c1d-8db2-ec9270fa259f | spare | ridex3d-8-spare | waiting |
| RIDEX3D 9 · spare | local_87f4e143-6528-4996-b156-0c1d49a213e0 | spare | ridex3d-9-spare | waiting |
| RIDEX3D 10 · spare | local_5a0739f5-88d6-4810-a4ae-861fb3a3ebe2 | spare | ridex3d-10-spare | waiting |
| RIDEX3D 11 · spare | local_0fb452e1-0812-4d6c-afe2-773f877ae892 | spare | ridex3d-11-spare | waiting |
| RIDEX3D 12 · spare | local_e56c9e6f-9c65-4022-a304-4e9929c94e4c | spare | ridex3d-12-spare | waiting |
| RIDEX3D 13 · spare | local_c5610a97-b654-410a-810b-67492a7889bc | spare | ridex3d-13-spare | waiting |
| RIDEX3D 14 · spare | local_1be09c12-f473-449f-8be5-ebacb31ef081 | spare | ridex3d-14-spare | waiting |
| RIDEX3D 15 · spare | local_5c38df76-54b5-464f-bdc3-bb5021d37631 | spare | ridex3d-15-spare | waiting |
| RIDEX3D 16 · spare | local_2724ae4d-b2d3-4570-8dc3-875b296ee58e | spare | ridex3d-16-spare | waiting |
(Branch names are the requested slugs; the app adds a prefix and suffix.)

## Added on the way
| The user's words | Where it goes | Done? |
|---|---|---|
| "no money paid make them close to that without getting copywriten and stay fully leagal, i need to have a resemblance of it really close not identical" | Legal rules; stages 2 to 6; G2 to G5 and G7 | no (open until G3 to G5 and G7 pass) |

## Needs the user
- Stage 2: the buy list. Answered 2026-12-15: no money; build close look-alikes instead.
- Stage 3: pick the looks (touring bike, GS livery, rider, camera and light per scene).

## Looks picked
(stage 3 writes the user's picks here)

## Score log
2026-12-15: 1/7 golden asks pass (G1), planning only.
2026-12-15: the user chose $0 and own-built look-alikes. The plan was reshaped and the estimate raised. 1/7 pass.
