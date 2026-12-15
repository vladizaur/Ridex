# RideX 3D render brief

Bottom line: three photoreal Blender renders, each with a rider on a real bike model: **off-road touring (R 1250 GS)**, **touring** and **circuit (S 1000 RR)**. The bike models set the ceiling on how real they look. Only the S 1000 RR exists ready to render with full materials. The GS exists as a detailed mesh with no materials, which we paint in Blender. No R 1250 RT model was found yet. Prices below come from search results, so check each one before buying.

Blender: 5.3.1 on an Apple M5 Pro with 64 GB, Cycles on the Metal GPU. Work files go in `~/Desktop/RideX-3D/` (scenes, assets, renders), outside git. Scene-building scripts go in `scripts/blender/` in this repo, so any chat can rebuild a scene.

---

## The 8 site photos

### Photo 1 · welcome.jpeg (1600x1066, site welcome picture)
- **Bike:** BMW R 1250 GS (2019 on), in the HP / Rallye livery (white, blue and red), with hand guards. It has a Y-shaped LED headlight and an "R 1250 GS" decal, plus "RIDEX STAFF" and dealer stickers.
- **Rider:** bald with a beard, in a grey, yellow and black adventure suit.
- **Setting:** pine forest edge, wooden fence, dirt yard, soft daylight.
- **3D:** the same bike as hero scene A, so the GS model and paint are reused here.

### Photo 2 · valley-road.jpeg (1600x865, Transylvania tour)
- **Bike:** R 1250 GS in HP livery, with an aluminium side case and top case.
- **Rider:** white helmet and black suit, leaning into a bend.
- **Setting:** gravel road high above a green Romanian mountain valley, overcast sky.
- **3D:** the main reference for hero scene A (road, light, mood).

### Photo 3 · cornering.jpg (1920x1280, cornering course hero)
- **Bike:** BMW R nineT Urban G/S in white, with a round headlight and cowl.
- **Rider:** black helmet with goggles, leather jacket, jeans, leaning hard.
- **Setting:** sunny asphalt bend with a white edge line.
- **3D:** no model of this bike was found. It is the light and lean reference for scene C.

### Photo 4 · tour-road.jpg (1920x1280, classic tour hero)
- **Bike:** Kawasaki Z900, black with lime-green wheels.
- **Rider:** black and neon suit.
- **Setting:** alpine mountain road, sun and blue sky.
- **3D:** the road and light reference for hero scene B. The Z900 is one choice for scene B's bike (see "Choices").

### Photo 5 · circuit-pits.jpg (845x684, cornering course card)
- **Bikes:** BMW tourers parked in the pit lane, mostly R 1250 RT types with top cases.
- **People:** riders sitting on the pit wall.
- **Setting:** race circuit pit lane, orange pit building, red and white pit line.
- **3D:** the reference for scene C's place (kerbs, pit colours) and for the RT in scene B.

### Photo 6 · summit.jpeg (1600x1066, classic tour card)
- **Bike:** BMW R 1250 GS Adventure in black (Triple Black), with a big tank and crash bars.
- **People:** a rider in a hi-vis yellow jacket and 2 other people.
- **Setting:** grassy summit, snowy peaks behind, dramatic clouds.
- **3D:** no ready Adventure model was found. If it is needed later, the GS model with an Adventure tank is the route.

### Photo 7 · camp-trail.jpg (2560x1395, off-road camp hero)
- **Bikes:** a Husqvarna rally bike, number 317 in yellow and white (likely a 701 Enduro with a rally tower; a Norden 901 is possible but not certain), next to an R 1250 GS Adventure.
- **People:** two riders shaking hands, one in a blue Husqvarna rally jacket, one in a blue BMW suit and a beige cap.
- **Setting:** open field, daylight.
- **3D:** no Husqvarna 701 or Norden 901 model was found. This photo is not one of the three heroes.

### Photo 8 · camp-briefing.jpg (845x407, off-road camp card)
- **Bikes:** GS bikes parked behind the group.
- **People:** a group of riders in gear, and an instructor in a yellow helmet.
- **Setting:** field with orange cones.
- **3D:** this is a crowd scene and not one of the three heroes.

---

## The 3 hero scenes

### A · Off-road touring: `offroad-gs`
- **Bike:** BMW R 1250 GS in HP livery (white, blue and red), dusty lower half, knobbly-tread tyres.
- **Rider:** standing on the pegs, knees on the tank, elbows out, eyes up the road. Adventure helmet with a peak and goggles, grey, yellow and black suit (as in photo 1), gloves, adventure boots.
- **Place:** gravel road on a green mountain slope, overcast with breaks (photo 2).
- **Assets:** HDRI `farm_road` or `fouriesburg_mountain_cloudy` (Poly Haven, free CC0). Ground textures `gravel_road` and `grass_path_2`. Dust from the rear wheel.
- **Camera:** front three-quarter view, low (about 0.6 m), 50 mm, f/4. Slight motion blur on the wheels.

### B · Touring: `touring`
- **Bike:** BMW R 1250 RT with a top case (it matches the bikes in photo 5 and the BMW instructor brand). See "Choices".
- **Rider:** seated upright, 15 to 20 degree lean, touring helmet with the visor down, touring suit.
- **Place:** alpine road on a sunny day with blue sky (photo 4).
- **Assets:** HDRI `flower_road` or `alps_field`. Asphalt `asphalt_02` with a white edge-line decal. Road and verge made as real geometry.
- **Camera:** side three-quarter tracking shot, 85 mm, shutter about 1/60 s so the background streaks and the wheels blur while the rider stays sharp.

