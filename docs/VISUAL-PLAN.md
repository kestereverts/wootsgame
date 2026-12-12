# A sunrise worth driving through

Rendering and art plan for **woot's game** · 12 December 2026 · baseline `283ca14`

## What shipped in the harvest renderer

The five stages below describe the investigation and the original gates. These are the choices made after the first implementation. See the [production measurements](PERFORMANCE.md#main-game-harvest), [asset recipe](../game/assets/README.md#sunrise-bake) and [repeatable capture instructions](../game/README.md#sunrise-and-mirrors).

1. Both rear cameras still draw every cab frame at 256 × 160. They share reduced terrain, simplified trunks and three horizontal crop surfaces clipped against the full-resolution cut mask. The vehicle, pipe, trailer, fence and track data are shared. The two mirrors together submitted 160,004–198,744 triangles at the six test poses. The shells preserve missing swaths but cannot resolve individual stems. The chase camera aims 2.45° higher to frame the spire and sun. The cab and planning lenses stayed fixed.
2. The main view uses [CameraFrame](../game/src/world/exposure.ts) with RGBA16F, four samples, fixed exposure, a neutral shoulder, colour mixing and thresholded bloom on compatible High and Medium devices. The sun, sky, grain and chaff enter the same lighting pipeline. The mirrors write to sRGB targets with tone mapping disabled. Their emissive displays go through the player camera's curve once. Low and unsupported devices use direct rendering. The HUD stays in HTML.
3. [Directional fill](../game/src/world/daylight.ts) uses filtered crop coverage in a footprint that grows with height and follows the surface normal. Exact cutting and stubble still fetch texels at the original 12.5 cm spacing. A temporary offline experiment used 256 directions at each of 45 × 67 × 3 sites, storing six RGB lobes and sky visibility. Randomised pairs of replay frames showed little consistent improvement on the open field. Leave the probes out. The shipped 45,367-byte bake contains the filtered horizon source and a map of cloud gaps.
4. [Vehicle finishes](../game/src/world/finishes.ts) use part-local dirt, material masks, normal variation and gloss before the directional light is evaluated. A filtered horizon, the dawn panorama and nearby crop or soil provide reflections. The sun is evaluated by the engine. A Cycles study with the editable combine, original 52° vertical lens, 10 s camera position and matching sun over simple ground planes was used to compare rear fill and tyre separation. It did not model the entire valley.
5. The single-sample, half-resolution native fog experiment lost edge quality on grass and wheat. Four samples with native depth fog require a prepass in this engine. High instead samples the existing sun shadow and cloud transmission ten times along relevant sightlines, using the visible surface as the endpoint. This keeps alpha-to-coverage and avoids a second geometry pass. It runs in surface shading and can cost more where foliage overlaps. The other tiers and mirrors use height and distance haze. There is no temporal history or extra screen-space occlusion pass. Clouds, terrain, trees, roofs and mist separate the distant ridges. Worn ruts, pallets and weeds mark the gate.

The [development switches](../game/README.md#sunrise-and-mirrors) isolate the lighting contributions. The cab test checks layer exclusions and shared texture identity. The [capture script](../game/tests/look.ts) checks exact replay timestamps. Physics, scoring, input recording, the course seed and both standalone prototypes are unchanged.

## The shot to beat

Hold the chase camera ten seconds into the first pass. The field is brilliant at the horizon, but the shaded grille still has depth. A bright line runs along the curved hood. Cool sky fills its upper panels. The lower panels pick up amber from the standing wheat and brown from the newly exposed earth. The tyres press a shadow into that soil. Chaff catches the sun, then goes dark as it passes behind the machine. Across the valley the church sits between two distinct ridges, visible through a gap in the poplars.

The decisive moment is the first U-turn. As the sun moves from ahead of the driver to behind, the highlights should travel over the paint, the leaves should lose their luminous edges, and the player should still see the next strip. Build and approve this 35-second sequence before extending the treatment across the level.

Keep the [Dreamlike concept and Gutland captures](../ART-DIRECTION.md) as the visual brief. Keep PlayCanvas, Blender sources, the 120 Hz simulation, both live mirrors and the existing [performance limits](PERFORMANCE.md). The prototype style switches stay in the prototypes.

## What Afterlight demonstrates

I inspected the public [Afterlight build](https://afterlight-piscine-des-ormes.openai.chatgpt.site/), its shipped JavaScript and embedded GLSL, and [Thomas Ricouard's technical notes](https://x.com/Dimillian/status/2131676841048240493). The deployed assets are the evidence for the runtime. The author describes the offline solver as C++. Its implementation was unavailable for inspection.

| Finding | Evidence and consequence for the field |
| --- | --- |
| Directional indirect light | The [bake manifest](https://afterlight-piscine-des-ormes.openai.chatgpt.site/light/charts.json) reports 768 samples and five bounces. In the [renderer](https://afterlight-piscine-des-ormes.openai.chatgpt.site/assets/index-D9sXElq6.js), `chartLight` separates skylight from bounce and responds to normal detail. `probeLight` blends six directional lobes. `bounceLight` fades the outdoor field into open sky. The [scene bundle](https://afterlight-piscine-des-ormes.openai.chatgpt.site/assets/pool-CH1glMD5.js) defines 0.29 m indoor and 0.52 m outdoor spacing. Our open field needs a much smaller representation. |
| Materials respond to light | The shader varies normal, roughness, exposed metal and underlying colour together. Its tile shader puts edge wear, glaze and grout in different places. The useful analogue is polished cutter teeth beside dull painted guards, grease at pivots, and dust on horizontal lips. |
| Coherent air, shadow and reflection | The demo uses shadow visibility along sightlines, a reduced-resolution volume pass, screen-space occlusion and selective planar reflections. Its Native settings specify half-resolution rays and 48 steps. The pool gives those reflections a clear purpose. Our equivalents are curved enamel, glass, humid air and airborne chaff. |
| Camera response | The resolve blends compatible history in scene radiance before exposure, bloom and the final curve. The meter weights highlights. Save still requests eight samples. Judge our normal drive in motion, with the HUD, at normal speed. |

From the same paused opening camera I switched off each feature separately. Removing bounce darkened the lifeguard chair, tile wall and roof structure. Removing shafts exposed sharply lit surfaces but flattened the distance between windows and rafters. Removing reflections took the bright window shapes out of the basin. These are qualitative comparisons with the demo's exposure system active. Each effect explains a different part of the same scene.

The tested page fetched **96.30 MB** of encoded resource bodies excluding HTML, including **22.83 MB** under `/light/`. Its initial Native frame at 2560 × 1600 reported 1,087 calls and 8.56 million triangles. This is one startup observation, not a steady-state benchmark or a hardware comparison. Its lighting payload alone exceeds our entire startup allowance. Use its principles and build original assets.

## Where our renderer spends its budget

The [recorded run](../game/tests/fixtures/harvest-v1.json) already reaches 60 fps at 1080p High. Its 3,243,988-byte measured startup leaves about 1.76 MB before the 5 MB ceiling. Compressed JS has about 178 kB left. The all-cab stress route leaves only 100,090 submitted triangles at peak. A paced 60 Hz result does not tell us how much GPU time is available.

I sampled the existing production build on the M5 at 10, 27, 51, 86.8, 130 and 155 seconds. In an isolated Chrome session I stepped the recording to each pose, held simulation time, switched cameras, allowed the view to settle and counted WebGL triangles by viewport, including instances. I cross-checked both mirrors against the visible World-layer mesh lists. All six counts matched. In a separate pass at 86.8 s, 90 non-disjoint WebGL timer queries per view around rendering gave the following diagnostic results.

| View at 86.8 s | Main | Both mirrors | Shadow | GPU median | GPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chase | 702,924 | — | 168,432 | 8.45 ms | 12.37 ms |
| Cab | 684,490 | 503,804 | 150,602 | 11.74 ms | 13.77 ms |
| High | 734,162 | — | 168,432 | 8.15 ms | 13.97 ms |

These are frozen views, excluding live crop changes, input and HUD work. The cab's slowest query was 18.13 ms. Re-measure in motion before allocating spare time. At 130 s the cab submitted 1,385,920 triangles. Even removing all mirror geometry would leave a duplicate full main pass risky.

The mirrors submit **498,996–535,708 triangles** together for 81,920 pixels. At every sampled pose, the terrain alone accounts for 187,200, wheat canopy 105,600, hedgerow and poplar trunks 74,272, and rail bolts 21,192. These four groups explain 388,264 triangles. Shrinking the textures again would leave this work in place.

## Implementation order

### 1. Set the visual target and recover mirror budget

- Capture the menu, 10 s chase, 22 s cab, 27–35 s turn, 86.8 s planning view, 130 s cab and unloading using the same build, seed, camera and viewport. Save a clean frame, a HUD frame and motion around each transition. Include direct sun and shade. Match a single offline Blender reference to the 10 s view with the real machine, lens and sun angle. Use it to judge the size and colour of highlights and fill.
- Extend [the benchmark](../game/tests/benchmark.ts) to record GPU intervals where supported, pass counts, target dimensions, new program links and camera cuts. Keep the existing uninstrumented pacing check. Add independent development switches for indirect light, reflections, atmosphere and grading. Lock exposure for lighting comparisons.
- In [cameras](../game/src/world/cameras.ts), [land](../game/src/world/land.ts), [wheat](../game/src/world/wheat.ts) and [trees](../game/src/world/trees.ts), give the two rear cameras a shared simplified scene layer. Keep nearby ground contact, actual wheel and trailer poses, cut mask, pipe, tracks, skyline and fence silhouette. Simplify the terrain beyond the immediate lane, replace distant stalks with a cut-aware field surface, reduce tree trunks and omit fasteners. Share buffers and masks. Update both mirrors every frame.

**Gate** — Target at most 250,000 triangles for both mirrors together at the six poses. Reverse past the truck, cut a diagonal and check the same missing strips from the cab. Confirm a measurable rendering benefit. Recover more by splitting offscreen batches if needed. No gameplay or resolution changes.

### 2. Establish one light and colour pipeline

- [Current lighting](../game/src/world/light.ts) uses one sun, uniform ambient light and a shared shadow box. [Surface shaders](../prototypes/atmosphere/surfaces.ts) apply tone and gamma functions. The [sky](../prototypes/atmosphere/sky.ts), [chaff](../game/src/world/chaff.ts) and [grain](../game/src/world/grain.ts) write colours directly. Audit each output, including the sRGB mirror displays. These paths must agree on what a unit of light means before adding exposure.
- Try a floating-point scene target for the player camera with a single final display transform. Start with fixed exposure, a soft highlight shoulder, cool shadow separation and a restrained bright-pass glow. Keep the HUD outside the grade. Match SDR first. Prevent a second tone curve on mirrors. Keep a direct fallback. Use game-local integrations so the prototype look remains reproducible.
- Use the installed 2.24.4 engine and its [CameraFrame implementation](https://github.com/playcanvas/engine/blob/v2.24.4/src/extras/render-passes/camera-frame.js) as the first experiment. Compare the current four-sample canvas with multisampled HDR and a single-sample depth-capable route. Wheat, leaves and grass depend on alpha-to-coverage. Check the sun, thin awns, grille slots and fence wires during motion.

**Gate** — Step through the first U-turn at fixed exposure. The sky retains cloud edges, the rear tyre remains distinct from the chassis and the cut soil stays brown. No pulsing brightness, glowing HUD or lost crop detail. Keep the simplest route that passes.

### 3. Make outdoor bounce react to the harvest

- First replace the constant fill with a cheap directional sky/ground split plus local visibility. On the machine sample the actual crop mask in a footprint around the wheels and header. Mix honey-coloured standing crop, dark soil and sage grass by coverage, distance and the surface normal. Do not bake wheat into permanent scenery.
- Compare that result with a small offline bake of stable terrain, buildings, fences and canopy mass. Start with a terrain-following 2 m grid over the 88 × 132 m enclosure and three height bands. Six RGB directions × 45 × 67 × 3 samples use 162,810 bytes at one byte per channel before packing, metadata or compression. Treat this as a sizing experiment. Store sky visibility and static bounce separately if the benefit warrants the extra payload. Interpolate, fade at boundaries and test for light leaks around the barn and gate.
- Generate bake geometry from the same seeded placement data used at runtime. Hash geometry, sun, material inputs and baker version in the [asset manifest](../game/assets/manifest.json). Sample the moving chassis, cab and driver at their actual positions. Avoid multiplying the existing vertex occlusion, contact masks and probe occlusion into black seams.

**Gate** — At one parked pose compare a standing swath and a cut swath. Only nearby surfaces facing the changed ground should shift appreciably. Crossing grid cells must be smooth. Ship the bake only if it visibly beats the simple version during a blind moving comparison. Reserve up to 0.5 MB of compressed startup for the first experiment.

### 4. Give each material a recognisable response

- In [finishes](../game/src/world/finishes.ts) the current wear mostly changes final colour, and a reflected sky blends into a constant brown lower hemisphere. Move wear into pre-lighting normals, roughness and material masks. Fit a small filtered environment to the actual valley and sun. Add local ground colour to low reflections. Use coarse reflection levels on rubber and dust, sharp moving highlights on exposed edges and glass. Check that the sun contributes once.
- Prioritise the long rear panel, grille recesses, rim lips, sidewall lettering, rubber lugs, driver glasses and cab seals. Make the cleanest metal follow contact and the dirt follow seams, gravity and wheel spray. Avoid repeating damage uniformly. Use the existing separate pivots, baked cavities and compressed meshes.
- In [wheat shading](../game/src/world/wheat.ts), couple transmission to sun visibility so a passing shadow actually dims the tips. Give field edges, tramlines, grass and stubble distinct scale and moisture. Preserve individual blades, the exposed earth, tyre imprints and exact scored cut line.

**Gate** — From a moving camera identify paint, exposed steel, rubber and glass by the way the light travels over them. Check sun-facing and shaded sides, and review in greyscale at thumbnail size.

### 5. Put light into the air, then finish the composition

- Test [shadowed height fog](https://developer.playcanvas.com/user-manual/graphics/posteffects/cameraframe/volumetric-fog/) against the current angular ray approximation. Begin at half width and height with 8–12 steps, restricted to useful depth. Let the poplars break the shafts, pool mist between ridges and light drifting chaff only in the sun. Fade near the cutter and protect the cab glass. Remove overlapping fake shafts when the new pass is enabled.
- **Depth is the main risk.** The installed [frame pass](https://github.com/playcanvas/engine/blob/v2.24.4/src/extras/render-passes/frame-pass-camera-frame.js) rules out its single-pass scene-depth path when CameraFrame multisampling is enabled. The M5 test exposed independent blending and renderable R32F and RGBA16F formats. Verify actual depth output from custom shaders and inspect the frame graph. If the engine repeats the scene, test a reduced occluder pass or a low-resolution static valley visibility volume. Keep the simpler haze fallback. Avoid a full depth prepass just for fog or AO.
- Test short-range ambient occlusion only where contacts still float. If temporal filtering is needed, reject history on disocclusion, changing crop, rotating reel and camera cuts. Exclude mirrors from expensive post effects. Keep exposure stable during rapid turns. Do not import the pool's wide lens distortion, edge fringe or camera shake into driving.
- Break the regular skyline with staggered farm roofs, a dark orchard behind the church, alternating gaps and grouped trunks. Make the gate a destination through subjects that belong there, such as a worn loading track, stacked empty pallets and a low patch of weeds in the fence shadow. Keep the truck visible on the final approach.

**Gate** — The church, cut edge, trailer opening and pipe remain readable on both sides of the field. Needles, leaves, wheat tips and grille slots stay stable as the camera moves. Check every effect independently, then together.

## Release criteria

Keep the existing quality tiers. Low retains directional fill, coherent material response and readable cut ground even if volumetrics are disabled. Keep gameplay, checkpoint rules, seed and records unchanged. Reuse resources on retry and release camera targets, textures and effects on teardown.

Run root and game `bun run verify`, then game `bun run startup`, `bun run benchmark high` and `bun run benchmark high cab`. Compare the normal-speed drive and the all-cab drive. Keep 60 fps at 1080p High on the M5, no intervals over 50 ms on the reference run, ≤1.5 million submitted triangles across all passes, ≤200 typical and ≤300 peak draws, ≤256 MiB textures, ≤512 MiB tracked resources, ≤750 kB compressed JS, ≤5 MB initial download and ≤3 seconds to movement at 20 Mbit/s. Report p95, p99 and worst frame intervals as well as GPU time. Check 30 fps on representative integrated graphics and inspect a phone before claiming those targets. Retain the 20,215-tick finish and 267,209 cut cells.

Roll out the material and lighting system to the truck and bus only after the field passes. Reserve planar reflections for genuine reflective planes such as flooded floors. Revisit denser baked light fields for the bakery or interiors where enclosure makes them worthwhile.
