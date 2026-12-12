# Gutland

An 80-second looping flight over a fictional Luxembourg valley. This is a standalone rendering experiment for [woot's game](../../README.md). There's no harvesting, vehicle physics or scoring here.

## Run locally

From the repository root with Bun 1.4.5 installed, run

```sh
cd prototypes/countryside
bun install --frozen-lockfile
bun dev
```

Open [localhost:5175](http://localhost:5175/) in a WebGL 2 browser. The flight starts automatically unless the browser requests reduced motion. The Dreamlike look uses the shared [atmosphere assets](../atmosphere/). All assets are served locally. Start with [the original look](http://localhost:5175/?look=original) for comparison.

## Explore

| Input | Action |
| --- | --- |
| Space | Pause or resume the tour. Clouds and plants keep moving. |
| Timeline | Jump to a viewpoint and pause there |
| F | Switch between the saved tour position and free flight |
| V or style button | Switch between Dreamlike and Original at the current viewpoint |
| WASD, Q / E, Shift | Fly, descend / climb, boost |
| Drag | Look around in free flight |
| P or FPS button | Show frame times, draw calls, rendering resolution and memory estimates |
| H | Hide or restore the controls. Click or tap the canvas to restore them. |

On touchscreens, select free flight and drag on the left to move or the right to look around. The camera stays above the ground but can pass through buildings and trees.

## Rendering

The flight passes the field, farm lane, church, wooded hills and hay meadow. The seed fixes the placement of plants and buildings. Nearby wheat uses instanced stalks. Farther away, intersecting planes with a generated cutout mask take over, then blend down to the ground. Wind runs in the vertex shader. Patches and woodland groups have separate bounds so the renderer can skip groups outside the view.

| Preset | Pixel ceiling | Shadow map | Detailed wheat | Distant wheat |
| --- | ---: | ---: | ---: | ---: |
| Low | 1.0 MP | 1024² | 16 m | 52 m |
| Medium | 1.8 MP | 1536² | 22 m | 68 m |
| High | 2.7 MP | 2048² | 28 m | 88 m |

The distances are measured to patch centres. The display scale also limits the resolution. A 1080p screen at 1× renders at native resolution on High.

## Verify and benchmark

Compare runs against the [performance targets](../../docs/PERFORMANCE.md). The tour measures scenery in isolation, before adding the combine and harvesting effects.

From this directory, run `bun run verify` for Biome, TypeScript, unit tests, the production build and a headless Chrome check. Chrome must be installed locally.

After building, run `bun run benchmark high` (or `medium` or `low`). It opens a temporary production preview, warms up for one second and records a full loop at a 1920 × 1080 viewport. Run one preset at a time without other GPU-heavy work. Exceeding the documented draw, triangle or tracked memory limits fails the benchmark. Frame-time warnings need a comparison on the same hardware.

Frame intervals include display pacing. They aren't isolated GPU timings. Memory figures cover PlayCanvas-tracked textures and buffers, excluding other browser and driver allocations. The on-screen display uses a short rolling sample. Use the full tour results for comparisons.

### Dreamlike benchmark

The full High tour on Apple M5 in headless Chrome 159 at 1920 × 1080 averaged 60.0 fps across 4,801 frames with no intervals over 50 ms. The p95 frame interval was 16.8 ms. Peak counts were 139 draws and 1,450,760 submitted triangles. Engine-tracked memory peaked at 40.9 MiB. The new canopy meshes reduce triangle counts while the panorama and leaf masks add texture memory.

### First benchmark

The High preset averaged 60.0 fps over 4,801 frames in headless Chrome 159 on an Apple M5 at 1920 × 1080. The run started after warm-up. No frame interval exceeded 50 ms. Peak PlayCanvas-tracked memory was 32.4 MiB.

| Metric | Median | 95th percentile | Peak |
| --- | ---: | ---: | ---: |
| Frame interval | 16.7 ms | 16.7 ms | 16.8 ms |
| Draw calls | 91 | 126 | 130 |
| Submitted triangles | 1,088,716 | 1,442,456 | 1,497,932 |

The benchmark counts triangle submissions across all passes, including instancing and shadows. Only the benchmark page instruments WebGL. This route comes close to the proposed 1.5 million triangle budget before adding a vehicle. Recheck the field from cab height and on a slower GPU before choosing the game's defaults.