### C · Circuit: `circuit-s1000rr`
- **Bike:** BMW S 1000 RR in Motorsport colours (white, blue and red).
- **Rider:** hanging off with knee down at about 50 degree lean, race leathers with a hump, full-face race helmet with a tinted visor, knee slider touching the kerb line.
- **Place:** race track apex with red and white kerbs, sunny (photo 5 for colours).
- **Assets:** asphalt `asphalt_pit_lane` or `clean_asphalt`. Kerbs modelled. Sky from Blender's physical sky, or HDRI `abandoned_parking`.
- **Camera:** low front three-quarter view, 200 mm, panning blur on the background.

---

## Asset shortlist (check every price and listing before buying)

| Item | Pick | Link | Price (search) | Ready to render? |
|---|---|---|---|---|
| S 1000 RR | CGTrader "BMW S 1000 RR 2020" | https://cgtrader.com/3d-models/vehicle/motorcycle/bmw-s-1000-rr-2020 | $59.99 | Yes: native .blend (about 69 MB), PBR, UVs |
| R 1250 GS | 3dcadbrowser "BMW R 1250 GS (2019)" | https://www.3dcadbrowser.com/3d-model/bmw-r-1250-gs-2019 | not shown | Mesh only: 440k polys, 169 parts, no textures and no UVs. We paint it in Blender. |
| R 1250 GS (alt) | Sketchfab "BMW GS 1250 40th Years Edition" | https://sketchfab.com/3d-models/bmw-gs-1250-40th-years-edition-458e75886444451db1646fab59a5213d | not checked | About 162k tris, 40 Years livery, licence not checked |
| Touring | 3dcadbrowser "BMW K 1600 GT (2011)" | https://www.3dcadbrowser.com/3d-model/bmw-k-1600-gt-2011 | not shown | Probably a mesh only. No R 1250 RT found yet. |
| Touring (alt) | Kawasaki Z900: CGTrader or TurboSquid | https://www.cgtrader.com/3d-models/vehicle/motorcycle/kawasaki-z900-2021 | about $120 (TurboSquid) | Not checked |
| Rider | Superhive "Realistic Biker Model With Helmet And Racing Gear" | https://superhivemarket.com/products/realistic-biker-model-with-helmet-and-racing-gear | not shown | Native Blender, FK/IK rig, 4K textures |
| Rider (free) | MPFB2 Blender extension | https://extensions.blender.org/add-ons/mpfb/ | free | Body and rig only. Gear is added on top, and we pose it ourselves. |
| Race helmet | CGTrader "sport bike helmet with visor" | https://www.cgtrader.com/3d-models/character/clothing/sport-bike-helmet-with-visor | $49 | 4K PBR |
| Helmet | CGTrader "Motorcycle Helmet 2 colors" | https://cgtrader.com/3d-models/character/clothing/motorcycle-helmet-2-colors | $34 | Native .blend, Cycles |
| Helmet (free) | CGTrader "motorcycle helmet f2" | https://www.cgtrader.com/free-3d-models/sports/equipment/motorcycle-helmet-f2 | free | PBR, FBX/OBJ |
| HDRIs, textures | Poly Haven (CC0) | https://polyhaven.com | free | Yes |

Not found anywhere: R 1250 RT, R 1250 GS Adventure, R nineT Urban G/S, Husqvarna 701 Enduro or Norden 901 (only STL print files or CAD). The CGTrader, TurboSquid and Hum3D pages did not load for the search tool. In stage 2 a builder checks them in the browser and brings back a buy list with totals. Every purchase is asked at that moment, with the item and the total.

Rough budget, if bought: about $150 to $400 for everything.

---

## Rules for realism
- **No skin shows.** Visors are down, and gloves, boots and full suits are on. Faces are the hardest thing to make look real.
- **Real sizes from the maker's spec sheets.** Examples: R 1250 GS wheelbase 1,525 mm, R 1250 RT 1,485 mm, S 1000 RR about 1,441 mm. The rider is about 1.80 m tall.
- **Contact is checked by the machine:** hands on the grips, feet on the pegs, tyres touching the ground (gaps under 1 cm).
- **Lean matches speed:** circuit about 50 degrees, touring 15 to 20 degrees, off-road upright and standing.
- **Wear and dirt:** dust and mud spatter low on the GS, rubber and scuffs on the race tyre edges, slightly worn paint on the pegs.
- **Light:** the HDRI is the sky, plus a sun lamp at the HDRI's sun angle for crisp shadows. The ground is textured with real displacement near the bike.
- **Paint:** clear-coat layer on the paint, real chrome and anodised parts, rubber with fine bumps on the tyres, a rough dark visor with tint.

## Render settings (all three)
- Cycles on the Metal GPU, 3840x2160.
- Adaptive sampling with noise threshold 0.005, up to 4096 samples, OpenImageDenoise.
- AgX view transform.
- Motion blur on (wheels and background), depth of field from the real lens and f-stop.
- Output a 16-bit PNG plus a multilayer EXR. Files go to `~/Desktop/RideX-3D/renders/<scene>.png`.
- Each .blend must reopen and render headless: `blender -b <file> -f 1`, with no missing-file lines in the log.

## Choices left for the looks stage
1. **Touring bike:** R 1250 RT (no model yet), K 1600 GT (mesh to paint) or Kawasaki Z900 (as in photo 4).
2. **GS livery:** HP stripes painted by us (needs UVs on that mesh) or a plain white tank.
3. **Rider:** the bought rigged biker in all three scenes, or the free MPFB2 body with bought helmets.
