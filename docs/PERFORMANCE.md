# Performance targets

The goal is to open a link, start harvesting within three seconds and finish the run without a loading screen. Steering should feel consistent even when a slower device drops visual detail.

These are working targets for the game. The [CI workflow](../.github/workflows/verify.yml) checks the main game and both prototypes, including browser behavior. Run the full Gutland benchmark separately on comparable hardware.

The main game loads the field first, then Luxembourg and Bangkok on demand. Each prototype has its own build. The [build check](../tests/budget.ts) sums all files in each project's output, using the smaller of raw and gzip bytes per file. The main game reports MP3 and FLAC files in `audio/` separately and excludes them from its download caps. The JavaScript mixer counts towards the script limit. During Level 4 development, the main game checks the remaining files through Line 10 against 5,000,000 bytes with 750,000 bytes for scripts. Only the dynamically imported Bangkok renderer and its named art exports get separate build allowances of 75,000 and 5,000,000 bytes. The browser test checks that none of the six vehicle exports or thirteen Bangkok maps loads with the field. The checker still prints the total across all levels including audio. Each prototype keeps the 750,000 byte script cap and the 5,000,000 byte cap on its entire output. Measure actual transfers and cold startup separately.

## What the player should experience

| Measure | Target | How to check it |
| --- | --- | --- |
| Cold start | ≤ 3 seconds at 20 Mbit/s | Measure from navigation until the first input produces a visible response in the combine. Start with an empty cache. |
| Desktop | 60 fps at 1920 × 1080 on High | Aim for 16.7 ms per frame. Record the median, p95, p99 and worst frame interval over the whole run. |
| Lower-end hardware | At least 30 fps on a reduced preset | Aim for 33.3 ms per frame. Test on a laptop with integrated graphics. |
| Vehicle simulation | Fixed 120 Hz | Replay the same steering and braking inputs at 30 and 60 fps. Compare the path, stopping distance and split times. |
| Handovers | Zero loading screens | Keep the clock running. Check each vehicle change for stalled input, missing scenery and shader compilation hitches. |

Report intervals over 50 ms separately. A good average can hide a hitch just as the player turns into the bakery yard. The Apple M5 is our first reference machine. We still need a representative lower-end laptop and real phone measurements.

## Resource budgets

| Resource | Working target | Scope |
| --- | ---: | --- |
| Initial download | ≤ 5 MB | Compressed resources fetched before the player can drive, excluding main game audio. Include audio when measuring actual transfer and start time. |
| Initial JavaScript | ≤ 750 kB | Sum of compressed startup scripts, included in the 5 MB |
| Full run | 50–100 MB | Provisional allowance for progressively loaded assets across all levels |
| Internal rendering resolution | ≤ 2.7 megapixels on High | 3D scene, independent of the display's native resolution |
| Main scene | ~1 million triangles | Typical camera view, before extra passes |
| All rendering passes | ≤ 1.5 million triangles per frame | Count every instance, shadow cascade, mirror and extra camera |
| Draw calls | ≤ 200 typical, ≤ 300 peak | Across all passes in a frame |
| Resident textures | ≤ 256 MiB | Include mipmaps and render textures |
| Total GPU resources | ≤ 512 MiB | Includes the texture budget, geometry and other GPU buffers |

Use decimal kB and MB for downloads and binary MiB for memory. Gutland's full tour fails above 200 median draws, 300 peak draws, 1.5 million peak submitted triangles, 256 MiB of tracked textures or 512 MiB of tracked resources. Its frame-time warning flags p95 above 16.7 ms or any interval above 50 ms for review on matching hardware. The memory allowances are provisional.

At 20 Mbit/s, 5 MB takes two seconds to transfer under ideal conditions. That leaves little room for connection setup, decoding, scene generation and the first rendered frame. Load the field and combine first. Load the waiting trailer with the field. Fetch the bus and city surfaces during harvesting. Prepare Bangkok during the first bus stop. Check memory while both sides of each handover are resident.

The main game keeps the original canvases for the wheat and the two cities’ signs. Only the active scene needs its full-size GPU copies and daylight shadow map. The [handover check](../game/tests/handover.ts) tracks peak texture and total GPU memory on every rendered frame through both switches. The [practice check](../game/tests/loading-browser.ts) delays one texture, switches jobs in both orders at a 2560 × 1440 viewport and checks that revisiting each scene restores its artwork and mipmaps within budget.

## Why these numbers

