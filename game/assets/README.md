# Assets for woot's game

Design against the [Dreamlike concept and Gutland capture](../../ART-DIRECTION.md). Inspect the header from the chase, cab and planning cameras, then watch a full pass and the truck approach. The game loads metres at unit scale. In PlayCanvas +Y is up, the driver faces −Z at heading zero and +X is on their right. Blender uses +Z up and +Y forward.

## Sound and music

See the [audio source notes](audio/README.md) for recording credits, scores, authoring dependencies and listening checks. Use `bun run assets:audio` to render the audio. The Blender build reuses the checked-in audio exports. `bun run assets:check` verifies both pipelines.

## Rebuilding

The build exports [Fleet 317](scripts/bus/README.md), the [Ducatij 404 R](scripts/ducatij/README.md) and the [five close traffic models](scripts/bangkok/README.md) alongside the field vehicles. Each scene uses metres. The bus pivots at the turntable, the motorcycle at the rear contact patch, and other traffic at the ground plane below each vehicle’s centre.

Run from `game/` with Bun 1.4.5, Python 3, Blender 5.3.1 and cwebp 1.6.0. Set `BLENDER` to an executable path if Blender is outside PATH and the standard macOS location.

- `bun run assets:check` reads the sources and shipped files without starting Blender or cwebp. It checks hashes, GLB structure, triangle and byte counts, named attachment points, required metadata and unregistered exports.
- `bun run assets` exports the saved editable scenes in background mode, bakes the passenger mesh, encodes the texture sources, bakes the valley and refreshes the manifest. Review the diff before accepting changes.
- `bun run assets -- --crossing` rebuilds the Bangkok signal hardware and encodes the checked-in paint sheet. It needs Bun and cwebp.
- `bun run assets -- --street` rebuilds the Bangkok street kit and crossing exports together. They share the street geometry tools. It needs Bun and cwebp.
- `bun run assets -- --lighting` rebuilds the two Line 10 lighting volumes with Bun and Blender. It leaves the models, textures and audio alone. The full asset build includes both volumes.
- `bun run assets -- --generate` rebuilds the scenes from the modelling script before export. **This replaces the generated Blender scenes.** Preserve hand edits first or move the asset to a separate hand-authored source.

## Ownership and layout

| Location | Role |
| --- | --- |
| [`audio/`](audio/README.md) | Editable scores, recording reels, processing scripts, cue index and attribution |
| `../public/audio/` | Streamed stereo music, stereo ambience and mono effects banks |
| `blender/` | Editable scenes, one per vehicle, with named rotating or sliding parts |
| `scripts/` | Authoring, export and verification code |
| [`sources/`](sources/README.md) | Driver head geometry, extraction recipe and license |
| [`textures/`](textures/README.md) | Photo textures and generation notes |
| `../public/models/` | Gzip-compressed binary glTF vehicles and crossing hardware, the street kit and a shared passenger face |
| `../public/textures/` | WebP maps |
| `../public/valley.bin.gz` | Linear RGBA horizon and single-channel cloud transmission |
| `../public/luxembourg.bin.gz`, `../public/saloon.bin.gz` | Line 10 street and interior lighting, loaded with the bus |
| `manifest.json` | Source, attribution, usage terms, SHA-256, mesh triangles, raw and gzip bytes |

Keep proprietary source material and working backups outside the public directory. Register new assets and document rights before use. Include any required credits. Store the source and build recipe alongside the export. For generated assets record the tool, settings and inputs. Pin the toolchain for reproduction. Compare exported GLBs, since Blender can change internal save metadata.

The [loader](../src/world/assets.ts) opens the compressed GLBs in memory. It also accepts a web server that already decoded gzip. The manifest checks the container and the decompressed bytes.

A mesh triangle count describes the stored geometry. Repeated instances, shadow passes, cab mirrors and procedural scenery are counted in the [runtime benchmark](../../docs/PERFORMANCE.md). The build independently enforces the compressed download budget.

## Bangkok crossing hardware

The [model generator](scripts/crossing.ts) produces the three meshes in `bangkok-crossing.glb.gz`. The mast stands on its concrete footing with the base at y = 0. Its cap reaches 5.116 m. The two faces point along +Z, toward the approaching player. The glass centres are 2.79 m above the road and 0.448 m either side of the mast. The [calibration values](../src/bangkok/crossing.ts) are shared with the lighting calculations.

