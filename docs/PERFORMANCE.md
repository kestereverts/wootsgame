# Performance targets

The goal is to open a link, start harvesting within three seconds and finish the run without a loading screen. Steering should feel consistent even when a slower device drops visual detail.

These are working targets for the game. The [manual CI workflow](../.github/workflows/verify.yml) checks the main game and both prototypes. The default positive WebGPU test uses software rendering. Use a [hardware runner](DECISIONS.md#rendering-and-loading) for the full main game playthrough. Run benchmarks separately on comparable hardware.

The main game loads the field for the menu. **Start speedrun** prepares all three jobs, while practice loads the chosen job. Each prototype has its own build. The [build check](../tests/budget.ts) sums all files in each project's output, counting compressed formats at their real size and the gzip size of everything else. The main game reports MP3 and FLAC files in `audio/` separately and excludes them from its download caps. The JavaScript mixer counts towards the script limit. The main game checks the remaining files through Line 10 against 5,200,000 bytes with 750,000 bytes for scripts. Until 21 December the check gzipped `.gz` files again. It read about 115 kB low for each half of the download and moved with the Bun version. The limits rose by 200 kB when that was corrected. The downloads did not grow. Only the dynamically imported Bangkok renderer and its named art exports get separate build allowances of 85,000 and 5,200,000 bytes. The renderer allowance includes the shared material and camera work for the revised Ducatij. The browser test checks that the six vehicle exports, crossing model, street kit and fourteen Bangkok maps all stay out of the field download. The checker still prints the total across all levels including audio. Each prototype keeps the 750,000 byte script cap and the 5,200,000 byte cap on its entire output. Measure actual transfers and cold startup separately.

## What the player should experience

| Measure | Target | How to check it |
| --- | --- | --- |
| Cold start | ≤ 3 seconds at 20 Mbit/s | Measure from navigation until the first input produces a visible response in the combine. Start with an empty cache. |
| Desktop | 60 fps at 1920 × 1080 on High | Aim for 16.7 ms per frame. Record the median, p95, p99 and worst frame interval over the whole run. |
| Lower-end hardware | At least 30 fps on a reduced preset | Aim for 33.3 ms per frame. Test on a laptop with integrated graphics. |
| Vehicle simulation | Fixed 120 Hz | Replay the same steering and braking inputs at 30 and 60 fps. Compare the path, stopping distance and split times. |
| Handovers | Zero loading screens | Keep the clock running. Check each vehicle change for stalled input, missing scenery and shader compilation hitches. |

Report intervals over 50 ms separately. A good average can hide a hitch just as the player turns into the bakery yard. Use Apple M5 with Chrome for the 1080p High reference and Intel UHD 770 with Windows Firefox for Low. The latter is a desktop integrated GPU. Battery-powered laptops and phones still need their own measurements.

## Low on integrated graphics

Budget one frame at 30 fps as **33.3 ms**. Aim to finish the GPU work within **25 ms** in demanding views. This leaves roughly one quarter of the interval for variation, other GPU clients and presentation. CPU submission and GPU execution overlap. Check the delivered frame rate separately. Faster devices can render above 30 fps.

| Check | Budget | Measurement |
| --- | --- | --- |
| Bangkok GPU work | ≤ 25 ms median at **each** fixed view | Use WebGPU timestamps from the first to last pass of the same submitted frame. Check the chase and helmet views at the first train and include the third train at 2:23. |
| Live pace | ≥ 30 fps per job, p95 ≤ 33.5 ms on a 60 Hz display | Drive the first speedrun with sound. Record p50, p95, p99, worst, and every interval over 50 ms. Check the first seconds of each job, both handovers and each train separately. |
| Stalls | Fewer than three intervals over 50 ms within any second | Flag clusters even when the average passes. Revisit single event-linked stalls at the same tick in a second run. Keep cold and warm runs separate. Report isolated outliers on shared hardware. |
| Scene | ≤ 737,280 pixels, one sample per pixel | Verify actual attachment sizes after startup, resize, quality changes and recovery. Keep the HUD at display resolution. |
| Reflection mipmaps | Zero new bind groups per frame for unchanged targets after warm-up | Check every preset. Resizing, replacing a device or changing the filter can require new bindings. |
| Gameplay | Identical commands, results, traffic and collision timing | Compare the same replay at 120 simulation ticks per second. Inspect headlamps, brake lamps, lane gaps, signals, the moving barrier and road reflections in motion. |

These are hardware targets. The software adapter checks correctness only. Keep the existing download, geometry, draw, memory and handover limits for all presets. Keep Medium and High at 1.8 and 2.7 million pixels respectively with four samples on the HDR scene.

### Why this budget

On 17 December 2026, Firefox 162 on Windows rendered the original Low preset on Intel UHD 770 at 1304 × 766 in a 1472 × 865 viewport. The 10 s chase view took 34.8 ms after warm-up. At 36 s it took 61.9 ms, including 56.6 ms for the main pass. The third train took 54.6 ms. These are medians of 15 GPU timestamp samples per pose on the built-in Bangkok ride.

At 36 s, hiding rain and spray saved 0.4 ms. Hiding the train bodies and glass saved 4.3 ms. Hiding nearby traffic saved 23.2 ms. Skipping the per-pixel vehicle light loop saved 18.3 ms and dropping 4× MSAA saved 12.5 ms. The savings overlap. These isolation tests kept the simulation running with the same traffic.

The prototype kept the vehicles visible, simplified their lighting, used the existing middle-distance meshes beyond 7 m and disabled MSAA. At the original size it took 29.8 ms at the first train. At 1121 × 659 it took 24.0 ms there and 23.0 ms at the third. This sets the initial pixel ceiling. Cutting resolution alone to 939 × 551 still took 39.7 ms at the first train.

### Repeating the checks

Build in `game/` and use the following checks separately. The automated browser runner uses Chrome. Record the browser, GPU, refresh rate, viewport and actual scene size alongside each result. On hybrid systems confirm the GPU used by the browser process in the operating system.

```sh
bun run build
bun run headroom low --gpu-budget
WEBGPU_HARDWARE=1 bun run benchmark low --check-pace
WEBGPU_HARDWARE=1 bun run benchmark low bus --check-pace
WEBGPU_HARDWARE=1 bun run benchmark low bangkok --check-pace
WEBGPU_HARDWARE=1 bun run handover low --check-pace
```

The [fixed views](../game/tests/headroom.ts) use the built-in Bangkok ride. At each pose discard five renders, then measure 15 frames in three batches. Match asynchronous timestamps by render version. Missing samples, a smaller viewport that bypasses the intended cost, or one over-budget median fail the check. Without `--gpu-budget` the same command measures CPU submission through GPU completion. Firefox can batch completion notifications, so do not substitute that measurement for GPU timestamps.

The [triangle counter](../game/tests/triangle-counter.ts) records direct draws and copies indirect draw arguments after the render pass, before a later camera can reuse the slots. It reads those copies after the run. The game itself never needs the CPU to read the wheat counts. Line 10 and Bangkok benchmarks use the current practice routes. Append `--legacy` for comparisons with the original Line 10 and Bangkok recordings.

The short handover test measures at least 480 frames of each background load. If the driver spaces out pipeline creation, the test continues at normal speed until the warm-up targets are released. It fails if the next scene has not finished preparing by one second before its handover. This keeps the test from skipping the time reserved for compilation.

The [pace check](../game/tests/benchmark.ts) requires hardware, normal speed and profiling off. Run on a quiet machine. Keep faster replays for resource checks. The [handover check](../game/tests/handover.ts) covers background compilation and overlap. Its optional pace check looks for clustered stalls in the measured sections. Also drive a cold **Start speedrun** with sound and shader disk cache disabled, using the [first-run procedure](#speedrun-background-loading).

Run `WEBGPU_HARDWARE=1 bun tests/first-speedrun.ts` to check a fresh Chrome profile with the shader disk cache disabled. The test selects **Start speedrun**, measures preparation, checks that the field opens at zero and sends keyboard transitions with sound on. Use `--opening` for a 38-second check of the first drive. The route test compares the stored run against the reference commands and finish. It runs the first 22 seconds of the field and bus, the first 50 seconds of the bike and the end of each leg at normal speed. It accelerates the remaining stretches tenfold and excludes them from the interval report. Set `FULL=1` to drive the entire run at normal speed.

### Low rendering and pacing

The [canvas](../game/src/graphics.ts) is single-sampled. On Medium and High, the [HDR scene](../game/src/world/exposure.ts) still uses 4× MSAA before the final fullscreen pass. [Background warm-up](../game/src/city/warm.ts) matches the sample count of the actual scene. Switching presets changes the existing materials, meshes and targets without restarting the run.

On Low, [traffic](../game/src/bangkok/traffic.ts) samples the existing light volume and retains the headlamp, streetlamp highlights and angle-dependent reflections. Only the nearest 7 m use the full vehicle meshes. The [street](../game/src/bangkok/light.ts) uses the same volume for indirect light and takes one sample along the viewing ray for mist. Storefront captures shrink from 672 × 224 to 384 × 128. Signal timing, rain, spray and the live wet road stay in place.

In the Windows test, Firefox sometimes delivered a 4 ms animation callback immediately after a 33 ms frame. More GPU submissions during these bursts made the intervals uneven. The [Low frame loop](../game/src/world/cadence.ts) looks for at least three gaps below 11 ms and three above 24 ms within half a second. It then waits for a callback at least 15 ms after the last accepted one. PlayCanvas receives the entire elapsed interval and the simulation still steps at 120 Hz. Six seconds without repeated late frames releases the guard. Pausing or leaving Low clears it immediately. Steady 60, 120 and 240 Hz streams pass through unchanged.

### Intel UHD 770 reference · 17 December 2026

The Windows runs used Firefox 162.0.1 in a fresh profile with the low-power adapter requested. Windows process counters confirmed game allocations on Intel in a dual-GPU desktop. The test harness kept the game active when the automated window lacked keyboard focus. Fixed views used manual renders. The live test used normal animation callbacks and keyboard events at the [recorded command ticks](../game/tests/bangkok-route.ts), with audio off.

| Bangkok pose | Original Low, 1304 × 766 | New Low, 1120 × 658 | GPU budget |
| --- | ---: | ---: | ---: |
| Open road, 0:10 | 34.84 ms | 17.49 ms | 25 ms |
| First train, 0:36 | 61.94 ms | 18.48 ms | 25 ms |
| First train, helmet | — | 17.53 ms | 25 ms |
| Third train, 2:23 | 54.60 ms | 17.89 ms | 25 ms |

All nine fixed views on the final build and an extra close pass at 0:18 were within budget. The highest median was 19.86 ms at that close pass. The windowed live ride used a 1119 × 658 canvas. It completed all 22,019 ticks in 3:03.492 with 110 close passes and zero impacts. With binding reuse, **10,110 game intervals averaged 55.2 fps**. Median, p95, p99 and maximum were 16.66, 25.00, 29.18 and 50.00 ms. No game interval exceeded 50 ms. A separate wall-clock trace between update calls recorded two gaps over 50 ms, peaking at 52 ms. Neither trace measures physical display scanout.

### Native memory outside the engine counters

Track the GPU process's private bytes and committed GPU memory during a complete ride, including the first and last minute. Compare with the whole adapter before interpreting per-process shared memory. On this desktop the latter exceeded the entire adapter's reported usage. Investigate sustained growth even if the engine fits the resource limits.

PlayCanvas tracked about 273 MiB throughout the Intel ride. Before the fix, Firefox's GPU process reached about 7 GiB of private memory. A 320-frame control created 7,764 bind groups and added 481 MiB of committed GPU memory. Suppressing texture and buffer uploads did not stop the growth. Reusing the mip views and groups reduced a 320-frame sample to 120 groups across the renderer with no increase in committed GPU memory. In the revised full ride, 28 samples six seconds apart measured 1,552–1,724 MiB private and 1,107–1,232 MiB committed. Those process figures include browser overhead and are specific to this machine.

The [engine patch](../game/patches/playcanvas@2.24.4.patch) retains mip views and bind groups by native texture, pipeline, sampler, array layer and mip level. It still draws every level. The [crossing test](../game/tests/bangkok-browser.ts) checks reuse after switching High → Medium → Low → High on the same queued traffic. The [device recovery suite](../game/tests/webgpu-browser.ts) exercises replacement of the underlying resources.

### Chrome controls · Apple M5

Separate normal-speed Low replays with camera switches on 17 December used a 1920 × 1080 viewport and a 1144 × 643 scene. These measurements cover the revised renderer and mip binding cache. The connected run below also exercises the later changes to work scheduling.

| Job | FPS | Frame ms, median / p95 / p99 / worst | Over 50 ms | Draws, median / peak | Peak triangles | MiB, textures / tracked |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Harvest | 59.97 | 16.7 / 16.7 / 16.8 / 83.3 | 1 | 97 / 144 | 975,156 | 67.0 / 89.3 |
| Line 10 | 59.99 | 16.7 / 16.7 / 16.8 / 49.9 | 0 | 140 / 194 | 1,297,728 | 83.0 / 195.8 |
| Bangkok | 60.00 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 111 / 155 | 741,414 | 170.2 / 273.0 |

All three met the pacing and resource budgets. The harvest outlier occurred about 120.4 seconds into the run. The separate handover check, including overlapping scenes, peaked at 178.1 MiB of textures and 370.8 MiB tracked on Low, and 235.2 and 428.4 MiB on High.

Ten matched Bangkok captures at 1120 × 630 on each of Medium and High were pixel-identical to both baseline captures. Low deliberately changes sampled lighting and edges. The motion check covered the pass through traffic, the first train in chase and helmet views, and the third crossing.

The final compressed build estimate was 4,700,972 bytes before Bangkok, including 490,610 bytes of JavaScript. The deferred renderer used 74,907 of 75,000 bytes and its art used 4,990,217 of 5,000,000 bytes. Both fit with little margin. The separate audio allowance is unchanged.

## Resource budgets

| Resource | Working target | Scope |
| --- | ---: | --- |
| Initial download | ≤ 5.2 MB | Compressed resources fetched before the player can drive, excluding main game audio. Include audio when measuring actual transfer and start time. |
| Initial JavaScript | ≤ 750 kB | Sum of compressed startup scripts, included in the 5.2 MB |
| Full run | 50–100 MB | Provisional allowance for progressively loaded assets across all levels |
| Internal rendering resolution | ≤ 2.7 megapixels on High | 3D scene, independent of the display's native resolution |
| Main scene | ~1 million triangles | Typical camera view, before extra passes |
| All rendering passes | ≤ 1.5 million triangles per frame | Count every instance, shadow cascade, mirror and extra camera |
| Draw calls | ≤ 200 typical, ≤ 300 peak | Across all passes in a frame |
| Resident textures | ≤ 256 MiB | Include mipmaps and render textures |
| Total GPU resources | ≤ 512 MiB | Includes the texture budget, geometry and other GPU buffers |

Use decimal kB and MB for downloads and binary MiB for memory. Gutland's full tour fails above 200 median draws, 300 peak draws, 1.5 million peak submitted triangles, 256 MiB of tracked textures or 512 MiB of tracked resources. Its frame-time warning flags p95 above 16.7 ms or any interval above 50 ms for review on matching hardware. The memory allowances are provisional.

At 20 Mbit/s, 5 MB takes two seconds to transfer under ideal conditions. That leaves little room for connection setup, decoding, scene generation and the first rendered frame. Load the field and combine first. Load the waiting trailer with the field. Measure the preparation delay separately from the time to reach the menu. Use `bun run startup --practice` to measure a field-only start. Check memory while both sides of each handover are resident.

The main game keeps the original canvases for the wheat and the two cities’ signs. Only the active scene needs its full-size GPU copies and daylight shadow map. The [handover check](../game/tests/handover.ts) tracks peak texture and total GPU memory on every rendered frame through both switches. The [practice check](../game/tests/loading-browser.ts) delays one texture, switches jobs in both orders at a 2560 × 1440 viewport and checks that revisiting each scene restores its artwork and mipmaps within budget.

## Integrated speedrun rules 16 · 19 December 2026

Hardware WebGPU on Apple M5, Chrome 159.0.8154.110, 1920 × 1080 High. The [current trace](../game/tests/bangkok-route.ts) covers the standard seed, harvest 13, bus 15 and bike 14. It finishes at 72,510 ticks (10:04.250) with 88 close passes and zero impacts. The older built-in tours still use their original rules.

### Geometry and memory

These are accelerated resource samples (`RATE=10`) across the integration checkpoints. The ranges include the shadow, reflection and mirror passes. The two fixed-camera runs in Gutland and Bangkok keep the cab or helmet active. The boulevard run uses `LONG=1`. Playback rate, camera timing and concurrent GPU use affect which frames are sampled. Use the live run below for pacing.

| Job and view | Frames | Draws median / peak | Peak triangles | MiB textures / tracked |
| --- | ---: | ---: | ---: | ---: |
| Gutland, mixed | 1,031 | 136 / 199 | 1,027,944 | 121.1 / 146.1 |
| Gutland, cab | 1,033 | 173 / 199 | 1,064,686 | 121.1 / 146.2 |
| Line 10, mixed | 1,454 | 191 / 251 | 1,352,923 | 143.9 / 297.5 |
| Line 10, cab | 1,380 | 195 / 214 | 1,352,923 | 143.9 / 298.5 |
| Line 10, boulevard | 1,457 | 181 / 259 | 1,323,693 | 143.9 / 298.4 |
| Bangkok, mixed | 1,105 | 187 / 243 | 1,225,856 | 209.1 / 314.3 |
| Bangkok, helmet | 1,135 | 194 / 250 | 1,192,352 | 209.1 / 314.4 |

Before the [visibility changes](../game/src/city/visible.ts), the same Line 10 mixed route reached 1,830,008 triangles, 223 median draws and 300 at peak. Per-camera index ranges, grouping masonry and sharing shadow submissions reduced peak triangles by 26%. The extra buffers increased tracked memory by about 30 MiB. The pass-by-pass comparison matched all 2,488,320 pixels in 60 mirror captures. Across 40 sampled views, 4,594 of 36,864,000 displayed pixels differed, mostly along antialiased edges.

During development, the first accelerated field pass had a 233.4 ms outlier. The first legacy Line 10 cab switch reached 250 ms. After [preparing the lit cab](../game/src/city/warm.ts) during practice loading, the first switch needed no new render pipelines on any preset. An accelerated boulevard pass on the shared machine had one 50.1 ms frame. The Low Bangkok timestamp check on this M5 reached a highest median of 5.37 ms across nine fixed views. Windows integrated graphics and physical phones need separate measurements.

### Cold speedrun and background loading

The production [keyboard test](../game/tests/first-speedrun.ts) used a fresh Chrome profile, High at 1920 × 1080, the shader disk cache disabled, and default sound and music. The 1,289 changes, stop and district splits and finish in the saved run matched the trace. There were no loading frames. The table excludes accelerated sections. Each transfer covers one second either side of the change. The job rows include the remaining normal-speed frames at the start and end of that job.

| Interval | Frames | Median / p95 / p99 / worst, ms |
| --- | ---: | --- |
| Gutland | 1,499 | 16.7 / 16.7 / 16.8 / 16.8 |
| Combine to bus | 120 | 16.7 / 16.8 / 16.8 / 33.3 |
| Line 10 | 1,431 | 16.7 / 16.8 / 16.8 / 33.2 |
| Bus to bike | 120 | 16.7 / 16.7 / 16.8 / 16.8 |
| Bangkok | 3,158 | 16.7 / 16.7 / 16.8 / 33.4 |

One separate replay check saw 83.4 and 100.1 ms frames during Bangkok preparation at 02:57.308 and 02:57.525. Neither frame requested a synchronous render pipeline. They did not recur on the repeat or in the live test. The [cancelled-load check](../game/tests/loading-browser.ts) holds back a Line 10 texture, cancels practice, starts harvesting and then releases the texture. Before the fix 12 requests ran together. The revised path prepared 88 pipelines with one request per frame at most, one in flight and zero blocking calls. Overlapping practice loads at 2560 × 1440 peaked at 251.85 MiB of textures and 485.77 MiB of tracked resources.

The first shortened Low test skipped ahead after just 40 of 80 city requests. That forced 19 shadow pipelines to compile at the cut. The [updated check](../game/tests/handover.ts) only skips after the background queue drains. In a separate check, holding the first request for 4.8 s kept the test measuring for 133 extra frames and captured the remaining 79 requests. Normal High and Low checks prepared 152 and 128 background render pipelines respectively, plus four compute pipelines each. Both had zero blocking warm-up calls, zero new city shadow pipelines, no loading screens and no intervals over 50 ms.

### Delivery

The production build at `dac81d8` responded to throttle in 2.095 s after navigation with an empty cache, 20 Mbit/s and 20 ms latency. It transferred 3,658,612 bytes by that point, including audio. The build estimate includes 4,937,304 bytes before Bangkok (595,554 bytes of JavaScript), 77,035 bytes of deferred renderer, 4,999,072 bytes of deferred art and 27,164,279 bytes of separate audio. The renderer is the only revised cap, from 75,000 to 85,000 bytes. The art has 928 bytes left. The estimate counts the record worker even though the game loads it on demand.

### Personal bests

Opening 11 saved runs after a reload blocked the main thread for 3.07–3.39 s. The [record worker](../game/src/record-worker.ts) now runs the same validator on demand. The menu click took 1.1–3.3 ms in two repeat measurements. All 11 rows were ready after 3.52–4.32 s, with no animation interval above 18 ms. Each result becomes available as it passes validation. A host without workers checks one record per frame. A long individual run can still stall that fallback.

## Why these numbers

In a local replay of [Slopwater](https://games.tslop.org/slopwater/) on the M5, the underwater sequence sustained about 60 fps at 1080p with roughly 1.22 million triangles and 158 draw calls per frame at the median. On a simulated 4K display the [published build](https://games.tslop.org/slopwater/assets/index-DuBhJ3t9.js) rendered at 2191 × 1232 internally. That informed our choice to spend more of the frame on scene detail and cap the number of pixels shaded.

The [Gutland presets](../prototypes/countryside/src/land.ts) use ceilings of 1.0, 1.8 and 2.7 MP on Low, Medium and High.

## Local lighting and atmosphere

Measured on 18 December 2026 in Chrome 159.0.8154.110 on Apple M5, relative to `56dd986`. The updated production build contains `bangkok-DcX_TYGX.js`. The [two lighting bakes](../game/assets/README.md#luxembourg-and-fleet-317) grew by 169,043 compressed bytes together. They load with the bus. The build check measured 4,873,894 of 5,000,000 bytes before Bangkok, including 496,350 of 750,000 script bytes. Bangkok used 74,876 of 75,000 renderer bytes and 4,990,217 of 5,000,000 art bytes. Audio is separate.

**Cold startup.** At 20 Mbit/s and 20 ms latency, `bun run startup` recorded 3,699,147 bytes and a visible throttle response after 2.146 seconds. The [handover check](../game/tests/handover.ts) prepared 149 render pipelines on High and 125 on Low, plus four compute pipelines on each. Both had at most one request in flight, zero blocking warm-up requests, zero failures and no loading frames. High peaked at 238.1 MiB of textures and 431.0 MiB tracked overall during overlapping scene residency.

**Normal-speed replays.** From `game/` run `bun run benchmark high`, then repeat with `bus` and `bangkok` as the last argument. Every frame used the full 1920 × 1080 scene. These separate camera tours count every instance, mirror and extra pass. The only frames over 25 ms were at 22.058 s in the combine cab and 79.458 s in Bangkok chase view.

| Job | Frames | Median / p95 / p99 / worst, ms | Draws, median / peak | Triangles, median / peak | MiB, textures / tracked |
| --- | ---: | --- | ---: | ---: | ---: |
| Harvest | 10,107 | 16.7 / 16.7 / 16.8 / 33.3 | 123 / 174 | 868,512 / 1,081,528 | 120.1 / 142.6 |
| Line 10 | 13,720 | 16.7 / 16.7 / 16.8 / 16.8 | 178 / 242 | 932,793 / 1,382,830 | 143.0 / 255.8 |
| Bangkok | 11,009 | 16.7 / 16.8 / 16.8 / 33.4 | 187 / 253 | 889,010 / 1,450,092 | 208.1 / 310.8 |

A separate `RATE=8` comparison against the same three routes on `56dd986` gave matching peak draws and triangles for each job. The accelerated samples missed the full-speed Bangkok peak by 3,962 triangles. The street and cabin light textures increased Line 10's peak from 140.1 to 143.0 MiB.

**First speedrun.** A fresh Chrome profile at 1920 × 1080 on High with `--disable-gpu-shader-disk-cache`, sound and music enabled took the live keyboard route from **Start speedrun**. The test dispatched key changes at the ticks in [the reference run](../game/tests/bangkok-route.ts) and compared the saved commands, stops, districts and finish. The 09:40.592 result matched, with 110 close passes and no impacts or loading frames. One of 34,836 frame intervals exceeded 25 ms and none exceeded 50 ms.

| Interval | Frames | Median / p95 / p99 / worst, ms |
| --- | ---: | --- |
| First 14 s in the field | 840 | 16.7 / 16.7 / 16.8 / 16.8 |
| Getting on the bus, ±1 s | 119 | 16.7 / 16.7 / 16.8 / 16.8 |
| Bus seconds 1–18, including Bangkok preparation | 1,019 | 16.7 / 16.8 / 16.8 / 33.4 |
| Switching to the bike, ±1 s | 119 | 16.7 / 16.8 / 16.8 / 16.8 |
| Bike seconds 1–12 | 660 | 16.7 / 16.7 / 16.8 / 16.8 |
| First crossing, bike seconds 28–42 | 840 | 16.7 / 16.7 / 16.8 / 16.8 |

The 33.4 ms frame at 02:52.625 fell just after the scheduled start of Bangkok preparation. No new pipeline was requested that frame. A separate cold run before the last refinements recorded four intervals of 33.3 ms, none in the bus opening. These observations do not establish a cause.

**Bangkok headroom.** Four [fixed-view runs](../game/tests/headroom.ts) at 1080p High in original, updated, updated, original order had worst pose medians of 9.21, 9.41, 9.89 and 11.70 ms. The two middle runs were slowest at the third train. A separate earlier run of the updated build reached 14.05 ms at the first train. Variation on this shared machine is larger than the first pair’s difference. These batch timings include queue completion and exclude presentation, controls and sound.

**Bangkok Practice.** A separate High launch on an intermediate build recorded one 83.4 ms frame in the first seven seconds. No pipeline was pending at the start or created late. Repeating the same immediate-throttle test twice per build in original, updated, updated, original order gave four maxima of 16.8 ms. The cause of the isolated peak remains unknown.

## Dreamlike realism baseline

Use the [Dreamlike benchmark](../prototypes/countryside/README.md#dreamlike-benchmark) as the current scenery reference. Both runs below used the 80-second High tour in headless Chrome 159 on Apple M5 at 1920 × 1080 on 12 December 2026. Each averaged **60.0 fps** across 4,801 frames, with no intervals over 50 ms.

| Gutland build | p95 frame interval | Peak draws | Peak submitted triangles | Peak tracked memory |
| --- | ---: | ---: | ---: | ---: |
| Dreamlike realism | 16.8 ms | 139 | 1,450,760 | 40.9 MiB |
| [Original build](../prototypes/countryside/README.md#first-benchmark) | 16.7 ms | 130 | 1,497,932 | 32.4 MiB |

The prototype keeps both looks loaded for quick comparisons. Use **V** to compare the same view in motion. Switching to Original in the current build still retains the new assets, so use the earlier measurement for the original memory footprint.

## Bangkok rain in motion

The [rain pass](../game/src/bangkok/rain.ts) still uses one instanced draw with up to 14,500 drops. High assigns 3,600 of those instances to impacts on a 60 × 60 grid. Each impact shares its location and timing with the road. Medium and Low select a spread of the same cells. The renderer reuses the dipped beam’s shadow map and the existing light volume. It adds no render target or compute pass. The previous camera pose, velocity and rotation use reusable storage.

The [build step](../game/compact-wgsl.ts) shortens local WGSL names inside the Bangkok renderer. It leaves the source shaders readable, skips PlayCanvas binding names and runs only during production builds. To isolate the change, rebuilding `8b797d8` with the compacting step produced byte-identical screenshots at 18 camera poses. At `39aa36c`, the deferred renderer measured 74,680 compressed bytes against the 75,000-byte limit. Artwork and audio downloads were unchanged.

The [camera tests](../game/tests/rain.test.ts) exercise translation and rotation at 30, 60 and 120 fps, cuts, resets, fast turns and repeated frozen frames. The [browser checks](../game/tests/lighting-browser.ts) compare pictures with the sky rain hidden and visible. They verify warm and cool highlights, exact restoration of the frozen image and reduced rain beneath the expressway.

### Initial rain build

Before the sharpness fix on the M5, cold Chrome Practice → Bangkok → Play with sound on High covered 49 seconds of live keyboard input. Both the previous and initial rain builds started at 2090 × 1291. Across 600 frames between 32 and 42 seconds the median, p95, p99 and maximum intervals were 16.7, 16.7, 16.8 and 16.8 ms in each build. Adaptive resolution reached 1567 pixels wide with the new rain and 1828 in the earlier run. These are individual runs on a shared machine.

Repeating Practice on the development server with `?timings=1` gave 583 frames over that crossing window. Seventeen exceeded 25 ms, with a maximum of 33.4 ms. The internal width dropped to 1045 pixels. The run did not isolate the effect of diagnostics or other load on the Mac.

A separate cold production Start speedrun with sound reproduced every keyboard command change and the 9:40.592 finish. The openings, both handovers and the first 50 seconds of Bangkok ran at normal speed. The test accelerated other stretches. Both handovers peaked at 16.8 ms and the loading screen never appeared.

Three short handover replays each prepared 178 render pipelines and four compute pipelines asynchronously with no failures or loading frames. One replay had an 83.4 ms interval after the bike handover. The second had a cluster up to 100 ms while Bangkok loaded during the bus leg. A third run with long animation frame tracing peaked at 33.3 ms during that load but recorded 283.4 ms in the opening field before background compilation began. The stalls did not consistently follow the same event. Their cause remains unresolved.

The accelerated resource check (`PROFILE=1 RATE=8 bun run benchmark high bangkok`) sampled 1,370 frames at 1920 × 1080 across the route. Median and peak draw counts were 173 and 232. The peak triangle count was 1,398,169. PlayCanvas tracked up to 303.1 MiB overall and 207.6 MiB of textures. Use the live runs above for frame pacing.

## Bangkok rendering headroom

The rain build could look blocky even at 60 fps. In a 1512 × 934 Chrome viewport at device scale 2, the game could reduce its 2090 × 1291 scene to 1045 × 645 and keep it there after the expensive view had passed. A repeatable [practice test](../game/tests/practice-browser.ts) feeds the same series of late frames to the live renderer and checks the actual render target, recovery and photo mode.

Most street surfaces are opaque. The old traffic shader discarded fragments nearer than the camera's near plane, and every building ran a shader with a branch for cutting out leaves. Removing the redundant traffic test and giving the planted median its own shader lets the GPU reject hidden surfaces earlier. The [browser test](../game/tests/lighting-browser.ts) checks both the forward and depth shaders after preprocessing. The rain still uses the same number of falling drops. The tyre mist uses 3,525 wisps instead of 7,050 on High. After fading against scene depth, each wisp uses the combined opacity of two layers. Fog, ambient occlusion and the already blurred road reflection use smaller targets. Surface maps use 4× anisotropic filtering. The main view keeps 4× MSAA.

### Measuring spare rendering time

Build the game, then run `bun run headroom high` in `game/`. Change the preset to `medium` or `low` to check a slower device. The [test](../game/tests/headroom.ts) freezes the same camera and simulation tick, checks the render size, then times eight renders through GPU completion per batch. It discards two warm-up batches and reports the median of nine. This includes CPU submission. It excludes driving, audio and presentation. A positive margin against 16.67 ms gives room for that work. Always run the live test as well.

On 16 December 2026 Chrome 159 used hardware WebGPU on both Macs. These are the slowest of the nine pose medians in milliseconds with a 1920 × 1080 viewport. Both High builds used the cinematic rain. The old build still had the shared cutout shader and original effect settings.

| Device | High before | High after | Medium after | Low after |
| --- | ---: | ---: | ---: | ---: |
| M5, 10 GPU cores | 13.63 | 9.13 | 7.39 | 5.64 |
| M1 Pro, 14 GPU cores | 22.24 | 15.01 | 12.75 | 7.75 |

On the M5, running the optimized High build, the previous build and the optimized build again gave 8.97, 13.63 and 9.13 ms. The table uses the slower optimized run. In this series the most demanding High view on each Mac was the third crossing at 2:23. High rendered at 1920 × 1080, Medium at 1788 × 1006 and Low at 1333 × 750. The M1 Pro has a smaller margin on High. These machines do not establish performance on entry-level integrated GPUs.

Rendering five or ten percent below budget leaves little room for competing applications. In another M5 session on this shared machine, High took 13.99 ms, Medium 14.93 ms and Low 6.70 ms in their slowest sampled views. At the larger 2090 × 1291 size, the slowest High pose on the M5 took 14.08 ms in one session and 20.10 ms in another. The M1 Pro took 17.81 ms. Those larger views can still trigger the resolution controller. Medium gives the M1 Pro more margin. Low is the lightest preset on both machines.

### Live Bangkok route

In separate fresh Chrome profiles with the shader disk cache disabled, **Practice → Bangkok → Play** ran with sound and keyboard commands at normal speed on High. Both Macs matched all 22,019 simulation ticks, 110 close passes and zero impacts. Both completed the 3:03.492 ride with 11,010 measured frame intervals and none above 25 ms. The times below come from the browser frame clock. The M1 Pro returned implausible GPU timestamps late in the ride, so those timestamps are excluded from this comparison.

| Device | Median / p95 / p99 / max interval (ms) | Frames at 2090 × 1291 | Frames at 1881 × 1161 |
| --- | --- | ---: | ---: |
| M5 | 16.7 / 16.7 / 16.8 / 16.8 | 11,010 | 0 |
| M1 Pro | 16.7 / 16.8 / 16.8 / 16.8 | 8,887 | 2,123 |

These full runs preceded the last tyre mist opacity adjustment. A separate M5 dev-server check with `?timings=1` kept the full scene for all 3,301 measured intervals in the opening 55 seconds. At the old and new minimum settings the same 2090 × 1291 canvas used 1045 × 645 and 1672 × 1032 respectively.

Repeating the complete ride on the final M1 Pro build without timestamp queries gave 8,523 frames at full resolution and 2,487 frames at 90%. The controller stepped down at 0:34.475, 1:28.508 and 2:21.608 and returned to full resolution after each crossing. The maximum measured interval was 16.8 ms.

### Comparing local runs

Plain `bun run dev` resolves PlayCanvas to its debug build. A full M5 run on that server held 60 fps through the first train but recorded five intervals over 50 ms around 0:53, peaking at 300 ms. The slowdown began before the first resize. No shader compilation or long JavaScript task coincided with it. It did not repeat on a second cold run. Both debug runs also slowed around 1:15 after the JavaScript heap fell from about 339 MB to 197 MB. This correlation does not establish a cause. Starting the same stretch from a fast-forwarded replay produced 120 frames in two seconds.

Run `bun run dev --mode play` to keep hot reload and the [frame report](../game/src/frame-times.ts) with the release engine. The [Vite settings](../game/vite.config.ts) leave the default debug server intact and do not change production output. Press Esc after a drop in detail to read the lowest scene resolution and the race time. The frame report is excluded from production.

On the M5, the final `play` server ran the full 3:03.492 keyboard ride with sound, `?timings=1` and the shader disk cache disabled. All 11,010 intervals were at or below 16.8 ms. Of those, 10,309 used 2090 × 1291 and 701 used 1881 × 1161 from 2:23.158 to 2:34.842. The stalls at 0:53 and 1:15 did not recur. Forcing 60 consecutive 34 ms samples separately on a 1366 × 812 canvas produced the expected 1092 × 649 readout on pause. Restart cleared the old record.

### Resource checks

The benchmark sampled 1,377 frames with the final rain shader in the 8× High resource check. The median was 173 draws. Peak draws, triangles, textures and tracked memory were 232, 1,394,644, 202.2 MiB and 298.0 MiB respectively. The production renderer cost 74,680 compressed bytes. The field and bus together cost 4,699,673 bytes excluding audio, including 489,424 bytes of JavaScript. A separate cold startup check on the M5 reached the first visible throttle response in 2.06 s with Chrome limited to 20 Mbit/s and 20 ms latency.

## Bangkok street detail

The [street kit](../game/assets/README.md#bangkok-street-kit) ships 37,928 bytes of geometry with Bangkok. Before the gate flex change the [build check](../tests/budget.ts) measured 4,990,274 bytes of deferred art against 5,000,000 and 74,457 bytes of deferred JavaScript against 75,000. Before Bangkok the corresponding total was 4,699,690 bytes excluding audio, including 489,439 bytes of JavaScript. The [browser test](../game/tests/bangkok-browser.ts) checks for zero Bangkok exports in the field and all 22 named models and maps in practice.

The palm crowns, trunks and signs share the shop meshes. Distant views and reflections retain the large frond silhouettes. Cable runs have separate 30 m sections so the renderer can cull each one, with a 60 m span over each railway. The main view uses bevelled kerbs. Reflections and the headlight shadow map use a simpler profile. The median is still the only street batch that requires leaf cutouts. Its 1024 × 256 sheet is generated during scene preparation. The street details add no render target.

In a fresh Chrome 159 profile on the M5, **Start speedrun** with sound and immediate keyboard input matched the 9:40.592 finish. The openings, both handovers and first 50 seconds of Bangkok ran at normal speed. The test accelerated the quieter stretches. The opening field and bus handover each had one 33.3 ms interval. The Bangkok handover and the first train peaked at 16.8 ms. No loading screen appeared. A separate [handover check](../game/tests/handover.ts) compiled 181 render pipelines and four compute pipelines asynchronously, with zero waits, blocking warm-up calls or failures.

The M1 Pro ran the same cold speedrun from start to finish at normal speed on High at 1920 × 1080. All command changes and the 9:40.592 finish matched. Seven of the 34,830 intervals exceeded 25 ms, with a maximum of 33.4 ms. Two came during the field opening, one at the first handover and four during the bus opening. No interval exceeded 50 ms. The bike handover and the entire Bangkok leg peaked at 16.8 ms. The run tracked up to 235.2 MiB of textures and 428.1 MiB overall.

Separately, **Practice → Bangkok → Play** on the M1 Pro covered all 22,019 ticks with fresh Chrome, a 1512 × 934 viewport at device scale 2, sound on and the shader disk cache disabled. Of 11,010 measured intervals, 9,340 used the full 2090 × 1291 scene and 1,670 used 1881 × 1161. Median, p95, p99 and maximum intervals were 16.7, 16.7, 16.8 and 16.8 ms. The two reductions began at 0:34.125 and 2:21.625. Full detail returned at 0:48.808 and 2:34.775. An M1 Pro is still a capable integrated GPU. Entry-level laptops remain unmeasured.

The [fixed-view check](../game/tests/headroom.ts) found the most expensive pose at the third train, 2:23 into the ride. On the M1 Pro that pose took 15.03 ms on High and 12.71 ms on Medium. Both used a 1920 × 1080 viewport. Medium rendered the scene at 1788 × 1006. That leaves about 1.6 ms and 4.0 ms respectively out of a 16.67 ms frame for presentation, driving and sound. On the shared M5 the slowest pose median measured 9.48 ms in one High check and 24.68 ms in a later one with another Chrome tab connected. A separate handover replay during that session reached 50.0 ms while preparing Bangkok. These measurements do not isolate the effect of the second tab.

The speedrun and practice measurements preceded the last leaf-tip cleanup. Packing the pointed leaves into millimetre positions flattened nine triangles in one plant. The model now ends each blade on a single vertex. This removes twelve triangles per rosette. The asset check rejects degenerate triangles after packing.

On the final street model, the M1 Pro ran a separate High replay with camera changes at normal speed. The viewport was 1920 × 1080. Adaptive resolution rendered 10,222 frames at 1920 × 1080 and 788 at 1728 × 972. The [benchmark](../game/tests/benchmark.ts) counted 11,010 frames, including the depth pass, mirrors and street reflections. No interval exceeded 50 ms. Peak tracked memory was 310.6 MiB, including 208.1 MiB of textures. The 8× check sampled 1,377 frames and saw a slightly lower peak of 1,446,130 triangles. Use the normal-speed measurements below for the full route.

| Measure | Median | p95 | p99 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Frame interval (ms) | 16.7 | 16.7 | 16.8 | 16.8 |
| Draw calls | 187 | 227 | 239 | 253 |
| Triangles across passes | 889,010 | 1,105,185 | 1,262,656 | 1,450,092 |

## Bangkok crossing hardware

All three crossings share a [9,378-triangle model and weathered paint sheet](../game/assets/README.md#bangkok-crossing-hardware). The flexible arm uses the original geometry, a vertex flag and two curve coefficients shared with the lighting calculations. The model and paint use 91,006 and 151,658 bytes respectively. With the street kit and flexible gates the [build check](../tests/budget.ts) measured 4,990,217 bytes of Bangkok artwork and 74,793 bytes of deferred JavaScript. No new draw or compute pass is needed.

The [motion tests](../game/tests/avenue-art.test.ts) cover every tick in a 34-second cycle at all three crossings. They measure the tip angle, including flex, at 30, 60 and 120 Hz. The earlier descent reversed at the tip for nine simulation ticks even though the shaft kept turning. The lowest measured tip speed in the first 1.05 seconds is now 8.29°/s at 120 Hz. The upward motion and both stop responses match the previous version tick for tick. The [Chrome check](../game/tests/lighting-browser.ts) holds the second gate eight ticks after it reaches the upper stop, renders with and without flex at the same shaft angle, and checks that restoring the curve reproduces the original pixels.

On the M1 Pro, Chrome 159 on High reproduced the 9:40.592 speedrun with all keyboard command changes, immediate input, sound and the shader disk cache disabled. The job openings, handovers and first 50 seconds of Bangkok ran at normal speed. Quieter sections ran faster. No interval exceeded 50 ms. The first train peaked at 16.8 ms. An 8× resource check sampled 1,377 frames at 1080p, with 187 median draws, 249 peak draws and 1,446,130 peak submitted triangles. PlayCanvas tracked 208.1 MiB of textures and 310.6 MiB overall.

A separate handover replay recorded one 150 ms frame at 6:37.267, just after switching to Bangkok. The frame recorded no pipeline creation. The same handover peaked at 16.8 ms on the repeat. Both checks prepared 181 render pipelines and four compute pipelines asynchronously with no blocking warm-up calls or failures. The cause of the isolated delay is unknown.

### Earlier crossing build

At `0542776`, Bangkok artwork totalled 4,953,835 bytes against the 5,000,000-byte limit. The renderer was 74,661 compressed bytes against 75,000. The [browser checks](../game/tests/bangkok-browser.ts) covered 21 named models and maps before the street kit was added.

The [light test](../game/tests/lighting-browser.ts) samples both pairs in Chrome at 1:30, follows two changes of side, then checks that all four lenses are dark after the warning. The lit lenses averaged 253 in the red channel, the unlit lenses 82–89 during the warning and 63–66 after reopening. The [input test](../game/tests/emitters.test.ts) checks the phase against each crossing throughout the recorded ride.

Fresh Chrome 159 profiles ran **Practice → Bangkok → Play** with immediate keyboard input, sound on High and the shader disk cache disabled. Starting from a 2090 × 1291 canvas, both Macs held 60 fps through the first gate, with a median of 16.7 ms and a maximum of 16.8 ms across 600 intervals from 0:32 to 0:42. The M5 used 90% scale for 422 of those frames and the M1 Pro for 508. The M1 Pro completed the full 3:03.492 ride at 60 fps with 9,306 frames at full resolution and 1,704 at 90%. The slowest of the nine fixed 1080p High views took 9.15 ms on the M5 and 15.05 ms on the M1 Pro.

An M5 speedrun with normal-speed openings, handovers and the first 50 seconds of Bangkok matched all command changes and the 9:40.592 finish. The separate handover test prepared 181 render pipelines and four compute pipelines asynchronously, with zero waits or failures. The 8× resource check sampled 1,377 frames at 1080p on High. Median and peak draws were 173 and 237. Peak triangles were 1,443,858, with 207.6 MiB of textures and 303.3 MiB tracked overall.

## Bangkok moving light and water

The [crossing](LEVEL-4.md#light-through-the-railway-gate) uses four compute pipelines. At `8b797d8` the deferred Bangkok renderer measured 74,944 compressed bytes against 75,000 allowed. Assets through Line 10 were 4,699,507 bytes excluding audio, including 489,253 bytes of JavaScript. The artwork and soundtrack are unchanged.

At 36 seconds in the helmet view, [the readback check](../game/tests/lighting-browser.ts) found 33 vehicle records and 40 shop signs. All 3,988 expected vehicle and 10,800 sign assignments to light cells were present. Disabling window 43 of the passing train changed about 6,210 pixels in the train region, 4,971 in the wet gap and 1,870 in the taxi region by more than five red-channel levels at 1440 × 864. With a narrower lens, even the right edge of the last window fell 33 pixels outside the picture. Switching it off still changed the taxi. Placing a van in the light path reduced the road sample’s visibility from 1.0 to 0.08. Restoring the inputs reproduced the entire original frame byte for byte.

The wave map had 30,513 disturbed texels at 10 s and 8,319 as traffic came to rest at 36 s. A simulated device reset restored the light volume and wave slopes byte for byte. The short [handover test](../game/tests/handover.ts) measured 178 background render pipeline requests and four compute pipeline requests. All were asynchronous, with one request in flight, zero failures and no loading frames. Peak tracked memory was 229.3 MiB of textures and 415.2 MiB overall.

### Bangkok practice on a cold GPU

Practice can start directly in the rain. There is no bus ride to hide preparation. In Chrome on the M5, the first build of the crossing created 44 render pipelines on the first frame and another 12 during the ride. The gap four frames into the ride reached 83.3 ms. Precompiling materials alone still left the first full render, including its fog, contact shadows and final colour pass, on the clock.

[Practice](../game/src/city/warm.ts) now prepares only the views that can draw each material, in batches of up to 12 requests. [The game](../game/src/main.ts) holds the bike and clock at tick zero until WebGPU finishes the first frame. A held key continues to work. This also covers returning from the menu and starting Watch. A direct retry reuses the active scene. Speedruns keep the background schedule below. Run `bun tests/practice-browser.ts` after building to exercise Play, including a deliberately delayed first frame, a switch to helmet view and a return through Watch.

On the dev server, the optional [frame report](../game/src/frame-times.ts) is available at `/?timings=1`. Pause or finish to see the longest interval and its race time. If the resolution dropped, the report also shows the lowest scale, dimensions and race time. Check a player report by taking the same route through the menus with sound on. Use a fresh Chrome profile with `--disable-gpu-shader-disk-cache`. Keep other graphics tests off the same GPU during the ride. Check clusters against landmarks and the exact clock readings, including before the first turn.

On High and Medium the [resolution controller](../game/src/world/resolution.ts) watches actual frame intervals. Three intervals above 22 ms in a half-second window can trigger a reduction as soon as 200 ms into the window. The two steps are 90% and 80% on each axis. Even repeated slow intervals cannot take the scene below 80% of the preset resolution on either axis. The scene retains at least about 640,000 pixels or the full canvas if smaller. A steady six seconds lets it try the next higher step. It waits longer if that attempt brings the slowdown back. The HDR scene, depth, road reflection and dependent effects scale together. The final pass sharpens the reduced image. The canvas and HUD stay at their original size, and photo mode restores the full render. The benchmark reports the count of frames at each internal scene size.

At the first gate, a Chrome trace recorded 16 new textures when the camera raised resolution at 00:41.758, while nearby traffic was pulling away. Smooth frames within 52 m of any railway crossing no longer count toward recovery, even after the carriage reflection camera switches off. The [practice test](../game/tests/practice-browser.ts) checks the real route at 36, 41 and 45 seconds with controlled timing samples.

The [engine patch](../game/patches/playcanvas@2.24.4.patch) keeps the six bloom targets sized to the output, so a change in scene resolution creates ten textures. On supported adapters, the HDR pass resolves its four samples before fog is blended into the single-sample colour texture. The multisample colour and depth, prepass depth and road reflection depth can then use transient attachments. The camera that captures the train side allocates its target while loading. The practice test counts actual texture allocations and checks the transient flags when available.

Frame intervals alone can miss a growing GPU queue. During a crossing the [controller](../game/src/world/resolution.ts) samples GPU completion at most once every 50 ms, with one outstanding sample and no wait on the rendering path. Two consecutive delays above 27 ms but below 120 ms can lower resolution a step before the display starts missing frames. This early response stops at 90% scale. Only measured frame misses can take it to 80%.

The focused checks below cover 00:32–00:42 in **Practice → Bangkok → Play** on Chrome 159 and Apple M5, High, 2090 × 1291 canvas, immediate keyboard input, sound on and a cold shader cache. Each row is a separate ride. The last two used the same queue policy. Recording GPU timestamps adds work, so use the last row for ordinary play and the preceding rows to investigate the resize.

| First train | GPU timestamps | Frames over 25 ms | Longest interval |
| --- | --- | ---: | ---: |
| Before texture and shader changes | On | 7 of 589 | 100.0 ms |
| Fixed bloom targets, transient depth and lighting optimizations | On | 7 of 591 | 66.6 ms |
| Also resolving multisample colour before fog | On | 6 of 592 | 66.6 ms |
| Also responding to GPU backlog | On | 1 of 599 | 33.3 ms |
| Same policy during ordinary play | Off | 0 of 600 | 16.8 ms |

These are frame intervals, not individual GPU execution times. The first resize in the profiled queue-aware run still took 72.5 ms on the GPU. Earlier scheduling left more time for it to finish. The measurements do not identify the exact cause of a separately reported 116 ms pause.

A separate production speedrun with live keyboard input and sound ran the openings, handovers and first 50 seconds of Bangkok in real time, accelerating other stretches. The saved commands and 09:40.592 finish matched. There were no loading screens. The 28–50 s interval in Bangkok peaked at 16.8 ms. The accelerated sections are excluded from timing comparisons.

On 16 December 2026 two fresh Chrome 159 profiles on the Apple M5 took **Practice → Bangkok → Play** on the dev server. Both used High, a 1512 × 934 viewport at device scale 2, a 2090 × 1291 canvas, sound, music, GPU timestamp queries and a disabled shader disk cache. Keyboard events followed the [reference commands](../game/src/bangkok/night-v5.json) in real time through tick 22,019. The first run used the initial moving-light build. The second included the practice warm-up and adaptive resolution, before the crossing-specific recovery change. Intervals start after the first ready frame.

| Chrome practice ride | Ready after click | FPS | Frame ms · median / p95 / p99 / max | > 25 ms | > 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial moving light | 885 ms | 50.92 | 16.7 / 33.4 / 33.4 / 83.4 | 1,613 of 9,344 | 10 |
| With practice warm-up and adaptive resolution | 996 ms | 59.65 | 16.7 / 16.8 / 16.8 / 49.9 | 63 of 10,946 | 0 |

The second ride held the first three seconds at or below 16.8 ms. It drew 3,701 frames at full size, 3,209 at 1828 × 1129, 2,190 at 1567 × 968 and 1,846 at 1306 × 806. There were no new render pipelines after the opening frame. Separate runs on this shared machine varied. An intermediate build still had a 166.7 ms interval and a cluster at the third train. A later connected speedrun saw a 233.4 ms gap at 8:58.392. Starting with a fresh browser and driving the final approach at normal speed did not reproduce that cluster. A single smooth run cannot establish a worst case.

At that revision the [practice check](../game/tests/practice-browser.ts) separately forced sustained pressure to reach the former half-resolution floor, checked that photo mode restored full size, and held the first GPU completion back for three frames on both Play and Watch. Firefox 162 and the system WebKit view rendered six fixed views with core WebGPU features. Those are image checks only.

## Speedrun background loading

### Live preparation and replay loading

The single **Start speedrun** action loads the three jobs, warms their graphics pipelines and prepares enabled audio before admitting input. This trades a longer first start for steadier driving. On Windows Firefox, the original speedrun at `08550df` had ten frames over 50 ms during the opening 38 seconds on RTX 5080 High. Delaying the first hidden pipeline request by 15 seconds moved the first three major stalls by the same amount. The same practice drive had none. Asynchronous API calls can still delay frame presentation while the browser compiles shaders.

For saved speedruns, prepare Line 10 during the harvest and Bangkok from four seconds into the bus job. A seek may activate a scene before its last pass finishes. Repeat incomplete preparation before a live retry. Practice keeps its own loading screen. The [handover test](../game/tests/handover.ts) covers this background path.

On the RTX 5080 with Windows Firefox 162, High at 1920 × 1080, the revised opening took 12.2 seconds to prepare locally with sound enabled. The next 38 seconds of keyboard driving included 9,034 frame intervals, a 20.84 ms maximum, no loading frames and no further hidden pipeline requests. Network time on a hosted build will vary.

The [Bangkok switch check](../game/tests/bangkok-handover.ts) keeps the dashboard visible through the first upshift. Reflection mipmaps and night camera effects previously needed nine synchronous pipeline creations on the first High frame. After preparing those passes, Chrome on the RTX still stalled while painting the gradient inside the rounded rev counter. Giving its moving fill a separate compositing layer preserved the colour stops. Check the complete HUD as well as the WebGPU canvas when investigating a slow frame.

On Windows at 1920 × 1080 High on the RTX 5080, the prepared replay check from one second before the switch through four seconds of riding peaked at 12.4 ms in Chrome 159 and 37.5 ms in Firefox 162. Both entered Bangkok at tick 49,763 with no loader or new pipelines. A separate live keyboard check on the M5, accelerating the stretches between job openings and transfers, peaked at 16.8 ms in the measured sections. These focused measurements do not cover a full real-time run.

### Earlier scheduling measurements

On Windows Firefox 162 with Intel UHD 770, a cold Low speedrun averaged 57.6 fps overall but missed the stall budget. In the first 14 seconds of field time, 118 background render pipeline requests coincided with 44 frames over 50 ms. Holding the first compilation back in a diagnostic run left one. The bus opening had another 35 while Bangkok loaded. Mozilla tracks a [related report on asynchronous pipeline creation](https://bugzilla.mozilla.org/show_bug.cgi?id=2071605). Check actual intervals even when every request uses the asynchronous API.

The [warm-up](../game/src/city/warm.ts) prepares the passes each camera uses. Low skips the disabled bus window reflections. The other presets filter those reflections by layer membership. Use the city sun for city shadows. Shadow bias is part of the WebGPU pipeline key, and the field sun left 15 shadow pipelines to build at the bus cut. Warming the driver’s body before its head matches the vertex layout chosen when the bus first appears.

The [compilation budget](../game/src/world/compilation.ts) measures each request against the number of frames that advanced while it was pending. A wait over 50 ms that also exceeds the 30 fps allowance for those frames plus one activates spacing for the rest of the session. A slow promise alone can still leave the road smooth. Leave 400 ms plus ten times the last request duration before submitting more work, up to 3 seconds. Double this interval on the longer bus leg, which has fewer requests. The same pacing covers Bangkok's compute pipelines. Gameplay never waits for the timer.

The reference harvest takes about 168 seconds and the bus trip about 229 seconds. Limit intentional spacing to 120 and 165 seconds respectively to leave time for construction, compilation and faster routes. The renderer can still use a pipeline immediately if the player reaches it first. Spacing cannot shorten an individual driver stall.

On 17 December the Chrome handover checks used 123 background render requests on Low and 147 on High, down from 165 and 181. Both prepared four compute pipelines with one outstanding request at most, zero failures and no synchronous requests from the warm-up passes. The bus cut needed one new pipeline for the articulated joint, down from 18. No new shadow pipeline was needed at the cut.

On the Intel desktop, the last Line 10 request finished at **1:45.408**, before the bus handover at 2:48.458. The last Bangkok request finished at **5:23.950**, before the bike handover at 6:37.100. The following Windows results compare two immediate-start runs on the lighter Low renderer. Both used the same route, with audio off. The first run held the menu animation still before starting. The final run allowed it to play and started at the first opportunity.

| Firefox section | Earlier frames over 50 ms | Final frames over 50 ms | Final p95 | Final worst |
| --- | ---: | ---: | ---: | ---: |
| First 14 s in the field | 44 | 7 | 25.0 ms | 545.8 ms |
| Remaining field before the cut | 0 | 29 | 20.8 ms | 450.0 ms |
| Bus handover, ±1 s | 2 | 1 | 16.7 ms | 245.8 ms |
| Bus seconds 1–18 | 35 | 3 | 16.7 ms | 250.0 ms |
| Remaining bus before the cut | 0 | 24 | 20.8 ms | 666.6 ms |
| Bike handover, ±1 s | 0 | 0 | 33.3 ms | 37.5 ms |
| Remaining Bangkok ride | 0 | 1 | 25.0 ms | 58.3 ms |
| Entire speedrun | 81 | 65 | 20.8 ms | 666.6 ms |

The final speedrun averaged 58.36 fps over 34,376 game intervals. It had zero loading frames, the same recorded inputs and splits, and no three stalls in any one-second window. **Cold Firefox still has long individual stalls.** Most of the improvement in the openings came from moving work later. The slowest background request took 680 ms. A warm replay cannot establish the cold result.

In a fresh Chrome profile on the M5, the final Low speedrun started immediately with sound and music enabled, a 1920 × 1080 viewport and the shader disk cache disabled. Keyboard transitions reproduced the 09:40.592 finish, all 69,671 ticks, every bus and district split, 110 close passes and zero impacts. **34,832 frames averaged 59.99 fps** with 16.7 / 16.7 / 16.8 / 33.4 ms median, p95, p99 and maximum. Both handovers had zero loading frames. The first train window from 0:28 to 0:42 of the ride peaked at 16.8 ms.

### Keeping the field responsive on older laptops

A cold Chrome 159 speedrun on the M1 Pro with High at 1920 × 1080 and sound enabled reproduced the 9:40.592 finish. Four intervals exceeded 50 ms, the longest 183.4 ms in the opening field. A 116.7 ms interval at the bus change did not repeat. Two follow-up traces found the same 50 ms interval about 0.18 s into the field. The asset-completion callback spent about 35 ms building the bus and its surroundings. The following animation callback took another 21 ms on street geometry. No pipeline compilation occurred during that cluster.

During a speedrun [Line 10 preparation](../game/src/city/index.ts) now separates lighting, signs, vehicle assembly, road construction and passengers. It stages the work below the disabled city root before each yield. [Bus assembly](../game/src/city/fleet.ts) yields after groups of about 4,096 source vertices and [paving](../game/src/city/streets.ts) yields every 96 segments on long paths. Practice skips these extra waits. The [browser regression](../game/tests/line-browser.ts) checks that the player gets frames while the vehicle and streets are still under construction.

On the M1 Pro two repeat traces peaked at 33.4 and 16.8 ms during the field opening. Fresh high-quality keyboard speedruns on both Macs after the change matched the finish time, 110 close passes and zero impacts without a loading frame. These checks ran the job openings, both handovers and the first train in real time, accelerating the quieter stretches. Peak frame intervals were 33.3 ms on the M5 and 33.4 ms on the M1 Pro. Six 1440 × 864 views of the bus route showed the same vehicle, camera and road layout. The images differed by more than five channel levels at 33 to 605 pixels per view, concentrated around fine edges such as foliage. The separate [handover check](../game/tests/handover.ts) counted 181 background render pipelines and four compute pipelines, all asynchronous with zero failures and at most one outstanding. The first active bus frame still requested 18 pipelines and the bike requested nine.

### Earlier loading measurements

The first input can also block before any background pipeline starts. In Chrome, cold starts with audio enabled spent 106–127 ms constructing the audio context in the first pointer event. Waiting for the menu’s GPU work did not fix that delay. [Audio preparation](../game/src/audio.ts) now opens a suspended context alongside the initial field downloads and waits for input before creating the mixer or playing audio. Muted starts skip it entirely. The [browser test](../game/tests/audio-browser.ts) checks that the same suspended context is reused and that a muted start stays silent until unmuted. A cold [startup check](../game/tests/startup.ts) with 20 Mbit/s and 20 ms of latency recorded 2.077 s to combine movement and 3,639,156 bytes transferred by then.

The full production check before the crossing-specific recovery change used a fresh Chrome 159 profile on the M5, a 1920 × 1080 viewport on High, default sound and music, and the shader disk cache disabled. Starting from **Start speedrun**, the driver sent key transitions through the input adapter at the [rules 7 command ticks](../game/tests/bangkok-route.ts) without speeding up the simulation. The saved commands, four bus splits and six Bangkok splits matched. The finish was **09:40.592** with 110 close passes and zero impacts. No loading screen appeared during play.

| Live run | Frames | FPS | Frame ms · median / p95 / p99 / max | > 25 ms | > 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| All three jobs | 34,811 | 59.96 | 16.7 / 16.7 / 16.8 / 33.5 | 26 | 0 |
| Bangkok including the switch | 10,990 | 59.89 | 16.7 / 16.8 / 16.8 / 33.5 | 21 | 0 |

The first 14 seconds in the field peaked at 33.3 ms. From the end of the handover window at 06:38.100 through 07:19.108, every interval stayed at or below 16.8 ms. At the third railway gate the 233.4 ms gap from the previous run did not recur. Bangkok rendered 9,490 frames at 1920 × 1080, 1,136 at 1680 × 945 and 364 at 1440 × 810. The first-input delay was reproducible in isolation. The longer stall late in Bangkok was intermittent and its cause is still uncertain.

On 16 December 2026 in Chrome on the M5, a fresh speedrun on the first WebGPU deployment stalled for 200–233 ms three times during the opening pass. The same field in practice ran smoothly once driving began. Starting a speedrun builds Line 10, and four seconds into the bus route the game starts preparing Bangkok. Both used to submit new pipelines for hidden draws on the active rendering path.

The [warm-up passes](../game/src/city/warm.ts) now use `createRenderPipelineAsync` one request at a time. The [engine patch](../game/patches/playcanvas@2.24.4.patch) only publishes a successful result if the device is still current and no live draw has already filled the same cache entry. The simulation, quality settings and start conditions are unchanged.

A matched High replay at a 2560 × 1440 viewport with sound on and Chrome’s shader disk cache disabled recorded **232 synchronous background pipeline creations before and zero after**. That migration build completed 118 asynchronous requests for Line 10 and 114 for Bangkok with zero failures. The crossing update filters unused views and reduces Bangkok’s count to 60 in the connected run. Neither vehicle switch showed a loader. The repeated baseline did not reproduce all the initial stalls, so the [handover check](../game/tests/handover.ts) enforces the scheduling behaviour and reports frame intervals separately. Run `bun run handover` after the production build.

## WebGPU migration

Measured on 16 December 2026 on an Apple M5, macOS 26.7.3, headless Chrome 159.0.8154.107 with hardware WebGPU (`apple`, `metal-3`), Bun 1.4.5 and PlayCanvas 2.24.4. The comparison build is `abad1b4`. All results below use the main game. The earlier WebGL measurements further down remain historical references.

The [game bootstrap](../game/src/graphics.ts) passes a WebGPU device to `AppBase` with four component systems and two resource handlers. The build drops the unused WebGL device and other engine features. The two standalone prototypes are unchanged. Production entry SHA-256 `0ef439ec1da5b0412812d6017975aea58e0085a423163e00bba1a3e2f7f8a8b5`, deferred Bangkok SHA-256 `9923cb4fe230f8a1b9bf8ed83b93cc22007a8d168b471eca53e15452518c6e0f`.

| Compressed estimate | Reference | WebGPU | Enforced cap |
| --- | ---: | ---: | ---: |
| Scripts through Line 10 | 716,141 B | 487,498 B | 750,000 B |
| Through Line 10 excluding audio | 4,926,336 B | 4,697,750 B | 5,000,000 B |
| Deferred Bangkok renderer | 65,245 B | 68,635 B | 75,000 B |
| Deferred Bangkok artwork | 4,724,173 B | 4,724,173 B | 5,000,000 B |
| Audio | 26,359,485 B | 26,359,485 B | Separate |
| Entire build including audio | 36,075,239 B | 35,850,043 B | Report only |

The [cold start](../game/tests/startup.ts) took **2.182 s at the median** from navigation until throttle moved the combine. Three fresh Chrome profiles measured 2.180, 2.182 and 2.188 s. All three reported 3,637,807 transferred bytes in completed requests by that point, including startup audio. These cache-disabled loopback runs used 20 Mbit/s and 20 ms of emulated latency. The build check includes files beyond this first interaction.

### Real-time replays

Run `bun run build` in `game/`, then `WEBGPU_HARDWARE=1 bun run benchmark high` for the harvest. Append `bus` or `bangkok` to change jobs and `cab` for the interior view. The [benchmark](../game/tests/benchmark.ts) uses 1920 × 1080 High, sound on, normal pacing, no timestamp queries and seed `4755544c414e442d57484541542d3031`. Draws are PlayCanvas counters. Triangles count direct and indexed WebGPU draws with instances across all passes, including mip generation. Memory covers engine-tracked resources. Driver and browser overhead are outside that count.

| Route and camera | Frames | fps | Interval ms · median / p95 / p99 / max | > 50 ms | Draws · median / peak | Triangles · median / peak | Peak MiB · textures / total |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Harvest · mixed | 10,107 | 60.00 | 16.7 / 16.7 / 16.8 / 33.3 | 0 | 123 / 174 | 868,512 / 1,081,528 | 120.1 / 143.1 |
| Harvest · cab | 10,108 | 60.00 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 160 / 175 | 1,016,452 / 1,093,470 | 120.1 / 143.2 |
| Line 10 · mixed | 13,715 | 59.98 | 16.7 / 16.7 / 16.8 / 100.0 | 1 | 178 / 242 | 932,793 / 1,382,830 | 140.1 / 253.1 |
| Line 10 · cab | 13,720 | 60.00 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 193 / 222 | 1,167,421 / 1,382,830 | 140.1 / 253.2 |
| Bangkok · mixed | 11,010 | 60.00 | 16.7 / 16.8 / 16.8 / 16.8 | 0 | 173 / 236 | 830,115 / 1,324,183 | 198.9 / 293.5 |
| Bangkok · helmet | 11,010 | 60.00 | 16.7 / 16.7 / 16.8 / 16.8 | 0 | 180 / 242 | 820,081 / 1,295,704 | 198.9 / 293.5 |

All six runs passed the enforced resource checks. The Mac was also in use during testing. Treat individual frame peaks as observations on a shared machine. The mixed Line 10 replay had a 100 ms interval at 118.525 s. Bangkok’s mixed run registered 16.8 ms at p95, just over the 16.7 ms pacing target.

An earlier harvest cab run reached 100 ms at 120.325 s. A separate `PROFILE=1` run on the final build measured an 83.3 ms interval at 120.408 s. The [GPU profiler](../game/tests/profile.ts) received all 10,103 timestamp reports, with a median of 11.99 ms and a maximum of 17.17 ms. The two preceding GPU measurements were 11.08 and 11.34 ms. The only new render pipeline in that run appeared at 36.325 s. The unprofiled cab replay in the table stayed at or below 16.8 ms. When the browser withheld timestamps, the diagnostic reported zero samples and left the GPU percentiles empty.

### Handovers and visual checks

**The uninterrupted run finished in 09:40.592.** `WEBGPU_HARDWARE=1 FULL=1 bun run handover` played all 69,671 ticks of the [rules 7 recording](../game/tests/bangkok-route.ts) with sound and music on. All four bus and six district splits matched, with 110 close passes and zero impacts. Across 34,835 frames, zero showed a loader and zero exceeded 50 ms. The worst interval was 33.4 ms during scene preparation. Each switch stayed at or below 16.8 ms. Peak textures were 220.6 MiB and tracked resources were 404.8 MiB.

The [handover test](../game/tests/handover.ts) samples peak residency throughout preparation and both switches. The short check fast-forwards between measurement windows. The field to bus and bus to motorcycle windows each took at most 16.8 ms per frame, with zero loading frames. They still created 16 and 12 render pipelines respectively. Neither the first cab view nor the first helmet view created another pipeline. Preparation reached 33.4 ms. Peak textures were 220.6 MiB and tracked resources were 405.2 MiB. [Overlapping practice loads](../game/tests/loading-browser.ts) in both orders at a 2560 × 1440 viewport peaked at 236.7 MiB and 421.1 MiB.

For visual comparisons, the [field](../game/tests/look.ts), [city](../game/tests/line-look.ts) and [night](../game/tests/night-look.ts) scripts captured 47 matching frames without the HUD. Median per-image mean absolute channel differences on a 0–255 scale were 2.53 across 17 harvest views, 1.18 across 12 bus views and 0.88 across 18 Bangkok views. This is diagnostic evidence, with JPEG compression on the first two routes and PNG in Bangkok. The biggest change (8.30) was the saloon at 89 s. [Updating the pane material](../game/src/city/reflections.ts) applies its existing 0.089 interior opacity on camera changes, making the street clearer than the previously retained 0.744 exterior tint.

Five motion comparisons advanced both builds by four simulation ticks per output frame. The harvest turn (26–35 s), cab (27–32 s), Corniche (17–24 s), saloon (85–91 s) and helmet crossing (29–40 s) produced 1,140 distinct pairs at 1280 × 720 per view. This checks appearance at fixed ticks. Only the real-time replays above measure pacing. The [visor check](../game/tests/webgpu-browser.ts) separately tracks highlights against a dry frame to confirm that drops move down when the rider stops.

The original real-time video tool lost frames under load. A 42 s Bangkok recording contained a 934 ms gap. The [recorder](../game/tests/line-film.ts) now schedules draws for its 30 fps output while leaving the replay and audio clock running. Chrome encoded 1,381 frames in 46 s of Bangkok and 751 in 25 s of Line 10. The longest gaps measured with `ffprobe` were 50 and 51 ms respectively. Both 1080p WebM files decoded with audible Opus tracks. This scheduling applies only during export.

Chrome, windowed Firefox 162.0 and a visible macOS WKWebView each rendered the main menu, the combine and its cab, Fleet 317 and its cab, the Bangkok crossing at 34 and 37 s and the bridge at 164 s. Each ran once with normal device negotiation and once with core limits and features only. The six runs logged zero WebGL context requests or WGSL compilation errors and released the application. The three engines all ran on the same Mac. Windows, Linux hardware, lower-end laptops, Safari itself, phones and tablets remain unmeasured.

In Chrome, delaying the replacement device by 1.6 s during each job’s load exposed stale geometry buffers in the first port. The [loader](../game/src/world/assets.ts) now waits for recovery between stages. The [device](../game/src/graphics.ts) also discards late vertex and index buffer handles from in-flight decoders before PlayCanvas reuploads their data. The menu, both city loads and background preparation recovered in the delayed tests. Six active GPU textures matched byte for byte after a reset across the three jobs. These tests destroy a real device and supply a recoverable loss reason. They do not reproduce a physical driver crash.

The [restart check](../game/tests/preview.ts) waits for submitted GPU work to finish and compares texture, geometry, storage and uniform bytes plus buffer and texture counts. PlayCanvas 2.24.4 charges a pool of reusable 100 KiB upload buffers to uniform memory. Only the free staging pool is excluded from that equality check. **All allocations still count toward the memory caps.** A Bangkok diagnostic measured 306,609,410 bytes outside the free pool through 20 restarts. Submitting ten frames in a burst grew the pool from six to twelve buffers while the same 306,609,410 bytes and 1,476 tracked buffers remained.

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

Use the following commands in `game/`. Keep GPU profiling separate from pacing runs. The WebGL profiler used for these historical results sampled every twelfth frame, discarded pending intervals on a disjoint event and omitted outstanding queries at the finish. The current [WebGPU profiler](../game/tests/profile.ts) collects each available timestamp result and waits for pending readbacks at the finish. See the [migration measurements](#webgpu-migration).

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
