# WebGL2 for woot’s game

**Second renderer · updated 22 December 2026**

[WebGPU renderer](WEBGPU.md) · [Shader reliability](SHADERS.md) · [Performance targets](PERFORMANCE.md) · [Project decisions](DECISIONS.md)

**One game, two renderers.** WebGPU is the flagship. WebGL2 draws the same scenes from the same shaders on Low, Medium and High. Linux players and iPhones get the picture everyone else has. **An Android phone, probably PowerVR, [still crashes](#android-crash).**

![Three rows for Gutland, Line 10 and Bangkok. Columns: WebGPU, WebGL2 and the simplified fallback it replaces.](art-direction/webgl2-parity.webp)

*Left: WebGPU High. Middle: WebGL2 High. Right: the simplified fallback this replaces. Same poses, Chrome 159 on an Apple M5.*

## Who gets WebGL2

[renderer-choice.ts](../game/src/renderer-choice.ts) decides before a canvas is claimed.

| Player | Why |
| --- | --- |
| Firefox on Linux and Android | [No WebGPU outside Nightly](https://bugzilla.mozilla.org/show_bug.cgi?id=2088573) |
| Chrome on Linux with AMD, older Intel, or NVIDIA on X11 | [Not enabled by default](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) |
| PowerVR, including the Pixel 10 | [PlayCanvas blocks WebGPU](https://github.com/playcanvas/engine/issues/8874) because of driver bugs |
| iPhone and iPad | Safari can end its GPU process. iPads report themselves as Macs, so touch points tell them apart. |
| A phone whose last WebGPU page vanished while visible | The page leaves a mark while it runs. A browser update or `?renderer=webgpu` clears it. WebGL2 pages leave no mark. |

`?renderer=webgl2` and `?renderer=webgpu` override the choice.

**Copy graphics report** in Settings and on the error screen copies the browser, graphics card, limits, memory and last error. The game never sends it anywhere. A software renderer shows a warning on the title screen and starts on Low.

## One shader source

Materials contain only WGSL. On WebGL2 a [translator](../game/src/shaders/glsl.ts) turns it into GLSL ES 3.00 when PlayCanvas first asks for a [shader variant](../game/src/webgl-shaders.ts). WebGPU players never download it. TypeGPU’s generated WGSL goes through the same path.

It covers the WGSL that the game uses and throws on anything else, so an unsupported construct fails the checks instead of drawing wrongly. When adding shader code:

- **Declare varyings and variables before the functions that use them.** WGSL accepts any order. Functions may be called early, because the translator adds prototypes.
- **Storage buffers are read-only.** `var<storage, read>` becomes a data texture. Create the data with [DataBuffer](../game/src/data-buffer.ts).
- **Stay within 16 textures per fragment shader**, counting storage buffers. The Bangkok road is at the limit.
- **Test only the loop variable in a `for` condition.** Direct3D’s compiler dropped iterations of a compound condition around a nested `continue`, which removed most of Bangkok’s shop light on Windows. The shader lint rejects it.
- **Watch the vertical axis.** WebGL2 counts screen rows and render target rows from the bottom. Give render targets an explicit origin.

The original plan was to rewrite the shading in TypeGPU and generate both languages. Translating the existing WGSL gives the same single source without touching the flagship’s shaders.

## Compute on WebGL2

| System | WebGPU | WebGL2 |
| --- | --- | --- |
| Wheat | [Compute](../game/src/world/wheat-visibility.ts) fills indirect draws | [CPU selection](../game/src/world/wheat-select.ts) of the same plants, uploaded per camera |
| Light lists | [Compute](../game/src/bangkok/clusters.ts) | [CPU](../game/src/bangkok/clusters-raster.ts), visiting only cells near each light |
| Light volume | Compute into an atlas | The same function in a fragment pass |
| Tyre ripples | [Atomic adds](../game/src/bangkok/ripples.ts) | [Additive blending](../game/src/bangkok/ripples-raster.ts) of one quad per wave front |

## Loading without stalls

[warm.ts](../game/src/city/warm.ts) runs its offscreen draws twice on WebGL2. The first pass only requests programs, so the browser can link them in parallel. The second draws with them. No program links during play in the cold speedrun check.

PlayCanvas 2.25 adds `app.precompile()`, but it stops drawing while it compiles. The game prepares later jobs while the current one is playing, so it keeps its own warm-up and stays on 2.24.4.

## Phones and the 300 MB limit

iOS ends Safari’s GPU process at about 300 MB on an iPhone 13 or 14 ([WebKit 335444](https://bugs.webkit.org/show_bug.cgi?id=335444), [field report](https://andersonmancini.dev/blog/endurance-racing-iphone-gpu-memory)). WebGL runs in that process too. On touch devices with WebGL2:

- [Residency](../game/src/world/residency.ts) keeps only the current job on the GPU. PlayCanvas holds the sources, so a parked job returns without rebuilding. The upload falls on the cut between jobs.
- Generated meshes store normals in a third of the space.
- Repeating material textures load at half size. Posters, signs and skies keep full resolution.

Peak engine-tracked memory for a complete speedrun on Low at 844 × 390:

| Job | Before | Now |
| --- | ---: | ---: |
| Preparing all three | 411 MiB | 193 MiB |
| Gutland | 411 MiB | 120 MiB |
| Line 10 | 411 MiB | 205 MiB |
| Bangkok | 411 MiB | 169 MiB |

“Before” is the full renderer without these measures. The test fails above 210 MiB. Tracked memory is not the process footprint. The game works on an iPhone 16 Pro, but older iPhones and the actual margin are unmeasured.

## Checks

| Command, from `game/` | Covers |
| --- | --- |
| `bun tests/webgl-parity.ts` | Compares both renderers in all jobs on High, the phone profile on Low and half-float targets on Medium. Compares the CPU wheat lists with the compute shader’s for the player and both mirrors. |
| `bun tests/renderer-choice-browser.ts` | iPhone, iPad and Mac selection, the crash mark, the software warning and the graphics report |
| `bun tests/first-speedrun.ts --webgl2` | A cold speedrun with live input that must match the reference trace |
| `bun tests/first-speedrun.ts --phone` | The same on the phone profile, with the memory limit |
| `bun test tests/shaders/glsl.test.ts` | Translation rules |

## Measured on 21 December 2026

Apple M5, Chrome 159, 1920 × 1080 High, sound on, shader cache disabled.

- **Speedrun.** All 72,510 ticks match the reference. Median 16.7 ms and p99 16.8 ms in every section, one 33.4 ms frame in Bangkok, nothing over 50 ms. Preparation took 1.9–2.9 s. This is the best run, see below.
- **Bangkok has little headroom.** On 22 December the merged build, on a rested fanless MacBook Air, dropped about 28 of 3,170 Bangkok frames. After an hour of tests, with other apps using the GPU, runs dropped about 40–300. One of eight failed the stall check with three stalls over 50 ms within a second. WebGPU held 60 fps on the same machine.
- **Picture.** Mean difference from WebGPU, averaged over 8 × 8 pixel blocks, is 0.3–0.9 of 255 on High and 0.03–0.18 on the phone profile.
- **WebGPU is unchanged.** Captures from before and after are identical or differ by rounding (56 dB PSNR or better).
- **Other browsers.** Firefox 162 on macOS drew Line 10 and Bangkok on High. Safari in the iOS 26.5 simulator ran all three jobs without errors. Chrome’s Vulkan backend with SwiftShader drew both cities.

### Windows, 22 December 2026

One desktop with an RTX 5080 and an Intel UHD 770, Chrome 159 and Firefox 162.0.2, through Direct3D 11. Timings cover the opening seconds of a cold speedrun on Low with live input.

| Browser and card | Preparation | Median frame | Worst frame |
| --- | --- | --- | --- |
| Chrome, RTX 5080 | 8.6–11.8 s | 4.2 ms | 12.6 ms |
| Chrome, UHD 770 | 9.6–12.9 s | 16.6 ms | 25.1 ms |
| Firefox, RTX 5080 | 34.6 s | 4.2 ms | 12.5 ms |
| Firefox, UHD 770 | 35.9–37.6 s | 16.7 ms | 41.7 ms |

- No shader was linked and no hitch was recorded after preparation.
- **Firefox prepares slowly.** Opening Bangkok alone in practice takes 21–42 s, against 6–9 s in Chrome. Only players without WebGPU meet this.
- **Picture.** All 19 comparisons and the CPU wheat lists pass in all four combinations. Mean difference from WebGPU is 0.2–1.1 of 255 on High and 0.03–0.24 on the phone profile. At most five blocks exceed the limit in any picture, from rounding in a raindrop or window.
- **Not covered:** a full speedrun, both handovers and frame times on Medium or High.

### Players’ devices, 22 December 2026

These are players’ reports on the live build. No graphics reports, frame times or memory figures were collected.

| Device | Result |
| --- | --- |
| iPhone 16 Pro | Works |
| Linux desktop | Tried by a player, no problem reported. Graphics card and browser not recorded. |
| Android phone, probably PowerVR | **The whole phone crashes.** Model, system build and the moment of the crash are unknown. |

## Android crash

**The cause is unconfirmed.** The best lead is a [PowerVR driver bug](https://issuetracker.google.com/issues/541322087) on the Pixel 10 family. It hangs or crashes the browser’s graphics when a scene combines a shadow map with vertex colours, as Gutland and Line 10 do. Those reports describe the browser’s GPU process, not the whole phone.

- **Workaround elsewhere:** other developers stopped the crash by [turning shadow maps off](https://github.com/laanlabs/openPlan3D/pull/137) on this chip.
- **System update:** one developer reports that Android build `CP4A.261205.008.B3` from December [fixed it](https://github.com/mrdoob/three.js/issues/34311) on the phones they tested.
- **Every visit starts the same renderer again.** The game does not recognise the chip or remember a WebGL2 crash.

## Next

1. Fix the [Android crash](#android-crash):
   - Get the phone’s model and system build, and whether it crashed while loading or playing.
   - Turn shadow maps off on PowerVR.
   - Mark WebGL2 pages as well. After a crash, ask before starting again and use a mode without shadows. Save the last step reached, although a sudden reboot can lose it.
2. Make Bangkok cheaper to draw on WebGL2.
3. Shorten WebGL2 preparation in Firefox on Windows, then time a full speedrun there with `bun tests/first-speedrun.ts --webgl2`.
4. Retest WebGPU on iPhone when the [WebKit memory fixes](https://bugs.webkit.org/show_bug.cgi?id=329399) reach a public release.
5. If phones struggle on Low, try the engine’s temporal upscaling and check moving wheels for ghosting.
