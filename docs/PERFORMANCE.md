# Performance targets

The goal is to open a link, start harvesting within three seconds and finish the run without a loading screen. Steering should feel consistent even when a slower device drops visual detail.

These are working targets for the proposed game. The [CI workflow](../.github/workflows/verify.yml) checks both prototype builds and browser behavior. Run the full Gutland benchmark separately on comparable hardware.

Both prototypes currently load one bundle. The [build check](../tests/budget.ts) sums all files in each prototype's output, using the smaller of raw and gzip bytes per file. Builds fail above 750,000 JavaScript bytes or 5,000,000 total bytes. This is a conservative estimate for these single-scene prototypes. Measure actual transfers and cold startup separately. Revisit the file set when introducing deferred assets.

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
| Initial download | ≤ 5 MB | All compressed resources fetched before the player can drive |
| Initial JavaScript | ≤ 750 kB | Sum of compressed startup scripts, included in the 5 MB |
| Full run | 50–100 MB | Provisional allowance for progressively loaded assets across all levels |
| Internal rendering resolution | ≤ 2.7 megapixels on High | 3D scene, independent of the display's native resolution |
| Main scene | ~1 million triangles | Typical camera view, before extra passes |
| All rendering passes | ≤ 1.5 million triangles per frame | Count every instance, shadow cascade, mirror and extra camera |
| Draw calls | ≤ 200 typical, ≤ 300 peak | Across all passes in a frame |
| Resident textures | ≤ 256 MiB | Include mipmaps and render textures |
| Total GPU resources | ≤ 512 MiB | Includes the texture budget, geometry and other GPU buffers |

Use decimal kB and MB for downloads and binary MiB for memory. Gutland's full tour fails above 200 median draws, 300 peak draws, 1.5 million peak submitted triangles, 256 MiB of tracked textures or 512 MiB of tracked resources. Its frame-time warning flags p95 above 16.7 ms or any interval above 50 ms for review on matching hardware. The memory allowances are provisional.

At 20 Mbit/s, 5 MB takes two seconds to transfer under ideal conditions. That leaves little room for connection setup, decoding, scene generation and the first rendered frame. Load the field and combine first. Fetch the truck and rural road while harvesting, then prepare the city during the drive. Check memory while both sides of each handover are resident.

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

## Next test

**The busiest view already uses almost the entire triangle budget.** Repeat the test from cab height with the combine, working mirrors, moving cutter, dust and cut wheat. Measure which passes get more expensive before reducing detail. The current benchmark reports all passes together and cannot establish the main-scene count on its own.

## Reproduce the measurements

Run these commands from the repository root with Bun and Chrome installed. Choose one preset per run and avoid competing GPU workloads.

```sh
cd prototypes/countryside
bun install --frozen-lockfile
bun run build
bun run benchmark high
```

Substitute `medium` or `low` to compare presets. The [benchmark](../prototypes/countryside/tests/benchmark.ts) warms up for one second, then records one full loop. Frame intervals include display pacing. Memory covers engine-tracked allocations only. Measure cold startup separately against a production deployment with compression enabled.

For each comparison, record the revision, device and GPU, browser version, viewport, internal resolution, preset and route. Keep the same camera path and seed. Report frame intervals, counts above 50 ms, draw calls, submitted triangles and peak memory alongside any visible changes.