The meshes use metres, unit scale and zero yaw. Place the arm origin on the drive shaft, 1.251 m above the road, and the tip 12.24 m inboard. Mirror only the arm across X for the opposite side so the Thai lettering stays readable. The counterweight hangs outside the pivot. Track coordinates are relative to the rail centre. The two assemblies and the track bed share the same three meshes at every crossing.

The high bit of the colour alpha byte marks the flexible part of the arm. Keep it clear on the pivot, counterweight, mast and tracks. The [vertex shader](../src/bangkok/materials.ts) strips the bit before reading the material and bends the span along its local Y axis. The bend is zero at the shaft and largest at the tip. Use the same flag for the attached cable and lamps. The [train lighting](../src/bangkok/clusters.ts) evaluates the same curve along the arm.

The [paint generator](scripts/crossing-paint.ts) draws the enamel, reflective material, lens grid, stains and worn metal into a [1024 × 1024 atlas](textures/bangkok-crossing.png). To edit the paint, run `bun assets/scripts/crossing-paint.ts` from `game/` with Chrome and the Tahoma Thai font, inspect the lettering and then rebuild with `bun run assets -- --crossing`. The regular build uses the saved PNG so rasterization does not depend on the machine's fonts. Both generators use the [same tile layout](scripts/crossing-layout.ts).