In a local replay of [Slopwater](https://games.tslop.org/slopwater/) on the M5, the underwater sequence sustained about 60 fps at 1080p with roughly 1.22 million triangles and 158 draw calls per frame at the median. On a simulated 4K display the [published build](https://games.tslop.org/slopwater/assets/index-DuBhJ3t9.js) rendered at 2191 × 1232 internally. That informed our choice to spend more of the frame on scene detail and cap the number of pixels shaded.

The [Gutland presets](../prototypes/countryside/src/land.ts) use ceilings of 1.0, 1.8 and 2.7 MP on Low, Medium and High.

## Dreamlike realism baseline

Use the [Dreamlike benchmark](../prototypes/countryside/README.md#dreamlike-benchmark) as the current scenery reference. Both runs below used the 80-second High tour in headless Chrome 159 on Apple M5 at 1920 × 1080 on 12 December 2026. Each averaged **60.0 fps** across 4,801 frames, with no intervals over 50 ms.

| Gutland build | p95 frame interval | Peak draws | Peak submitted triangles | Peak tracked memory |
| --- | ---: | ---: | ---: | ---: |
| Dreamlike realism | 16.8 ms | 139 | 1,450,760 | 40.9 MiB |
| [Original build](../prototypes/countryside/README.md#first-benchmark) | 16.7 ms | 130 | 1,497,932 | 32.4 MiB |

The prototype keeps both looks loaded for quick comparisons. Use **V** to compare the same view in motion. Switching to Original in the current build still retains the new assets, so use the earlier measurement for the original memory footprint.

## Bangkok triangle optimisation

Measured on 15 December 2026 in headless Chrome 159.0.8154.59 with WebGL 2 through ANGLE Metal on Apple M5. Base `f4232de` plus the Bangkok changes on branch `perf/bangkok-triangle-budget`. The production entry script (`index-BXxqjf6n.js`) has SHA-256 `4ce628ed7c47dd6f0148908b9b36852b5b5e45b3c7401ce86f020ad6c1058809` and the deferred Bangkok renderer (`bangkok-GZSgO8nx.js`) has SHA-256 `e2d97f26326f4f4c0129eaaf3b9f73c119d06126165d366aad64b26615c453c`. Both full-speed High runs replayed the 22,019-tick rules 5 [input trace](../game/src/bangkok/night-v5.json) (SHA-256 `1695ee73e9fa2a2c9969320ccbd8dde99cff47bd32fa1d98ce78ed42fe1bb20b`) at 1920 × 1080 viewport and matching internal resolution with sound enabled.

| Measure | Median | p95 | p99 | Peak |
| --- | ---: | ---: | ---: | ---: |
| Mixed draws | 184 | 220 | 234 | 246 |
| Mixed submitted triangles | 832,145 | 1,044,027 | 1,202,701 | 1,324,147 |
| Helmet draws | 189 | 228 | 237 | 250 |
| Helmet submitted triangles | 817,391 | 1,006,130 | 1,198,607 | 1,295,668 |

**Both full-speed High benchmarks now pass the 1.5 million all-pass triangle limit**, cutting peak submissions by 45.9% in the mixed run (from 2,445,911; 11.7% spare) and 47.3% in the helmet run (from 2,460,448; 13.6% spare). Tracked GPU memory during standalone Bangkok runs dropped from 335.93 MiB to **309.45 MiB**, with textures unchanged at **216.14 MiB**. Two accelerated (`RATE=10`) resource checks also passed: Medium (1788 × 1006) peaked at **1,308,445** triangles, 241 draws and 296.21 MiB tracked; Low (1333 × 750) peaked at **765,246** triangles, 152 draws and 267.19 MiB tracked.

The computer was under competing GPU load starting near second 170 of the final 1× mixed run (`57.4 fps`, `16.7 / 16.8 / 33.4 / 450 ms`, 8 intervals > 50 ms) through the 1× helmet run (`32.5 fps`, `33.3 / 33.4 / 50.0 / 150 ms`, 39 > 50 ms) and the subsequent `PROFILE=1` run (`67.9 ms` median GPU time), so treat those timing figures as contended local observations rather than quiet-machine pacing. On an idle machine immediately before restoring the umbrella lower rim (`bangkok-Ds3sQnGJ.js`), accelerated High mixed and helmet runs each held 60.0 fps (`16.7 / 16.7 / 16.8 / 16.8 ms`, 0 > 25 ms), and an earlier quiet full-speed pair (`bangkok-D8LWr1HV.js`, 1,274,251 / 1,277,769 peak triangles) averaged **60.0 fps** over 11,010 frames (`16.7 / 16.7 / 16.8 / 16.8 ms`, 0 > 25 ms, GPU timer `14.92 / 19.43 / 20.75 / 20.75 ms` mixed and `14.81 / 16.35 / 21.75 / 21.75 ms` helmet). Re-run the 1× pacing checks on a quiet machine if strict frame-time parity for the final bundle is required.

The reduction combines secondary-pass routing with procedural geometry cleanup while keeping near-camera vehicles, rider detail, palms, silk arches, shutters, scalloped umbrellas, lanterns, viaduct warning chevrons and wet reflections intact:

- **Secondary passes** ([geometry.ts](../game/src/bangkok/geometry.ts), [reflections.ts](../game/src/bangkok/reflections.ts), [cockpit.ts](../game/src/bangkok/cockpit.ts), [projector.ts](../game/src/bangkok/projector.ts), [ducatij.ts](../game/src/bangkok/ducatij.ts), [vehicles.ts](../game/src/bangkok/vehicles.ts), [traffic.ts](../game/src/bangkok/traffic.ts)): routed street, viaduct, arcade, lantern, commuter-coach, rider and traffic wet-road reflections and rear-mirror views onto dedicated simplified `far` or clustered meshes (preserving `f.train` pier warning chevrons in `far`/reflections), and replaced high-poly headlight shadow casters (median, commuter coaches and traffic) with lightweight hulls.
- **Procedural city & trains** ([street.ts](../game/src/bangkok/street.ts), [planting.ts](../game/src/bangkok/planting.ts), [pavement.ts](../game/src/bangkok/pavement.ts), [shophouses.ts](../game/src/bangkok/shophouses.ts), [expressway.ts](../game/src/bangkok/expressway.ts), [commuter.ts](../game/src/bangkok/commuter.ts), [trains.ts](../game/src/bangkok/trains.ts), [canopies.ts](../game/src/bangkok/canopies.ts), [market.ts](../game/src/bangkok/market.ts), [towers.ts](../game/src/bangkok/towers.ts)): merged straight viaduct spans and solid awnings, trimmed unseen bottom/seam faces and cylinder caps, simplified 3D median grass into 5-segment pointed ribbons and overhead train/flyover details, and added `distanceMeshes` LOD strips to viaducts (240 m reach), span-centred silk arcades (110 m beyond both ends), commuter coaches and festival lanterns while keeping original 108 m shophouse reach, 18 shutter slats and scalloped shopper umbrellas.
- **Rain & spray** ([rain.ts](../game/src/bangkok/rain.ts)): replaced two-triangle particle quads with single-triangle circumscribing billboards and centred the monsoon rain box ahead of the camera so equivalent density needs fewer instances.

Across 19 matched 1600 × 960 High captures spanning all six districts and camera modes, MAE ranged from **0.43 to 1.91** (0–255 scale) and normalized RMS from **0.012 to 0.033**, dominated by random raindrop placement rather than scene geometry. An independent visual audit caught asymmetric silk-arcade LOD reach during helmet look-back and missing amber pier-chevron wet reflections; both regressions and the flagged shutter, umbrella, median-grass and silk-arcade polish items were fixed and re-verified (`102.15-1` amber chevron reflection crop MAE fell from 3.193 to 0.230; `1.35-0` shutter crop from 3.583 to 1.162; `0-0` umbrella crop from 2.328 to 1.434; `69.3-0` grass crop from 1.784 to 1.112).

The compressed build estimate is **35,874,980 bytes** total including **26,359,485 bytes** of audio, **4,726,081 bytes** before Bangkok (**712,954 bytes** JS), **4,724,173 bytes** of deferred Bangkok art and **65,241 bytes** for the deferred Bangkok renderer (75,000-byte cap). Cold startup at 20 Mbit/s and 20 ms latency reached combine movement in **2.207 s** after 3,866,967 transferred bytes. In the connected [handover check](../game/tests/handover.ts), both vehicle switches recorded zero loading frames and zero intervals over 50 ms (peak 16.8 ms on the bus and 33.3 ms on the motorcycle, with 32 links during preparation, eight at the bike cut and zero entering helmet view); resident tracked memory in the first helmet view fell from 453.01 MiB to **424.98 MiB** (241.52 MiB textures). Physical phones and representative lower-end integrated-GPU laptops remain untested.

## Camera, practice and Line 10 update

Measured on 13 December 2026 in Chrome 159.0.8154.58 on Apple M5, ANGLE Metal. The build is based on `c2a422e` with entry script `index-E2Xf8TEs.js`. The [mixed-camera benchmark](../game/tests/benchmark.ts) ran at normal speed on High at 1920 × 1080 with sound enabled and the fixed speedrun seed. Line 10 before the change used the same route, settings and machine.

| Route | fps | Frame ms, median / p95 / p99 / worst | Over 50 ms | Draws, median / peak | Peak triangles | Texture / tracked MiB |
| --- | ---: | --- | ---: | --- | ---: | --- |
| Line 10 before | 60.0 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 178 / 242 | 1,401,660 | 189.8 / 303.2 |
| Line 10 | 60.0 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 178 / 242 | 1,382,830 | 189.8 / 301.7 |
| Harvest | 60.0 | 16.7 / 16.7 / 16.8 / 33.4 | 0 | 123 / 174 | 1,081,510 | 120.1 / 141.8 |
| Bangkok | 60.0 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 187 / 250 | 2,445,911 | 216.1 / 335.9 |

The [Line 10 depth check](LEVEL-3.md#checking-signs-in-motion) covers the bus, train, signs and building surfaces. The city still peaks at 242 draws. Bangkok still exceeds the 1.5 million triangle limit, matching the [previous peak](#main-game-bangkok). The other resource checks passed.

After adjusting the Bangkok label for small screens, the build with entry script `index-D_d7NtnD.js` measures 4,726,080 bytes before deferred Bangkok resources and audio, including 712,954 bytes of scripts. The three Practice images account for 199,618 bytes and load only when Practice opens. On an empty cache at 20 Mbit/s and 20 ms latency the combine responded to throttle in 2.24 s after 3,866,966 transferred bytes. Neither handover showed a loading frame. The longest interval was 16.8 ms at the bus and 33.4 ms at the motorcycle. In the first helmet view the engine tracked 241.5 MiB of textures out of 451.4 MiB total.

## Main game audio

Measured 13 December 2026 on Apple M5, Chrome 159.0.8154.58, ANGLE Metal. The build before audio changes was `b6d17dc`. The entry script in the full-route audio benchmarks has SHA-256 `14c4b61393800a4f54ef47329a985108c9eff1e31d32efbcdc6e692ea5fc9a16`. These are normal-speed High runs at 1920 × 1080 with sound and music enabled, using the same fixed seed, mixed-camera [benchmark](../game/tests/benchmark.ts) and recorded inputs on both builds. Workload on the machine varied. The differences in frame timing do not establish that the audio made rendering faster.

| Route and build | fps | Frame ms, median / p95 / p99 / worst | Over 50 ms | Draws, median / peak | Peak triangles | Texture / tracked MiB |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Gutland · before | 58.4 | 16.7 / 16.8 / 33.4 / 66.7 | 1 | 123 / 174 | 1,082,790 | 120.1 / 141.8 |
| Gutland · audio | 60.0 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 123 / 174 | 1,082,790 | 120.1 / 141.8 |
| Line 10 · before | 58.5 | 16.7 / 16.8 / 33.3 / 133.4 | 5 | 177 / 242 | 1,401,660 | 189.8 / 303.2 |
| Line 10 · audio | 60.0 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 178 / 242 | 1,401,660 | 189.8 / 303.2 |
| Bangkok · before | 32.4 | 33.3 / 49.9 / 50.1 / 100.1 | 66 | 187 / 250 | 2,445,903 | 216.1 / 335.9 |
| Bangkok · audio | 60.0 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 187 / 250 | 2,445,911 | 216.1 / 335.9 |

Both Bangkok runs exceed the existing 1.5 million triangle limit. The earlier [Bangkok measurements](#main-game-bangkok) describe the passes. Harvest and Line 10 passed. The full recorded speedrun finished in 9:40.592.

After a Firefox focus-loss fix, the entry script has SHA-256 `1362ea8481827fb8758535ba81d9b6b1cba7c0bf539f42b3f0dfe80d5231e20f`. The start, handover and build figures below refer to that revision. The speedrun check with sound enabled recorded zero loader frames on both handovers and peak intervals of 16.8 ms and 33.4 ms.

The updated game contains 26,492,697 bytes of [audio files](../game/assets/audio/README.md), including 481,678 bytes in the start bank. The build check reports a separate compressed estimate of 26,359,485 bytes for audio. Before deferred Bangkok art and scripts, the rest totals 4,524,302 bytes including 710,289 bytes of JS. At 20 Mbit/s and 20 ms latency the cold start check reached movement in 2.28 s after transferring 3,866,079 bytes. The earlier build took 2.09 s and transferred 3,428,678 bytes.

The five mono banks and three stereo ambience loops occupy about 74.4 MiB of decoded PCM if all jobs have loaded at 48 kHz. This estimate uses sample counts and 32-bit samples. GPU counters exclude audio. Music streams separately. An instrumented Chrome test counted eight buffer decodes through the three jobs and six retries. The mixer closed its context and released both music sources at teardown. Physical phones and representative lower-end hardware remain untested.

## Main game Bangkok

The [Ducatij reference run](LEVEL-4.md) takes 22,019 ticks under rules 5. Use the same input trace at 1920 × 1080 on High. The production benchmark counts instanced geometry and every rendering pass. That includes the main view, linear depth prepass, wet road reflection, both façade views, the rider’s headlight, the rear camera in helmet view and post-processing. Camera changes in the mixed run occur at 24, 43, 59, 72, 100, 123, 137 and 156 seconds.

Measurements on 13 December 2026 used headless Chrome 159.0.8154.58 with ANGLE Metal on an Apple M5. Start from the built game and keep these runs separate.

```sh
bun run startup
bun run handover
bun run benchmark high bangkok
bun run benchmark high bangkok cab
```

The 13 December build is based on `b3e726a` plus the Level 4 work in this checkout, including the [sign and plate fix](LEVEL-4.md#checking-signs-in-motion). The [input trace](../game/src/bangkok/night-v5.json) has SHA-256 `1695ee73e9fa2a2c9969320ccbd8dde99cff47bd32fa1d98ce78ed42fe1bb20b`. The two normal-speed runs each averaged **60.0 fps** over 11,010 frames. Neither had an interval over 16.8 ms.

| Measure | Median | p95 | p99 | Peak |
| --- | ---: | ---: | ---: | ---: |
| Mixed interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Mixed draws | 187 | 225 | 237 | 250 |
| Mixed submitted triangles | 1,644,351 | 2,057,442 | 2,265,775 | 2,445,911 |
| Helmet interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Helmet draws | 193 | 233 | 241 | 254 |
| Helmet submitted triangles | 1,643,140 | 2,099,998 | 2,276,962 | 2,460,448 |

**Both separate benchmark commands fail the all-pass triangle check.** The 1.5 million triangle limit is unchanged. The largest submission in the mixed run was in the high camera section through Yaowarat. Keep the detailed close vehicles and illuminated interiors during development. The most useful future reduction would target geometry repeated in the reflection, light and depth views.

Replacing flat sign backings with fitted frames added 0.24 MiB of tracked resources and 4,656 triangles to the mixed peak, with the same draw counts. Both runs peaked at **216.14 MiB** of textures and **335.93 MiB** of tracked resources with the field loaded. The connected [handover check](../game/tests/handover.ts) measured **241.52 MiB** of textures and **453.01 MiB** tracked in the first helmet view with Luxembourg also resident. These are engine counters and exclude other browser and driver allocations.

The first version of the updated helmet run averaged 59.4 fps with three intervals above 50 ms, the longest at 100.1 ms. The current build keeps the full traffic meshes near the eye and uses [simplified meshes](../game/src/bangkok/vehicles.ts) for middle distance, shadows and wet-road reflections. The spray uses instanced quads and limits large areas of overlap at low speed. On the rider, grouping 57 primitives into three draws brought the 17.92 s close pass from 399 to 240 draws at that stage of the work. Across 14 matched frames at 1600 × 960 the largest normalized RMS image difference from the regrouping was 0.000189. That comparison covers the rider grouping alone.

The game prepares the street during Line 10. Neither of the two handover runs showed a loader frame. Both linked 32 programs during preparation at the first bus stop, eight during the switch to Bangkok and none on entering the helmet view. The first check after changing the shaders recorded one 200 ms interval at the cut to the motorcycle and one 66.7 ms interval on the first helmet view. The repeat peaked at 33.4 ms and 16.8 ms respectively. The cause of the one-off stalls is unconfirmed.

The production estimate is **9,303,625 bytes** overall including **765,827 bytes of JavaScript**. The six vehicle exports and thirteen maps account for 4,724,173 bytes, the deferred renderer for 63,147 bytes. The rest of the build is 4,516,305 bytes, including 702,680 bytes of scripts.

With an empty browser cache and an emulated 20 Mbit/s connection at 20 ms latency, the first response to throttle in the field took **2.043 s** and 3,428,678 transferred bytes. No Bangkok art was requested during that start.

The [Bangkok browser suite](../game/tests/bangkok-browser.ts) checks deferred requests, wheel contacts, axle assignment, a wheelie, a live keyboard run across the median and back at consecutive junctions, six restarts, saved games, photo export, controller and touch input, and teardown. The [speedrun suite](../game/tests/line-browser.ts) covers handovers and earlier saved runs. Physical phones and lower-end hardware remain unmeasured.

## Main game Line 10

### Golden hour lighting

On 15 December 2026, Chrome 159.0.8154.59 on Apple M5, ANGLE Metal and WebGL 2 played the [rules 3 route](../game/tests/bus-route.ts) from seed `4755544c414e442d57484541542d3031` for 27,437 ticks. The production build used `2ad069c` plus the lighting changes on `feat/luxembourg-lighting`. The High run used the 1920 × 1080 viewport and matching internal resolution, the [mixed camera cuts](../game/tests/benchmark.ts) and normal speed. It averaged **60.0 fps** over 13,720 frames, with no intervals over 50 ms.

| Measure | Median | p95 | p99 | Peak |
| --- | ---: | ---: | ---: | ---: |
| Frame interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Draw calls | 178 | 225 | 234 | 242 |
| Submitted triangles | 932,793 | 1,354,406 | 1,382,542 | 1,382,830 |

In matched 10× High resource checks before and after the lighting pass, median and peak draws stayed at 178 and 242 and peak triangle submissions stayed at 1,382,830. Peak tracked textures rose from 189.82 to 192.09 MiB and tracked GPU resources from 301.67 to 303.93 MiB. The [two volumes](../game/assets/README.md#luxembourg-and-fleet-317) add 198,128 compressed bytes to the deferred city load. The [browser test](../game/tests/line-browser.ts) checks that neither loads with the opening field.

The full-speed run used `city-DSec6F5Y.js` before the separate mirror warm-up change for devices without HDR. The [handover check](../game/tests/handover.ts) saw no loading frames or intervals over 50 ms at either transfer. The field-to-bus cut linked no programs. The Bangkok cut linked eight. After both transfers the engine tracked 243.79 MiB of textures and 427.25 MiB total. The [cold start](../game/tests/startup.ts) took 2.183 seconds with the cache disabled, a 20 Mbit/s connection and 20 ms latency on local preview. The initial transfer including audio was 3,867,045 bytes.

On Low, the 28,972-tick boulevard replay initially linked ten shader programs around the first cab switch. One accelerated run took 50.1 ms for a frame at 22.825 s. The [warm-up](../game/src/city/warm.ts) now prepares the linear output used by the sRGB mirrors alongside the directly tone-mapped view. Repeating `LONG=1 RATE=10 PROFILE=1 bun run benchmark low bus` recorded zero links during playback. A separate 10× run without profiling at 1333 × 750 internal resolution recorded 16.7 / 16.7 / 16.8 / 16.8 ms intervals, no frames over 50 ms, 140 median and 192 peak draws, 1,280,458 peak triangles and 214.83 MiB tracked. This exercises the reduced preset on the same M5. Physical phones and lower-end hardware remain untested.

The build including the mirror warm-up (`city-Chlj7Qi-.js`) totals 4,925,850 bytes including 715,649 bytes of scripts before Bangkok, excluding audio. Both remain within budget.

### Earlier Line 10 measurements

Measured 13 December 2026 in Chrome 159.0.8154.58 on Apple M5, ANGLE Metal, WebGL 2. Source base `7eb50dd` plus the uncommitted Level 3 changes. The production scripts have these SHA-256 digests.

| Bundle | SHA-256 |
| --- | --- |
| Entry | `4c5c8c9769d60cf494a7d6ab8c61e904d73a461210f524283c2d735efa2eda04` |
| Surfaces | `933899f3e7096b0c300e050c1fb4437f2894a8d990f7d1a5da4b29219c4377db` |
| City | `c2c260dc609d52dccdf7f71db0ac258d1ab130eca70c3c41361a1154795abfbc` |

Both final runs played the complete [Line 10 input trace](../game/src/city/line-10-v2.json) at normal speed and 1920 × 1080 on High. The [test driver](../game/tests/bus-route.ts) regenerates this trace and the test suite compares it with the built-in recording. Rules 2, seed `4755544c414e442d57484541542d3031`, four local splits at 757, 5,915, 16,176 and 27,437 ticks. The mixed drive starts on the directed replay and switches cameras at 22, 47, 63, 86, 109, 122, 151, 179, 191 and 205 seconds. The cab drive uses all three live mirrors. Both measured **60.0 fps**, 13,720 frames and zero intervals over 50 ms.

| Measure | Median | p95 | p99 | Peak |
| --- | ---: | ---: | ---: | ---: |
| Mixed interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Mixed draws | 178 | 225 | 234 | 242 |
| Mixed submitted triangles | 946,019 | 1,373,220 | 1,401,372 | 1,401,660 |
| Cab interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Cab draws | 193 | 216 | 220 | 222 |
| Cab submitted triangles | 1,182,490 | 1,373,220 | 1,401,372 | 1,401,660 |

Both peaked at **189.82 MiB** of textures and **303.24 MiB** of tracked GPU resources with the field resident. The counters include all passes. Browser and driver allocations outside the engine are unmeasured. The six warm restarts in the [browser suite](../game/tests/line-browser.ts) held steady at 317,972,684 tracked bytes.

The full build estimate was **4,498,280 bytes**, including 685,574 bytes of JavaScript. [Cold startup](../game/tests/startup.ts) took **1.982 s** to the first observed combine movement at 20 Mbit/s and 20 ms latency with cache disabled. Chrome had transferred 3,409,753 bytes by that point. These are local preview measurements.

### Handover and pacing

[Handover sampling](../game/tests/handover.ts) measured 210 frames while constructing the city. Street assembly reached its final signs after 1.18 s. The test fast-forwards the middle of the harvest, returns to real time one second before the cut and samples 188 frames across the change. It then samples 90 cab and 60 high frames. There were no loading frames, program links or intervals over 16.8 ms during the cut or either camera switch. The game [prepares the engine shader variants](../game/src/city/warm.ts) incrementally against the same directional lighting and view buffer layout as the field.

The computer was in active use. Some earlier runs included long frames. Treat these numbers as local observations. The original harvest replay averaged 55.9 fps with a 33.5 ms maximum in a separate run. Physical phones and representative lower-end hardware remain untested.

At 10× playback, the boulevard peaked at 261 draws and 1,384,382 triangles. Low at 1333 × 750 peaked at 193 draws, 1,316,564 triangles and 214.14 MiB tracked. These are resource checks. The separate accelerated profile recorded zero new links during playback and up to 368,490 triangles across the three mirrors.

Run these from `game/`. Keep GPU profiling, video capture, builds and pacing checks separate.

```sh
bun run verify
bun run startup
bun run handover
bun run benchmark high bus
bun run benchmark high bus cab
LONG=1 RATE=10 bun run benchmark high bus
RATE=10 bun run benchmark low bus
PROFILE=1 RATE=10 bun run benchmark high bus
```

## Main game harvest

### Sunrise renderer

Production JS SHA-256 `6dc0759f9dfcdbaab853ab29fdb4676c9fb92f02ad9c5b207495e6e3eb92e583`, measured on 12 December 2026 in Chrome 159 on Apple M5, ANGLE Metal, WebGL 2. Both runs use High at 1920 × 1080, the version 1 [recorded inputs](../game/tests/fixtures/harvest-v1.json) and normal speed. The mixed route uses the camera times below. The second keeps the cab and both live mirrors until the unloading shot. Each recorded **10,108 frames at 60.0 fps** with zero intervals over 50 ms.

| Route and measure | Median | p95 | p99 | Peak |
| --- | ---: | ---: | ---: | ---: |
| Mixed frame interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Mixed draws | 124 | 172 | 176 | 178 |
| Mixed submitted triangles | 882,918 | 1,048,188 | 1,072,860 | 1,092,238 |
| Cab frame interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Cab draws | 162 | 174 | 176 | 180 |
| Cab submitted triangles | 1,027,706 | 1,090,230 | 1,100,000 | 1,104,180 |

The [new renderer](VISUAL-PLAN.md#what-shipped-in-the-harvest-renderer) spends extra draws on lighting and distant scenery. Lower mirror geometry cut peak submissions on the mixed route by 21.3%. The current counter includes triangle strips and fans, including fullscreen passes. Both runs peaked at **120.11 MiB of tracked textures and 141.84 MiB of tracked resources**. Six retries held at 148,730,460 bytes. These are engine counters. Driver allocations, including multisample renderbuffers, can add memory beyond those counters.

Cold start with an empty cache, 20 Mbit/s and 20 ms latency took **2.010 seconds** to movement. Chrome transferred 3,326,352 bytes, including 608,605 bytes of compressed JS and 45,367 bytes of valley data. The build estimate was 3,267,714 bytes. The local preview omits internet and hosting variability.

The separate instrumented mixed drive recorded 829 non-disjoint GPU intervals. Median, p95, p99 and maximum were **13.41 / 35.92 / 44.23 / 51.06 ms**. There were 15 render passes at peak, no program links after warm-up and at most 226,904 triangles in the two mirrors together. Targets were 3072² for shadows, 256 × 160 for each mirror, 1920 × 1080 for the player, and 960 × 540 through 30 × 16 for the bloom chain. The six camera transitions occurred at 22.008, 58.008, 87.008, 119.008, 145.008 and 156.475 seconds.

Profiling ran at 59.11 fps. Its frame intervals were 16.7 / 16.8 / 33.3 / 33.4 ms, with 149 of the 150 intervals above 25 ms in the last cab and chase sections. GPU query time and displayed frame intervals measure different things. The profile shows limited margin under sustained load, despite the clean pacing runs.

I repeated seconds 134–160 in fresh browser sessions, switching from the cab to chase at 145 s. Without profiling the worst interval was 16.8 ms over 1,561 frames. With profiling one of 1,560 frames exceeded 25 ms. The 129 GPU intervals were 12.32 / 14.37 / 25.25 / 29.49 ms. The short check did not reproduce the longer slowdown. Its cause is still open.

Low at 10× playback peaked at 985,884 submitted triangles, 146 draws, 67.02 MiB of textures and 88.75 MiB tracked at 1333 × 750. This is a resource check on the M5. Touch and portrait/landscape were tested in Chrome emulation. Lower-end hardware and physical phones remain unmeasured.

Use the following commands in `game/`. Keep GPU profiling separate from pacing runs. The [profiler](../game/tests/profile.ts) samples every twelfth frame from prerender through frame end where the browser supports disjoint timer queries. It discards pending intervals on a disjoint event and omits outstanding queries at the finish. Target sizes and shader links cover the drive after menu warm-up.

```sh
bun run verify
bun run startup
bun run benchmark high
bun run benchmark high cab
PROFILE=1 bun run benchmark high
RATE=10 bun run benchmark low
CAPTURES=/tmp/harvest bun tests/look.ts
```

### Earlier detailed field

Measured on 12 December 2026 in headless Chrome 159.0.8154.58 with WebGL 2 through ANGLE Metal on Apple M5. This build includes four-wheel suspension, the sprung cab and driver, denser moving wheat, detailed timber and bark, and a compressed combine and truck. Base `06fe6e3`, production JS SHA-256 `4185e59b29bd45a1f67a74f2044160c44b13b898a2a580ec7c1c35e564785fab`. [The reference drive](../game/tests/fixtures/harvest-v1.json) uses rules 1, seed `4755544c414e442d57484541542d3031` and five passes. It hits 95% at 02:27.617, cuts 267,209 of 270,336 cells and finishes at 02:48.458.

The [benchmark](../game/tests/benchmark.ts) warms up in the menu for one second and plays recorded input through the live simulation. The chase camera switches to the cab at 22 s, high at 58 s, chase at 87 s, cab at 119 s and chase at 145 s. Unloading moves the camera to the trailer. The full-speed High run used a 1920 × 1080 viewport and matching internal resolution. It averaged 60.0 fps over 10,108 frames, with no intervals over 50 ms.

| Measure | Median | p95 | p99 | Peak |
| --- | ---: | ---: | ---: | ---: |
| Frame interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Draw calls | 109 | 158 | 161 | 163 |
| Submitted triangles | 843,510 | 1,344,738 | 1,371,638 | 1,387,968 |

The cab with both live mirrors was the busiest view. The engine tracked 119.86 MiB at peak, including 98.37 MiB of textures. Six restarts after the first complete replay held steady at 125,681,588 tracked bytes. This counts engine allocations and excludes the rest of the browser process. The triangle counter includes all indexed, array and instanced triangle passes together. It does not isolate the main camera.

Two additional geometry checks used accelerated replays on the M5. Keeping the cab and both mirrors active for the whole drive at 8× on High reached 1,399,910 triangles and 165 draw calls. Low at 10× and 1333 × 750 internal resolution reached 1,281,636 triangles and 145 draw calls. Use these as sampled resource checks. Timing claims come from full-speed playback. A lower-end laptop and real phone remain unmeasured.

The first version of the detailed terrain pushed the cab beyond 1.5 million triangles. Reducing grid density beyond the playable area, separating the town from the nearby farm, replacing nested bale cylinders with textured rolls, and using fewer vertices per distant clump brought the full drive under budget. All three cameras share a bounded sun shadow map. Both mirrors draw every frame in the cab.

An earlier build hit 33.3 ms on the first cab switch. The original loading frame skipped the grain tank in the mirrors. An instrumented replay caught a new WebGL program linking on the first cab switch. Both grain meshes now bypass visibility culling during the hidden loading frame. Repeating the instrumented run recorded no additional shader compilations or program links after the menu. The grass and soil textures add about 1.06 MB to the transfer. Ground vegetation is culled in 8 m tiles, with individual blades reserved for the near view. The suspension and terrain mesh share a metre grid on every preset. Harvest coverage retains its finer 12.5 cm grid.

The [startup check](../game/tests/startup.ts) took **1.936 s** from navigation to the first observed combine movement with a fresh profile and cache disabled. Local Vite preview was throttled to 20 Mbit/s with 20 ms latency. The page transferred **3,243,988 bytes**, including 571,908 bytes of compressed JS, 879,156 bytes of vehicle payloads and 1,590,382 bytes of field textures, plus the sky, HTML, CSS and transfer overhead. The shared build estimate was 3,185,781 bytes. This excludes public hosting and real network variability.

The [browser checks](../game/tests/browser.ts) measure pitch under acceleration and braking, settling, roll during a right turn and each hub's height above the soil. The [simulation checks](../game/tests/suspension.test.ts) test contact every tick of the recorded drive and clearance at 41 points across the knife. The largest absolute pitch, roll and spring deflection on that route were 3.34°, 2.73° and 0.131 m. These are bounds observed on this trace only.

To repeat, install dependencies in `game/` and run the following there.

```sh
bun run build
bun run startup
bun run benchmark high
RATE=8 bun run benchmark high cab
RATE=10 bun run benchmark low
```

## Reproduce the Gutland measurements

Run these commands from the repository root with Bun and Chrome installed. Choose one preset per run and avoid competing GPU workloads.

```sh
cd prototypes/countryside
bun install --frozen-lockfile
bun run build
bun run benchmark high
```

Substitute `medium` or `low` to compare presets. The [benchmark](../prototypes/countryside/tests/benchmark.ts) warms up for one second, then records one full loop. Frame intervals include display pacing. Memory covers engine-tracked allocations only. Measure cold startup separately against a production deployment with compression enabled.

For each comparison, record the revision, device and GPU, browser version, viewport, internal resolution, preset and route. Keep the same camera path and seed. Report frame intervals, counts above 50 ms, draw calls, submitted triangles and peak memory alongside any visible changes.