The model and paint are original project artwork. Visual references include the [Bangkok street crossing photographed by Shinko](https://www.shinkoace.com/entry/thai-bangkok-2026-7) and the [lamp hoods and cabinet in this Thai crossing study](https://news.postjung.com/1684673). No reference photo is shipped with the game.

## Bangkok street kit

The [Bun generator](scripts/street/bake.ts) builds 13 reusable parts from the project’s [palm and median plants](scripts/street/palms.ts), [utility fittings](scripts/street/utility.ts) and [tuk-tuk](scripts/street/tuk-tuk.ts). It writes `public/models/bangkok-street.bin.gz` at gzip level 9. There are 8,405 triangles in the kit. The [runtime loader](../src/bangkok/street-kit.ts) places copies in street batches, with different scales and rotations for the fronds. It keeps coordinates relative to the batch so the vertex shader can bend leaf tips without moving the roots.

The decompressed file starts with `SOI1`. Each part starts with two little-endian 16-bit counts for vertices and indices. Vertex data consists of signed XYZ millimetres followed by a separate four-byte colour and material stream. Each triangle uses three 16-bit index deltas, accumulated modulo 65,536 from zero at the start of each part. Keep the order in the generator, reader and [asset check](scripts/build.py) in sync. The asset check rejects triangles that collapse when their positions are rounded to millimetres. The [geometry tests](../tests/avenue-art.test.ts) exercise the shipped file, damaged inputs and the cable connections across mesh boundaries.

All street geometry and foliage are original project artwork. References included [overhead cables on Ekkamai Road](https://www.thaipost.net/public-relations-news/525517/) and [painted Thai kerbs](https://www.autospinn.com/2025/06/red-and-white-sidewalk-can-i-park-143466). No reference photographs are in the kit.

## Practice scenes

The three Practice buttons use stills from the game. The [asset script](scripts/build.py) records the source crops and encodes each at 832 × 640 with cwebp 1.6.0, method 6, quality 81. Their CSS backgrounds load when the player opens Practice.

- [Gutland](../../docs/art-direction/gutland-harvest.webp) comes from the clean `00000-menu.jpg` frame in `CAPTURES=/tmp/harvest bun tests/look.ts`, encoded with `cwebp -m 6 -q 92`.
- [Line 10](../../docs/art-direction/line10-corniche.webp) and [Bangkok](../../docs/art-direction/bangkok-nana.webp) use the existing gallery captures. See the [city](../../docs/LEVEL-3.md#reproduce-the-gallery) and [night ride](../../docs/LEVEL-4.md#building-the-street) capture commands.

## Sunrise bake

The [baker](scripts/bake.ts) follows [the same placement and sun angles](../src/world/layout.ts) as the game. It samples terrain every half metre, approximates tree crowns, rails and farm buildings as heights and traces towards the sun for lighting. It then traces the horizon from 2.5 m above the field centre. The far ridge is an approximation. The reflection stays fixed in world space while the viewer and surface normals move. This is most useful on curved, imperfect surfaces.

The first 131,072 bytes after decompression are a 512 × 64 RGBA8 horizon. Alpha masks the sky. Mip levels soften the reflection on rough materials. The remaining 65,536 bytes are a tileable 256 × 256 R8 map of cloud gaps from the cosmetic `cloud breaks` stream. Sample along the sun direction for consistent illumination in the air and on surfaces. The panorama supplies sky colour. The directional light supplies the specular sun.

The [manifest](manifest.json) records the baker, layout, terrain, field dimensions and random stream source hashes. To check a bake independently, run `bun assets/scripts/bake.ts /tmp/valley.bin.gz` and compare it with the shipped file. Keep the standing crop out of the bake. The [runtime lighting](../src/world/daylight.ts) uses the live harvest mask for ground colour.

## Luxembourg and fleet 317

The [street baker](scripts/luxembourg.ts) uses the seeded [blocks](../src/city/blocks.ts) along both routes. Half-metre cells store roof height, lower clearance, wall normal and plaster colour. The bakery recess, Pont Adolphe and the railway bridge let rays travel under the structure. Ellipsoids approximate the crowns at the [street tree positions](../src/city/valley.ts). Direct shadows remain live.

Each probe traces 96 directions into the upper hemisphere. For a visible wall it tests the sun and gathers a second diffuse bounce from other sunlit surfaces. The second pass caches 12 cosine-weighted rays per wall column and metre of height. The lower hemisphere uses the ground fill in the shader. Moving vehicles and people stay out of the street bake.

The [probe grid](../src/city/daylight.ts) uses 288 × 288 horizontal cells at 3 m spacing. Its eight slices follow street elevation, from 6 m below the bridge deck to 28.25 m above the road. Near the pavement they are 2 m apart. In the first half of the linear RGBA8 atlas, R stores sky visibility and GBA store linear RGB bounce at four times the average energy. The second half stores the signed horizontal first moment in RG, centred on 128. B in the first direction slice stores street elevation as `12 × (metres + 2)`. The [surface shader](../src/city/indirect.ts) interpolates adjacent heights, weights the return by surface orientation and fades to open sky away from the routes.

The [saloon baker](scripts/bus/lighting.py) casts against the interior in its neutral pose, omitting doors, glazing, lamps and moving bellows. Its RGBA8 atlas stacks 16 slices of 16 × 108 samples at six samples per metre. Local X runs across the coach, Z runs back from the nose and height starts at the 32 cm floor. R stores visibility from 32 rays within 48 cm and G stores ceiling light. B and A measure how many of 12 rays reach the left and right window openings respectively. Update the emitter positions in the baker if the fixtures in [saloon.py](scripts/bus/saloon.py) move.

The front and rear suspension transforms blend over the joint. The shader looks up the street light just outside each window, filters it by the baked visibility and adds a local contribution at each open door. Door opening and kneeling follow the current service state. Run `bun test tests/lighting.test.ts` to check the bake and `bun tests/line-browser.ts` after building to isolate the incoming door light in a fixed view.

## Model details

[The mesh helpers](scripts/geometry.py) mark sharp edges and estimate ambient occlusion from 24 directions per vertex in Blender. Occlusion is stored in the paint attribute. The [bodywork](scripts/machinery.py), tyres, head, controls, cutter and tank fill have separate nodes so the materials move with them. Keep the driver head under the driver and the reel under the header. In the engine the wheel hubs and header are attached to the unsprung frame and the cab, driver and pipe follow the sprung chassis.

The 65,000-triangle cap applies to each stored vehicle. The active renderer also counts the current view, mirrors, shadow map, crops and environment. Use the [performance checks](../../docs/PERFORMANCE.md#main-game-harvest) after changing geometry or material passes.

## Calibration

The rigs use authored pivots at scale 1 and yaw 0. Keep them when replacing the meshes. Recentring on the bounding box would move the cutter and outlet away from the simulated contact points.

| Source | Placement in metres | Runtime checks |
| --- | --- | --- |
| `combine.blend` | Front axle centre projected onto the ground. Rear axle 3.57 m behind. Knife 3.94 m ahead and 10 m wide. The guards extend to 10.132 m. | The front and rear tyre radii are 1.043 m and 0.838 m. At the starting pose the tread is within 1 mm of the soil. The extended outlet sits 6.8 m to the left and 0.33 m behind the front axle. |
| `truck.blend` | Trailer centre at (−26, −52). Rules 8 and 9 recordings start the truck at (−26, −9). Place the visual 5 mm below the pivot to seat the tyres. | Three axles per section rotate about local X. The height of each axle pivot gives its rolling radius. |
| `ducatij.blend` | On the road under the rear axle, 1.45 m behind the front axle. | Rear and front radii are 318 and 302 mm. The [bike and rider](scripts/ducatij/README.md) have 64,772 triangles. |
| `bus.blend` | On the road under the hinge. The front and rear axles are 7.50 m ahead and 4.65 m behind it. | The bus is 18 m long, 2.55 m wide and 3.32 m high. The centre axle is 1.65 m ahead of the hinge. Door centres are 9 m ahead and 3 m behind it. |

The browser check transforms model vertices into world coordinates after a rendered frame. Recheck wheel contact, guard clearance, the unfolded pipe and the load in motion when changing either scene. [Vehicle animation](../src/world/vehicles.ts) owns the moving parts. The [field geometry](../src/simulation/field.ts) owns collision and scoring.

The [Bangkok browser check](../tests/bangkok-browser.ts) samples both tyre meshes at rest, in a wheelie and during a junction crossover. It also checks the axle assignment and rotation radius of every vertex on the five [traffic models](scripts/bangkok/README.md). The [four generated texture sheets](textures/bangkok.md) and [nine surface scans](textures/README.md) ship as WebP files.

The [Line 10 browser check](../tests/line-browser.ts) measures the doors and wheels through a kneel and plays both legs from keyboard events. [Fleet animation](../src/city/fleet.ts) packs rigid surfaces per moving frame and retains the eight joint targets. The bus export contains 62,365 triangles of stored geometry. Wheels, seats and handgrips share meshes. The runtime budget includes their repeated draws, the separate driver, passengers, shadows and extra cameras.

### Moving fittings

Keep the collar on `Service fittings` in [machinery.py](scripts/machinery.py). The `Exhaust stack` pivots inside it. The [jet and its light](../src/world/exhaust.ts) follow the elbow. [The feeder](scripts/vehicles.py) pivots at the chassis pin and meets the header at (0, 0.582, −2.56) m. Preserve the header's original vertex coordinates for cutter wear and its child reel. The [linkage](../src/world/implements.ts) uses the simulated ground profile and solves the arc to this joint.

In [cab.py](scripts/bus/cab.py), `Split mirrors` holds the fixed brackets. Keep each housing and its glass on the same arm. Each live camera rides its own arm. The [saloon](scripts/bus/saloon.py) reuses one grip at twelve rail pivots, six per suspension. [Strap motion](../src/city/straps.ts) uses the same front and rear lateral loads as the passengers and submits all twelve transforms together. The driver leans from the waist on a separate copy of the seated mesh.

Both rigs consume the 120 Hz presentation traces during play and replay seeks. Only live, pre-start idle motion uses frame time. If the vehicle modelling scripts change together, regenerate the affected Blender scenes and GLBs from the combined scripts, rebake the bus interior and refresh the manifest.

Use [Amada44’s side view of a working combine](https://commons.wikimedia.org/wiki/File:Video_of_a_green_combine_harvester.webm) around 0:09–0:21 to compare the lift of the cutter and reel against the front axle. The [header control study](https://skoge.folk.ntnu.no/prost/proceedings/acc11/data/papers/0443.pdf) and [Yanmar’s vibration study](https://www.yanmar.com/global/about/technology/technical_review/2015/0401_4.html) informed the delay in the linkage and the different responses at each mount.

In [Z22’s kneeling bus footage](https://commons.wikimedia.org/wiki/File:Kneeling_bus_raising_the_floor_before_departure.webm), watch the sill relative to the wheel around 0:03–0:06. The grips follow the [pendulum response in an accelerating carriage](https://www.phy.cuhk.edu.hk/elearning/physproblems/Newtons_laws/Pendulum_in_an_accelerating_train/Solution.pdf). Keep [engine vibration at the mirror mounts](https://static.nhtsa.gov/odi/tsbs/2018/MC-10130762-9999.pdf) small enough to read the step in the held kerb view. The amplitudes and damping are tuned for these game cameras. Both clips are visual references only.
