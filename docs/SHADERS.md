# Shader reliability

**Status · 18 December 2026 · base `7e2f9d7`, uncommitted working tree**

[WebGPU renderer](WEBGPU.md) · [Performance targets](PERFORMANCE.md) · [Conventions](CONVENTIONS.md) · [Shared WGSL](../game/src/shaders/) · [Tools](../game/tests/shaders/)

Three Bangkok defects reached Windows Firefox 162 on Intel UHD 770 and all passed on the Apple M5. Naga translated two nested literal selections into HLSL doubles that the GPU could not run. Extrapolated occlusion at MSAA edges reached `sqrt` as a negative value and produced black specks. Narrow tile joints broke into dots in the distance. See [Bangkok on Firefox for Windows](WEBGPU.md#bangkok-on-firefox-for-windows).

This page describes the tools that catch those classes on the production WGSL, on every job and preset, without the original hardware. It records what has actually run and what remains unverified.

## What each check covers

Run every command from `game/` after `bun run build`. Browser checks drive the production build through [the shared Playwright harness](../game/tests/preview.ts).

| Command | Verifies | Fails or skips |
| --- | --- | --- |
| `bun test` | Includes [shaders.test.ts](../game/tests/shaders/shaders.test.ts) (the authoring lint on `src/`, the gate parsers, the corpus writer and the library sources) and [tooling.test.ts](../game/tests/shaders/tooling.test.ts) (speck detection at full resolution, gate coverage, storage formats, layout limits, matrix evidence, the Windows batch and verdict, and generated-file freshness). No GPU, browser, compiler or SSH. | Fails on any lint finding or regression |
| `bun tests/shaders/lint.ts` | The source-level [authoring rules](#authoring-rules) with file and line | Exit 1 on any finding |
| `bun tests/shaders/capture.ts` | Records every WGSL module, bind group layout and pipeline descriptor the browser receives on Low, Medium and High. Covers the watched speedrun through both handovers, Bangkok at 36 s and 2:23, and Practice in each job. Visits every camera and photo view. | Fails if a job, camera pose, photo view or warm-up is not reached, a pipeline fails or the device is never observed. Refuses to write into a foreign directory. |
| `bun tests/shaders/toolchain.ts status` | Lists the pinned compilers and whether each is installed | Shows `UNAVAILABLE` with the reason |
| `bun tests/shaders/compile.ts` | Runs the [gates](#compiler-gates) on every captured corpus in `.shader-corpus/` | Exit 1 on a failed gate or [void evidence](#evidence-checks). A gate whose tool is missing is `UNAVAILABLE` and printed under `UNVERIFIED`, never passed. `--require all` or `--require naga,tint,…` makes a missing tool exit 2. `--jobs` must be a whole number from 1 to 1024; an empty `--gates` or `--require` is refused. |
| `bun tests/shaders/fixtures.ts --require all` | Shows that each gate detects its defect class, using [negative fixtures](../game/tests/shaders/fixtures/) plus three controls: the fixed spray, the shared library and the live Water normals kernel | Fails if an expected failure is missed or an unexpected gate fails |
| `bun tests/shaders/library-browser.ts` | Runs [the shared WGSL](../game/src/shaders/) on the GPU against an independent CPU reference, through the [GPU harness](#gpu-harness) | Assertion failure. Set `WEBGPU_SOFTWARE=1` to use SwiftShader. |
| `bun tests/shaders/numerics-browser.ts high,medium,low` | The [numerical render checks](#numerical-render-checks) on real intermediate targets from every manual camera in all three jobs | Fails on invalid values, specks, nondeterminism, a repeated or missing camera, or flicker above the baseline. `--update-baseline` writes nothing if any other check fails. |
| `bun tests/shaders/trace-invalid.ts harvest 10 0 high` | Bisects visible mesh instances to find the materials that write invalid HDR values. Arguments are the job, seconds, camera presses and preset. | Diagnostic only |
| `bun tests/shaders/matrix.ts --browser chrome` | Runs `capture`, `numerics` and `library` on this machine's GPU and records which adapter did each suite's work | Fails if a suite fails or its own [hardware evidence](#hardware-matrix) is missing or does not match. Refuses `WEBGPU_SOFTWARE=1`, `WEBGPU_CORE=1`, a conflicting `WEBGPU_BROWSER` and inherited `WEBGPU_CHROME` or `WEBGPU_FIREFOX`. |
| `MATRIX_WINDOWS=user@host bun tests/shaders/matrix-windows.ts` | Runs the matrix on a Windows desktop for each browser and GPU cell | Exit 1 unless every step and cell passed. See [Windows](#windows-hardware). |

Generated output goes to `game/.shader-corpus/` and `game/.shader-reports/`. Both are ignored by git and Biome. Each compile report is a new timestamped directory with `report.json` and the translated HLSL, MSL, SPIR-V and DXIL disassembly. The capture writer replaces only the files listed in its own previous manifest and refuses a non-empty directory that lacks its marker.

A diagnostic names the module hash, the PlayCanvas shader name, the entry point, the capture phase and the `src/` files that define the module's functions, and quotes the failing WGSL line. Example: `naga-spirv 3640fdcbfe285954 (Tyre wave fronts) compute:main [src/bangkok/ripples.ts] (low/speedrun/bus, …)`.

## Compiler gates

| Gate | Pipeline | Checks |
| --- | --- | --- |
| `naga`, `tint` | Whole-module validation | WGSL parse, types and uniformity |
| `naga-hlsl`, `tint-hlsl` | HLSL, then DXC `-HV 2018 -Ges` | DXIL feature list and `double` IR. FP64 and int64 always fail. Any unreviewed DXIL feature fails. |
| `naga-msl`, `tint-msl` | MSL, then `xcrun metal -std=macos-metal2.4 -c` | Metal compilation |
| `naga-spirv`, `tint-spirv` | SPIR-V, then `spirv-val --target-env vulkan1.1` | Validation and `OpCapability` scan for Float64, Int64, and Float16/Int16 without `shader-f16` |
| `bindings` | Tint reflection against the captured bind group layouts | Resource kind, sample type, dimension, multisampling, storage access, **storage texture format** and stage visibility. Per-stage counts of the resources each entry point uses against the WebGPU default limits. Reflection runs with `--format wgsl` and must exit 0. A pipeline with an `auto` layout is compared with nothing, because its layout is derived from the shader. A missing or unrecorded explicit layout fails. |
| `limits` | Static analysis of modules and descriptors | Inter-stage locations, colour bytes per sample, vertex buffers and attributes, dynamic buffers and workgroup size against the **WebGPU default limits**. On each explicit pipeline layout, every entry visible to a stage counts towards that stage's uniform buffer, storage buffer, sampled texture, sampler and storage texture limits, across all groups and whether or not the shader uses it, as `createPipelineLayout` validates. An unrecorded group or an unreviewed resource kind fails. PlayCanvas requests the adapter's maximum, so a capture on a large GPU cannot hide an overrun. |
| `features` | `enable` directives | Each enabled feature must be among the capture device's features |

### Evidence checks

Each corpus must be usable evidence before its gates mean anything. `compile.ts` adds a failing `evidence` result when:
- the corpus has no modules or no pipelines, the capture never saw device creation, or a pipeline lacks a recorded vertex, fragment or compute module;
- the browser failed to create a pipeline (`failure` in the manifest), even if the capture was written;
- a selected gate did not report exactly once on each of its subjects: every module for `naga`, `tint` and `features`, every stage use for the translation gates and `bindings`, and every stage use and pipeline for `limits`. An unavailable gate reports once. `--jobs 0` used to leave the pooled gates with no results and pass; it is now refused, and the coverage check catches any other gap.

`fixtures.ts` applies the same checks to each fixture and counts only the expectations it actually detected.

The options follow the browsers:
- **Naga, as Firefox uses it:** `Restrict` bounds checks for index, buffer and image loads, as wgpu-hal applies without robust access. SPIR-V 1.3, which wgpu emits on Vulkan 1.1. HLSL shader model 6.2 with `-enable-16bit-types` on a device with `shader-f16`, because wgpu-hal passes that flag for every shader, otherwise 6.0.
- **Tint, as Dawn uses it:** `--rename-all`, which Dawn applies so WGSL names cannot collide with MSL or HLSL builtins. Shader model 6.2 only for modules that enable `f16`.

### Pins and prerequisites

[toolchain.ts](../game/tests/shaders/toolchain.ts) builds into `SHADER_TOOLS_DIR`, by default `~/.cache/wootsgame/shader-tools`, and stamps each binary with its source revision. A binary without the matching stamp counts as unavailable. Set `NAGA`, `TINT`, `DXC` or `SPIRV_VAL` to use another build; the report marks it as an override.

| Tool | Pin | Build |
| --- | --- | --- |
| Naga 30.0.0 | wgpu `4fe54b02`, vendored by Firefox 162.0.1 | `cargo install naga-cli`. Needs Rust 1.95, installed through rustup with `RUSTUP_HOME` inside the tools directory. The default toolchain is untouched. |
| Tint, spirv-val | Dawn `chromium/8154` at `0538bada`, matching Chrome 159 | CMake and Ninja from a private Python virtual environment. Dawn's own dependency script fetches its submodules. |
| DXC | v1.9.2609 at `01b62ad4` | Linux and Windows releases are checked against a pinned SHA-256. macOS builds the same tag from source. |
| Metal | System `xcrun metal` | Needs Xcode with the Metal Toolchain component (`xcodebuild -downloadComponent MetalToolchain`) |

`bun tests/shaders/toolchain.ts install naga tint dxc` builds what is missing. Expect the Dawn and DXC source builds to take tens of minutes and several gigabytes. Nothing is installed system-wide apart from the optional Metal component.

## Capture profiles and real hardware

PlayCanvas changes the WGSL with the device's features and WGSL language features. On the M5, Chrome exposes `subgroups`, and 256 of 258 modules differ from a capture that requests no features. Gate the corpus each browser actually receives:

| Profile | How | Represents |
| --- | --- | --- |
| `chrome-hardware-full` | `bun tests/shaders/capture.ts` | Chrome with every adapter feature |
| `chrome-hardware-core` | `WEBGPU_CORE=1 bun tests/shaders/capture.ts` | No optional features, default limits |
| `--device-profile tests/shaders/devices/firefox-162-macos.json` | Chrome requests only the recorded features and exposes only the recorded WGSL language features | Firefox 162 on macOS |
| Real Firefox | `WEBGPU_BROWSER=firefox [WEBGPU_FIREFOX=path] bun tests/shaders/capture.ts --profile firefox-…` | Firefox in a window. Headless Firefox 162 offers no WebGPU adapter. |

Gate each corpus with the gates its browser's compilers run. A Chrome corpus captured with every feature contains `enable subgroups` and `requires subgroup_id`, which Naga rejects even though Firefox never receives them:

```sh
bun tests/shaders/compile.ts --corpus .shader-corpus/chrome-hardware-full --gates tint,tint-hlsl,tint-msl,tint-spirv,bindings,limits,features
bun tests/shaders/compile.ts --corpus .shader-corpus/firefox-162 --require all
```
| `WEBGPU_SOFTWARE=1` | SwiftShader | A software device. Correctness only. |

A capture is evidence about WGSL and descriptors only. It does not show that a GPU can run the result. Pipeline creation and rendering on the target GPU need the [hardware matrix](#hardware-matrix).

## Numerical render checks

[numerics-browser.ts](../game/tests/shaders/numerics-browser.ts) freezes the clock from browser startup, because the menu advances the world's sun and wind with real time. It keeps the clock frozen between jobs, advances each job to a fixed pose and checks every manual camera:
- **Harvest:** 10 s, driving forward. Chase, cab and high: three cameras.
- **Line 10:** 20 s into its demonstration. Cab, high, scenic, saloon and chase: five cameras.
- **Bangkok:** the first train at 36 s. Cab, high, scenic and chase: four cameras.

The demonstrations start under the replay director, whose first pose duplicated a manual camera (Line 10's was scenic, Bangkok's was high) and left Line 10's saloon and both chase cameras unmeasured. One press of C now leaves the director, and the cameras are named in the order `nextCamera` in `main.ts` cycles them. Each camera must have a pose (position, rotation and field of view) unlike every other, `Player` must be the only camera drawing to the canvas, and one more press must return to the first camera.

For each camera it checks:
- **Determinism.** Each job first renders two real frames at the frozen time. Then, for each camera, two fixed settling draws precede two sampled renders of the frozen frame, which must match byte for byte at the canvas's own resolution. All four draws run in one task: awaiting the GPU queue between them let the app's own tick run `update` and made the first sampled draw differ more often. Nothing is retried, and a failure reports how many channels differ and by how much. Without this setup, the first draws after loading differed in some fresh sessions: once in four on Medium (34,037 channels, by up to 50 levels), and on Low Gutland's chase camera (about 2,800 channels, by up to 26) even with the synchronous draws. On Windows with a verified NVIDIA adapter at High only, two renders may differ by one level in at most min(64, channels ÷ 100,000) channels: Chrome 159 and Firefox 162 on an RTX 5080 differed by one level in 1–16 channels of 8.3 million, mostly in Bangkok, cause not yet found. The adapter must disclose NVIDIA, or, in Firefox, which discloses no vendor, `matrix.ts` must expect it (`SHADER_MATRIX_VENDOR`, with `WEBGPU_HARDWARE=1`) and then prove it from committed GPU memory. Every tolerated frame is listed and counted in the final line; everywhere else frames must match exactly ([determinism.ts](../game/tests/shaders/determinism.ts)). When the two renders differ, specks are counted in both, and the log names the scanned render targets that change between two further renders.
- **Domains.** The colour channels of HDR radiance targets (`SceneColor`, its half-size copy, bloom levels, volumetric fog, planar reflections, frontage and carriage captures, and the RGB of the Bangkok light volume) must be finite and non-negative. `SceneLinearDepthTexture` must also be finite and non-negative. Alpha is never treated as radiance: the light volume stores a signed weight there.
- **Specks.** Pure black pixels with bright neighbours after tone mapping, counted on the canvas at its own resolution. A 960 × 540 copy used to be scanned, which loses a single black pixel: a test proves one black pixel at (500, 400) on a white 1920 × 1080 frame is found.
- **MSAA edges.** Eight sub-pixel camera rotations on Medium and High from every camera, rescanning `SceneColor` and the canvas each time.
- **Temporal stability.** The mean absolute second difference of luminance over nine quarter-pixel rotations, on a 960 × 540 copy so its scale matches the baseline. It must stay within 1.25× + 0.3 of [the M5 baseline](../game/tests/fixtures/shader-numerics.json). `--update-baseline` replaces this renderer's entries for the measured presets, drops poses that no longer exist and prints every change. It writes nothing if any other check fails. `SHADER_FLICKER_BASELINE=off` only reports, which the matrix uses on other GPUs.
- **Resolution and sharpening.** In Bangkok on Medium and High, from the chase camera, sustained 34 ms frames drive the real controller to 90% and 80%, and the checks repeat at each size. Adaptive resolution runs only in Bangkok.
- **Negative control.** From Bangkok's chase camera at full scale, nearest filtering without mipmaps on every sampled map must raise flicker by at least 1.1× at the same pose, canvas and scene size. The filters are restored afterwards and checked.

Low renders no float targets in Gutland or Line 10 and has no `SceneColor` anywhere, so on Low only the canvas checks (specks, determinism, flicker) and Bangkok's five float targets apply.

## GPU harness

The library test and the six TypeGPU parity suites (water normals, wind, BRDF, daylight, night and emitters) share [gpu-harness.ts](../game/tests/shaders/gpu-harness.ts). `runKernels(input, kernels)` opens a blank page on the preview origin and requests one adapter and device. It uploads the input once to a read-only storage buffer at `@group(0) @binding(0)`, and gives each kernel its own output at `@binding(1)`: a storage buffer, or a write-only `rgba8unorm` storage texture. It runs one dispatch per kernel and reads the bytes back. It fails on any compilation error or on any validation, out-of-memory or internal error scope, destroys every buffer, texture and the device, and prints the adapter evidence line.

Each suite keeps the production helpers it tests as inputs, its own test-only reference code and its own assertions. Comparisons now run in Bun on the returned bytes instead of inside the page. Case counts and results are unchanged on the M5 and SwiftShader: 11,013 library cases, 64,256 distinct water texels, 4,096 wind cases, 2,050 BRDF cases, 3 × 3,000 daylight cases, 5 × 3,000 night cases and 216 emitter values.

## Authoring rules

The same WGSL also runs on WebGL2 through a [translator](WEBGL2.md#one-shader-source). Follow its short list of extra rules.

Use [the shared WGSL](../game/src/shaders/). Each module has an include guard, so several chunks can include it. The numerical helpers `painted`, `painted3`, `painted4`, `radiance` and `normalizeOr` are typed TypeGPU functions in [gpu/numerics.ts](../game/gpu/numerics.ts), generated into `src/shaders/numerics.generated.ts`. The line functions `lineIntegral`, `lineCoverage` and `gridCoverage` are typed in [gpu/filtering.ts](../game/gpu/filtering.ts), generated into `src/shaders/filtering.generated.ts` and wrapped in the `WOOT_LINES` guard by [filtering.ts](../game/src/shaders/filtering.ts). [numerics.ts](../game/src/shaders/numerics.ts) wraps each group in its include guard as a plain template literal, so the bundler drops helpers no shader uses. `radiance` and `normalizeOr` have no production consumer yet and stay out of the production bundle.

- **Painted attributes.** Vertex colour, painted occlusion and masks live in [0, 1]. With MSAA a pixel centre can lie outside its triangle, so the interpolant extrapolates. Read them through `painted`, `painted3` or `painted4`. Comparing a categorical code is allowed. PlayCanvas's own diffuse chunk already saturates vertex colour; custom chunks do not.
- **Domain functions.** Never pass a raw varying to `sqrt`, `inverseSqrt`, `log` or `pow`. Bound it to its domain first. The same holds for `1.0 - abs(…)` of a normalized component or dot product: f32 rounding can take it just past 1, and `pow` of a negative base is NaN. Clamp the base, or cube it by multiplication from a clamped value, as the Bangkok carriage glass now does.
- **Radiance.** Light written to an HDR target is never negative. Apply `radiance()` where a model can predict negative light, not as a blanket clamp at the end.
- **Directions.** Use `normalizeOr(v, fallback)` for vectors that can degenerate. It guards the `inverseSqrt` operand, because `select` evaluates both branches.
- **FP64.** Measured with Naga 30 and DXC 1.9, FP64 appears only where two scalar-literal `select`s meet: as both value arguments of another `select`, or joined by `+ - * /`. A single literal `select` beside a literal or an f32 value folds to f32. **An `f` suffix does not help**, because Naga writes literals without one. Pair the values in vectors, as the [spray](../game/src/bangkok/spray.ts) does.
- **Lines, grout and seams.** Use `lineCoverage(x, width, footprint)` or `gridCoverage`. Take the footprint from `fwidth` or `abs(dpdx) + abs(dpdy)` in uniform control flow, before any branch. Take it from the coordinate before a running-bond offset, since `floor` jumps make its derivative spike. Coverage is the exact box-filtered mean, so distant joints fade to their density instead of breaking into dots.
- **Derivatives.** Never take a derivative inside control flow that depends on a varying. Tint rejects it, but Naga 30 accepts it. Only running both front ends catches it.
- **Uniform matrices.** To read a column from a WGSL `mat3x3f` uniform, multiply by a basis vector. Direct column indexing in the [Bangkok lamp shader](../game/src/bangkok/lamps.ts) caused iOS 26 WebKit to pass a packed Metal vector into `dot` without unpacking it.
- **Bindings and limits.** Stay within the WebGPU default limits. The `limits` and `bindings` gates enforce them, even though PlayCanvas requests more.

[lint.ts](../game/tests/shaders/lint.ts) enforces the painted, raw-varying, FP64 and uniform matrix rules on `src/`. Each rule has a test built from the original defect. The FP64 rule reads each file whole, with comments blanked, so a selection split across lines (or with whitespace before its parenthesis) is still found and reported at the line where the combining `select` or operand starts. The compiler gates remain authoritative for everything the lint cannot see.

The library tests now run 11,013 GPU cases, measured on the M5 and SwiftShader. On the line functions they check:
- values stay in [0, 1] for every width and footprint;
- the results match a numerically integrated ideal pulse;
- the result equals the line width exactly for integer footprints;
- box filtering preserves the mean density over a period;
- near x = 4096 there is no error beyond f32 rounding of the input coordinate;
- the sign of the footprint does not matter;
- a zero footprint uses the 1e-4 minimum and stays within 1e-4 of the ideal pulse inside and outside a line;
- a 0.02-wide seam moving in 0.004 steps under footprints of 0.25 and 0.02 changes by at most step ÷ footprint per step, and peaks at 0.08 and 1, its full filtered strength;
- grids with very different footprints per axis (0.01 against 3, 2 against 0.003, 0 against 0.6) match the reference union of both axes.

On the numerical helpers they check:
- `painted` and `painted3` with scalar and vector values extrapolated below 0 and above 1;
- the bike path: `painted4`, then `0.085 + 0.915 · sqrt(a)` with alpha at −0.3, 0.25 and 1.7 (exactly 0.085, 0.5425 and 1);
- `radiance`, which removes negative light and passes 7.5 and 65,000 unchanged;
- `normalizeOr`: zero and 5e-7 vectors return the fallback exactly, as given even when it isn't unit length; 2e-6, unit and 1,000-long vectors normalise within 1e-6.

**Consumers:**
- **Gutland:** field surface, reflected crop, village paint and the Wildflowers sun response use `painted`; the barn wall joints use `gridCoverage`.
- **Line 10:** stone paint, the window code, asphalt and pavement albedo, and the traffic pigment use `painted`; the stone course and slate seams use `gridCoverage`.
- **Bangkok:** the bike uses `painted4`; the tile grout uses `gridCoverage`.

`normalizeOr` has no consumer yet.

### Engine extension points

Never read an engine chunk with `ShaderChunks.get` and rewrite its source at runtime. A string that fails to match silently changes or breaks a pass. The [pinned PlayCanvas patch](../game/patches/playcanvas@2.24.4.patch) adds two named WGSL hooks, identically in the release, debug and profiler builds. Both are empty by default, so materials that leave them unset compile as before. Set them through [extensions.ts](../game/src/world/extensions.ts):

- **`transformWorldPositionVS`**, set by `displaceWorldPosition(material, declarations, displacement)`. Runs in `evalWorldPosition` just before it returns `posW`, in every vertex pass including shadows and depth. `localPos`, `vertexPosition` and `modelMatrix` are in scope. Module-scope declarations (uniforms, private variables, varyings and helpers) go to PlayCanvas's `litUserDeclarationVS`, which precedes the transform. The helper refuses a material that already declares vertex code there.
- **`lightShadowAttenuationPS`**, set by `attenuateShadows(material, code)`. Runs in each shadowed light after its shadow is resolved. `shadowAttenuation` starts as that shadow and scales `dAtten` exactly once. The raw `shadow` still drives diffuse transmission and shadow catchers.

Users:
- **Gutland:** grass, wheat, chaff, verge and poplar foliage use the vertex hook; every lit field material uses the cloud-shadow hook.
- **Line 10:** materials use the light hook to read the shadow as `visibility`.

Verification on the M5 with Chrome 159, on the production build:

- **Install.** A clean `rm -rf node_modules && bun install --frozen-lockfile` applies the patch. The patch keeps every original hunk and appends 132 lines for the nine new file sections.
- **Images.** The Line 10 shots at 0, 15, 59, 124 and 163 s are byte-identical before and after. In every default Gutland shot from `tests/look.ts`, at most 0.056% of pixels (at most 1,167) have a channel that differs by more than six levels. The largest difference is 66 levels, and mean luminance is unchanged. By the same measure, repeating the after-capture was identical except in 01200-chase and 06120-cab, which vary by about 800 pixels between identical runs. The remaining differences are scattered on grass, trees and fences, consistent with compiler-level differences in the generated sway helpers, though this was not proven.
- **`bun run handover` (High, then Low).** Passed. 147 and 123 asynchronous background render requests, four compute pipelines, one request in flight at most, zero failures, zero synchronous warm-up requests and no loading frames. The Low run had one isolated 183.3 ms frame at 00:01.050.
- **Cold speedrun.** A fresh Chrome profile with the shader disk cache disabled started the speedrun immediately on Low with sound, music and keyboard input. It reproduced 09:40.592, every command, stop and district split, 110 close passes and zero impacts. 34,832 frames averaged 59.99 fps, with median, p95 and p99 of 16.7, 16.8 and 16.8 ms. Every job opening and the bike handover stayed at or below 16.8 ms. Boarding the bus had one 33.4 ms frame. One isolated 83.4 ms interval occurred in the field at 2:01.358, with no pipeline creation; it was recorded, not chased.

`bun test` fails if `src/` calls `ShaderChunks.get` or overrides `transformVS` or `lightFunctionLightPS`. It also checks that every installed engine build carries both hooks with empty defaults.

## Hardware matrix

[matrix.ts](../game/tests/shaders/matrix.ts) runs on the machine under test. A power-preference hint never counts as evidence. Each suite is judged on its own evidence:
- **Adapter line.** Every browser session prints one `GPU_EVIDENCE` JSON line from [preview.ts](../game/tests/preview.ts): the Playwright browser and version, plus the vendor, architecture, description and fallback status of the adapter that did the work. For the game, that is the adapter PlayCanvas created its device from. For the GPU harness, it is the harness's own adapter. Each suite needs at least one line. Every line must come from the requested browser, report `fallback: false` (an undisclosed status fails), and report the expected vendor whenever it discloses one.
- **Windows:** [gpu-evidence.ps1](../game/tests/shaders/windows/gpu-evidence.ps1) samples the GPU memory committed by the processes started from the browser copy, per adapter LUID, about every second, tagged with the running suite. It maps each LUID to its adapter through DXGI, which also flags the software Microsoft Basic Render Driver. For each suite, the adapter with the most committed memory must be hardware, above 16 MiB and match `--expect`. Each suite's ranked LUIDs, descriptions and peak MiB are kept in `matrix.json`. Each browser session holds its device for six seconds so that even the short library suite is sampled.
- **macOS:** `--expect` defaults to `apple`. `system_profiler` must list exactly one GPU from the expected vendor. Chrome discloses `apple`; Firefox 162 discloses only `isFallbackAdapter: false`, measured on the M5, so the single GPU decides the vendor.

`matrix.json` records `passed`, the presets, sessions and, per suite, the exit code, problems and adapter lines.

### Windows hardware

A non-interactive SSH session gets no hardware WebGPU. [matrix-windows.ts](../game/tests/shaders/matrix-windows.ts):
- Reads the host and key from `MATRIX_WINDOWS`, `MATRIX_SSH_KEY` and `MATRIX_SSH_ARGS`, with strict host-key checking. No host details are tracked.
- Validates every cell, suite, preset, session and timeout before anything reaches the batch file. It also refuses a work directory, Bun path or browser copy with characters `cmd.exe` treats specially, and a browser copy outside the work directory.
- Copies the production build, tests and sources into a fresh `%TEMP%\woots-matrix-<time>` directory.
- Downloads Bun 1.4.5 there and checks its SHA-256.
- For each cell, copies the installed browser into that directory and sets a `UserGpuPreferences` value for the copy's path only ([setup.ps1](../game/tests/shaders/windows/setup.ps1)). The installed browsers' own preferences are never changed.
- Runs everything through a one-off, limited, interactive scheduled task in the signed-in session. Each browser run uses a fresh Playwright profile. The batch writes `install.status` and one `<cell>.status` with each step's exit code, skips the cells if the install fails, and writes `finished.txt` last.
- Exits 0 only when the batch finished before `--timeout`, the install and every cell exited 0, and every cell's `matrix.json` passed, is internally consistent and names the requested browser, GPU, suites, presets and sessions. A missing or garbled status, a missing or malformed report, or a failed cleanup also exits 1.
- Afterwards, [cleanup.ps1](../game/tests/shaders/windows/cleanup.ps1) removes the task, the preference values it recorded, the processes running from the work directory and the directory itself, then reports what remains. It refuses names outside the `woots-matrix-*` pattern. `--keep` skips cleanup. Cleanup also runs after a failure.

[tooling.test.ts](../game/tests/shaders/tooling.test.ts) checks the selection validation, the batch file and every verdict path above without SSH. Its last hardware runs were the [WebGL2 checks](WEBGL2.md#windows-22-december-2026) on 22 December 2026.

A full four-cell run with capture on all presets takes hours. Use `--cells`, `--suites` and `--presets` to keep runs short.

## Measured results

The **corpora** below were captured at `8559388` plus the capture tooling, **before** the shared library, the `painted` fixes and the filtering changes. Their gate results describe that WGSL. Those full corpora have not been recaptured since. After the Bangkok night migration, a Chrome High practice capture on the M5 using Firefox 162's feature profile (183 modules, 156 pipelines) passed all eleven gates; the shared library and the live Water normals kernel also pass every gate as fixture controls. Real Firefox and Windows were not retested.

| Corpus | Modules / pipelines | Gates |
| --- | --- | --- |
| Chrome 159, M5, all features | 258 / 244 (4 compute) | All Tint gates, `bindings`, `limits` and `features` pass. The Naga gates fail on `enable subgroups`, which Firefox never receives. |
| Chrome 159, M5, core | 258 / 244 | `requires subgroup_id` stops Naga. Every pipeline was created under default limits. |
| Real Firefox 162.0.1, M1 Pro, in a window | 258 / 245 | **All 11 gates pass.** 260 stages. |
| Chrome emulating Firefox 162 | 258 / 244 | All 258 module hashes are identical to real Firefox. One extra Low field pipeline appeared only in Firefox. |

**Fixtures:**
- Every expected failure is detected: FP64 nested selects, a binding mismatch (buffer type, sample type, visibility), a storage texture written as `rgba16float` but laid out as `rgba8unorm`, 17 fragment-visible sampled textures across two groups when the shader uses one, inter-stage overflow, a workgroup over 256 invocations, 48 colour bytes per sample, `f16` without the feature, and a non-uniform derivative (Tint only, also as a failed Tint reflection in `bindings`).
- The fixed spray is a control and passes.
- The FP64 fixture reproduces `select i1 … double` and *"requires Double-precision floating point"* with the pinned Naga and DXC. Tint emits `f`-suffixed literals and needs none.

**Numerics on the M5, Chrome 159:**
- Before the `painted` fixes, Gutland High had 1–7 negative `SceneColor` values per frame at MSAA edges, down to −0.125. `trace-invalid.ts` and chunk bisection traced them to the Wildflowers response's raw vertex colour, and the remainder to other unbounded vertex-colour reads.
- With the corrected poses (18 December), frozen from startup, all 12 manual cameras pass on High, Medium and Low, at the full canvas resolution: 1920 × 1080 on High, 1788 × 1006 on Medium and 1144 × 643 on Low. Every frame is deterministic, every MSAA sweep step is clean, and there are no specks.
- Where an old pose matched a new camera, flicker agreed within 0.05 (largest: Low Gutland cab, 2.804 to 2.852). The old figures were Gutland's three cameras, Line 10's cab, high and scenic, and Bangkok's cab, high, scenic and its scaled chase. The old baseline's duplicate director entries and stale `scale-*` entries for Gutland and Line 10 are gone.
- The unfiltered control, now at the same pose and scale as its filtered measurement (Bangkok chase, full scale), raises flicker 1.59× on High, 1.72× on Medium and 1.57× on Low. The earlier 2.11× and 2.17× compared a full-scale director pose with an 80% chase frame.
- Bangkok's sweep reached 1728 × 972 and 1536 × 864 on High, 1609 × 905 and 1430 × 804 on Medium.
- The filtering changes left flicker unchanged or slightly lower.

**Images:** fixed captures of the original build against the new one:
- Bangkok at 10, 13, 33, 51, 89 and 148 s, every default Line 10 shot and every default harvest shot.
- Under 0.3% of pixels changed by more than six levels; mean luminance unchanged.
- The baseline was pixel-identical between runs.
- The changes sit on grout and seam edges, plus isolated pixels on alpha-tested Line 10 foliage whose cause was not investigated.
- These images predate the last Line 10 `painted` changes to asphalt, pavement, window codes and traffic.

**Windows RTX 5080, Chrome 159 and Firefox 162 (95d1991, 18 December):**
- High, manual scenic camera, Bangkok's first train at 36 s: MSAA sweep steps 4 and 7 each wrote one pixel of NaN RGBA in `SceneColor`, at (841, 34) and (842, 34). Firefox showed a black speck. Intel UHD 770 was clean.
- Mesh bisection in the production Chrome build isolated the carriage glass ([commuter.ts](../game/src/bangkok/commuter.ts)). There |ray.z| of the normalized eye ray is within 1e-8 of 1, measured on the M5 at the same pixels. `pow(1.0 - vn, 3.0)` is NaN once rounding takes `vn` past 1.
- The fix computes `max(1.0 - vn, 0.0)` and cubes it by multiplication. On the M5, seven Bangkok shots (33, 36 from four cameras, 51 and 89 s) are pixel-identical before and after. High numerics pass against the existing baseline, and the Bangkok renderer is 74,911 of 75,000 bytes. `bun run handover` passed (147 background requests, zero failures, no frame over 50 ms). `QUICK=1 first-live.mjs` reproduced 09:40.592 with 110 close passes and zero impacts. One 33.4 ms frame came at the bus start, as before.
- Windows Firefox on the UHD 770 took 10.6 s from navigation to its first drawn frame, past the harness's 10 s. Windows hardware now gets 30 s for startup only; frame and interaction limits are unchanged.
- `tooling.test.ts` checks the glass source and the clamped term just above 1.
- **Windows rerun with the fix, standard matrix, adapters verified:** Firefox 162.0.1 on the UHD 770 at Low passed every view, startup included. Chrome 159 and Firefox 162.0.1 on the RTX 5080 at High both passed, including sweep steps 4 and 7 from the scenic camera at 36 s, with no non-finite or negative values and no specks. Firefox matched exactly throughout. Chrome used the one-level allowance in 4 of 14 comparisons (2–6 channels each). Once, the diagnostic showed `SceneColor` and `SceneColorHalf` changing; the cause is unproven.

**Library:**
- An earlier version of the library test, with 10,600 cases and before the `normalizeOr` guard and the numerical edge checks, passed on M5 Metal, SwiftShader and Firefox 162 on Windows with Intel UHD 770. The current 11,013 cases pass on M5 Metal and SwiftShader only, rerun through the shared harness on 18 December; Windows was not retested. The largest coverage error is 1.03e-3, within the reference's own sampling error.
- On Windows, Firefox's processes committed 1,020 MiB on the UHD 770 against 111 MiB on the RTX 5080.
- The Windows run predates the `normalizeOr` guard. Only the M5 has run the current library.

**Build budgets** passed at that point: the deferred Bangkok renderer measured 74,916 of 75,000 bytes, and the download before Bangkok 4,701,453 bytes. These are historical; for the current size see the `bun run build` row in the TypeGPU pilot table.

## TypeGPU pilot

One real compute pass is authored in TypeGPU: the texel encoding of Bangkok's **Water normals** kernel. It turns tyre crest heights into the wave slope map that [asphalt.ts](../game/src/bangkok/asphalt.ts) samples through `wheelWaves` to disturb the wet road and its reflections. The spray shares the upstream contact history, not this texture.

- **Vertex math:**
  - [gpu/wind.ts](../game/gpu/wind.ts) defines the dawn wave once, as `dawnWave`, and composes it into the typed `grassSway`, `wheatWind` (gust, twitch and wind, returned as a `WheatWind` struct) and `wheatBend`.
  - [gpu/sway.ts](../game/gpu/sway.ts) uses `dawnWave` for the verge and also holds the separate poplar foliage sway.
  - [sway.generated.ts](../game/src/world/sway.generated.ts) has one export per consumer, each resolved together so it carries a single `dawnWave`. The chunks call them from `transformWorldPositionVS`.
  - PlayCanvas keeps the uniforms, the crop and track texture sampling, the near and far variants, clipping and harvesting.
  - The helpers keep the original coordinate spaces, timing and operation order.
  - ESLint checks the shader sources; `tsc` checks the generator and preload.
- **Source:** [gpu/water-normal.ts](../game/gpu/water-normal.ts) is a typed `tgpu.fn` with `'use gpu'`. It takes five i32 crest samples and keeps the neighbour differences in i32 before conversion, as the original did.
- **Generation:** `bun run gpu:generate` loads `unplugin-typegpu` through a [Bun preload](../game/gpu/preload.ts) scoped to `gpu/`. It resolves the helper with `tgpu.resolveWithContext` and strict names, and fails if the helper declares any resource. It then applies the same local renaming and whitespace compaction the build applies to Bangkok's own WGSL, and writes [water-normal.generated.ts](../game/src/bangkok/water-normal.generated.ts).
- **Integration:** [ripples.ts](../game/src/bangkok/ripples.ts) splices that static string into the existing PlayCanvas kernel. PlayCanvas still owns the declarations, the `main` entry point, the 8 × 8 workgroups, the 64 × 96 dispatch, binding, warm-up and recovery.
- **Runtime cost:** none from TypeGPU. The game never imports it, and no TypeGPU code appears in the production chunks.
- **Dependencies:** dev-only and pinned in `game/`: `typegpu` 0.12.12, `unplugin-typegpu` 0.12.9, `eslint-plugin-typegpu` 0.12.1, ESLint 9.39.5.

| Check | Result |
| --- | --- |
| `bun run gpu:check`, run by `bun run build` and `bun test` | The committed WGSL equals a fresh generation. Both commands only read. After editing a source in `gpu/`, run `bun run gpu:generate`. |
| `bun run lint` | Biome, plus ESLint with the TypeGPU recommended rules on the `'use gpu'` shader sources (`gpu/water-normal.ts`, `gpu/sway.ts`, `gpu/wind.ts`, `gpu/numerics.ts`, `gpu/filtering.ts`, `gpu/brdf.ts`, `gpu/daylight.ts`, `gpu/night.ts`), with warnings failing. A deliberate `Math.min` triggered `typegpu/no-math`. typescript-eslint does not support TypeScript 7, so those shader sources contain no type syntax and ESLint's default parser reads them. The generator and preload use type syntax and are checked by `tsc` only. |
| `bun tests/shaders/water-normals-browser.ts` | A test-only copy of the original kernel and the live candidate run on identical 512 × 768 crest data: borders, zero rows, signed impulses, smooth waves, random values and i32 extremes. **All 1,572,864 bytes match, over 64,256 distinct texels**, on the M5 hardware adapter and on SwiftShader, which reports itself as a fallback. |
| `bun tests/shaders/wind-browser.ts` | Each generated export (verge, grass and wheat) runs unmodified in its own kernel beside the inline expressions it replaced. 4,096 cases with world coordinates up to ±200 m, times from 0 to 3,600 s and edge heights, fades and seeds. **All bit-identical**, on the M5 hardware adapter and on SwiftShader. `bun test` also checks that each export carries exactly one `dawnWave` and that the wave constants appear nowhere else in the sources. |
| `bun tests/shaders/brdf-browser.ts` | Bangkok's GGX BRDF (`oneMinus5`, `fresnel`, `highlight`) is typed in [gpu/brdf.ts](../game/gpu/brdf.ts) and generated, compacted, into `src/bangkok/brdf.generated.ts`. [brdf.ts](../game/src/bangkok/brdf.ts) keeps `lampGlint` as handwritten glue around `toLamp` and `overhead`. `highlight` returns zero when the view and light directions are exactly opposite, where the half vector is undefined; normal cases still use `normalize(v + l)` unchanged. The exact shipped functions ran beside test-only copies of the previous code on 2,050 cases: head-on and grazing, roughness 0.03 to 1, point and finite sources (angular radius 0 to 0.48), metal and dielectric f0, and HDR peaks up to 4.41e3. **All bit-identical** on the M5 hardware adapter and on SwiftShader. One extra case, exactly opposite directions, skips the reference because `normalize(0)` is undefined, and returns exactly zero. Just outside the guard (opposite x, y = 1e-3, n·l > 0) the result is finite, non-zero and identical. |
| `bun tests/shaders/daylight-browser.ts` | The dawn daylight shared by Gutland and Line 10 is typed in [gpu/daylight.ts](../game/gpu/daylight.ts) and generated into `src/world/daylight.generated.ts`. Three exports: `skyWGSL` (`skyCoordinates`, `heavensColour` and `sunRays`, used by `heavens` and `rays` in [sky.ts](../game/src/world/sky.ts)); `fieldAirWGSL` (`fieldHaze` and `fieldAir`, used by Gutland's `air`); and `cityAirWGSL` (`cityHaze` and `citySunlight`, used by Line 10's `atmosphere`). The chunks keep the panorama sampling, the shadow and mist marches, the noise call and the `#if` switches. Where the old angles are undefined or ill-conditioned, the inputs are replaced before `atan2` and `normalize`: whenever the squared length of the `atan2` input pair, or of the sun's horizontal heading, is below 1e-12. This covers the pole, looking straight at the sun and a vertical sun. The angle is then 0, or the fallback heading is used, and the result is finite. Every other direction evaluates the original expressions unchanged. Each export ran unmodified in its own kernel beside test-only copies of the previous expressions, on 3,000 cases each: back seam on both sides, near the pole, horizon and below, haze from 0 to 3,000 m, heights from −100 to 300 m and HDR colours up to 40. **All bit-identical** on the M5 hardware adapter and on SwiftShader. All 8 undefined-angle cases give finite results, and the back seam reaches its full blend on both sides. **In production**, against a baseline captured before the build: Line 10's five shots match except bus-163-0, where two pixels each differ by one level in one channel. Among Gutland's default shots, only 06120-cab and 10416-cab have pixels with a channel more than six levels apart (789 and 1,133 respectively). 06120-cab varies by about that much between identical runs; the 10416-cab differences are sparse pixels in the wheat, cause unproven. High numerics, `bun run handover` and the QUICK cold live run pass. Pre-Bangkok JS grows by 910 bytes, to 492,372; the Bangkok renderer was then unchanged at 74,754 (historical; see the `bun run build` row for the current size). |
| `bun tests/shaders/night-browser.ts` | Bangkok's monsoon sky, district haze, neon scattering steps and neon colour are typed in [gpu/night.ts](../game/gpu/night.ts) and generated, compacted, into `src/bangkok/night.generated.ts`. [light.ts](../game/src/bangkok/light.ts) keeps the panorama sample, `viaductCover`, the `glowAt` march (one sample on Low, three otherwise), the early-outs and the palette constants, which the neon helper receives as parameters so `amber` and the rest have one definition. At either pole the `atan2` inputs are replaced before evaluation whenever `x² + z² < 1e-12`, giving u = 0.57. Each export ran unmodified beside test-only copies of the previous code, in five kernels of 3,000 cases each: sky colour and sky coordinates separately on unit directions including the +Z seam; haze on both scattering paths across districts, viaduct cover, near and far, low and high, with HDR inputs up to 60; and neon. **All bit-identical** on the M5 hardware adapter and on SwiftShader. Both poles are finite at u = 0.57. **In production**, against a baseline captured before the build, all nine Bangkok shots are pixel-identical. A High practice capture with Firefox 162's features passes all eleven compiler gates. High numerics, `bun run handover` and the QUICK cold live run pass. |
| Production field captures after sharing the wind, against the previous build (`tests/look.ts`, every default shot) | At most 0.045% of pixels have a channel more than six levels apart, by at most 51 levels, with mean luminance unchanged. The differences are scattered pixels in the grass. In isolation the helpers are bit-identical, so this points to compiler differences in the full shaders; not proven. `bun run handover` passed with 147 background requests, zero failures, no waits and no frame over 50 ms. `QUICK=1 first-live.mjs` reproduced 09:40.592 with 110 close passes and zero impacts. Openings, handovers and the crossing ran in real time with no frame over 33.4 ms and no loading frames. |
| `bun tests/shaders/fixtures.ts --require all` | The live kernel with the generated helper passes all 11 gates, including the DXIL FP64 check |
| `bun tests/lighting-browser.ts` | In the game, the wave map has 30,513 disturbed texels while traffic moves at 10 s and 8,319 once it has stopped at 36 s, the same counts as before the pilot. The test requires waves while moving, fewer once stopped, and new waves once traffic moves again. The wave restore after a device reset belongs to `bun tests/webgpu-browser.ts`, which was not run for the pilot. |
| `bun run build` | **Current:** the deferred Bangkok renderer measures 74,911 of 75,000 bytes, leaving 89, after the carriage glass clamp (+5); JS before Bangkok is 492,373 bytes. Before that it measured 74,906 after the [typed emitter layout](#typed-emitter-layout) (+34 bytes), and before that it measured 74,872 after the night helpers. Two build-time rules made room: the generator prints a long night-helper decimal as the shortest decimal with the same f32 value, but only when the decimal is exactly an f32; and the Bangkok compactor in [compact-wgsl.ts](../game/compact-wgsl.ts) drops whole-line comments and the spaces around `-`, `/` and `*` in WGSL templates that define functions. It never forms `--`, `//` or `/*`, and keeps preprocessor lines and the whitespace at interpolation edges. `tests/compact-wgsl.test.ts` covers those cases. The first over-budget attempt measured 75,115 and failed. **History:** 74,916 before the pilot; 74,985 with the water normal pilot (uncompacted 75,024 failed); 74,987 with the typed numerical helpers; 74,985 with the typed line functions; 74,754 after the BRDF migration and comment stripping; 74,872 after the night helpers. |

**Evaluation.**
- **What worked:** typed composable functions, CPU-checkable types and a build-time path that leaves PlayCanvas in charge. The cost is a generator step, a freshness check and four dev dependencies.
- **What it gave the water normal pass:** no new safety. The original was already correct, and parity shows the pilot changes nothing. The later BRDF migration did add one: `highlight` now returns zero instead of undefined maths when the view and light directions are exactly opposite.
- **Where the value would be:** sharing typed data layouts between CPU writers and GPU readers. The [emitter records](#typed-emitter-layout) are the measured case: one schema now drives the writer and every reader, for 34 bytes.
- **Budget:** the deferred Bangkok renderer now measures 74,911 of 75,000 bytes, leaving 89. Further generated code should still be no larger than what it replaces.
- **Recommendation:** adopt TypeGPU further only where shared data layouts or reuse across shaders are demonstrated. No wholesale migration.

**Not verified:**
- Medium was not run in the game. The lighting test uses its default preset, and Low disables the wake.
- No Windows or Firefox parity run.
- The pilot does not cover the atomic scatter kernel.

### Typed emitter layout

Bangkok's vehicle lights, neon signs and train panes share one storage buffer, which the shaders read as `array<vec4f>`. [gpu/emitters.ts](../game/gpu/emitters.ts) defines it once as the TypeGPU struct `EmitterRecords`:

| Section | Records | Stride | First byte | Words |
|---|---|---|---|---|
| `vehicles` | 64 | 48 bytes | 0 | `place` (x, z, headingX, headingS), `lamps` (halfLength, offset, brake, power), `body` (width, height, id, paint) |
| `signs` | 64 | 48 bytes | 3,072 | `panel` (position, halfWidth), `glow` (radiance, halfHeight), `source` (frontage, awning reach from the sign, hem height, half span) |
| `panes` | 52 | 16 bytes | 6,144 | `pane` (radiance, halfWidth) |

The buffer is 6,976 bytes (436 vectors). `headingS` is the heading along +s, which is world −z, so the readers use `vec2f(headingX, -headingS)` as the world xz heading.

[gpu/layout.ts](../game/gpu/layout.ts) asks `d.memoryLayoutOf` for every offset, so the WGSL struct rules decide the packing. It requires every word to be a struct filling exactly one 16-byte vector, with no gaps. Records must start and repeat on whole vectors, and each masked family may hold at most 64 records, the two 32-bit masks per light cell. Each section becomes a generated module: [vehicle-light.generated.ts](../game/src/bangkok/vehicle-light.generated.ts), [sign-light.generated.ts](../game/src/bangkok/sign-light.generated.ts) and [train-pane.generated.ts](../game/src/bangkok/train-pane.generated.ts). Each module exports:
- `start`, `count`, `stride`, `floats` and `bufferVectors`;
- the vector index of each word, such as `lamps`;
- for each field, its swizzle (`lampsPower = 'w'`) and its float index within the record (`lampsPowerIndex = 7`).

Both sides depend on those modules. [emitters.ts](../game/src/bangkok/emitters.ts) writes `data[j + vehicle.lampsPowerIndex]` with `j = 4 * vehicle.start + vehicle.floats * slot`, allocation-free as before, and its `capacity`, `signBase`, `windowBase`, `vectors` and `windows` come from them. [clusters.ts](../game/src/bangkok/clusters.ts), [moving-lights.ts](../game/src/bangkok/moving-lights.ts) and [practicals.ts](../game/src/bangkok/practicals.ts) index as `emitters[i+${vehicle.lamps}u].${vehicle.lampsPower}`. `paneAt` builds `vec4f(radiance, halfWidth)` once from the generated swizzles, so its callers in commuter.ts, materials.ts, practicals.ts and clusters.ts keep `.rgb` and `.w`. Each module is imported as a namespace, so Rolldown folds every constant into the minified writer and the WGSL template.

**To change a record:** edit the struct in `gpu/emitters.ts`, then run `bun run gpu:generate`. Moving a field to another word renames its export (`lampsPower` would become `bodyPower`), so `bun run typecheck` stops at every writer and reader that used it. Reordering fields within a word, or words within a record, changes the generated swizzles and indices, which both sides follow. Then update the hand-checked table in [tests/emitter-layout.ts](../game/tests/emitter-layout.ts), and rerun the checks below.

The sign word’s last three floats carry the awning measurements in metres. The offsets and stride are unchanged. The production writer clears these fields on signs without awnings. The CPU and GPU layout checks exercise both cases. On 18 December 2026 the readback matched all 216 values on the M5 and SwiftShader. The [lighting test](../game/tests/lighting-browser.ts) separately checks the shadow of a shop awning, the light below a market roof, the occlusion by a van and the gap between lantern strings.

The production capture with the Firefox 162 macOS feature profile contained 267 shader modules, 37 bind group layouts and 250 pipelines. All eleven compiler gates passed. This used Chrome on the M5 with the feature profile. It does not measure a Windows or Firefox driver.

The following table records the earlier layout, before those lanes were used.

| Check | Result |
|---|---|
| `bun test` ([emitters.test.ts](../game/tests/emitters.test.ts)) | The generated starts, strides, counts, word indices, float indices and swizzles all match the hand-written byte offsets. No unlisted field exists, the sign padding holds no field, the sections abut and the buffer is 6,976 bytes. `windows` still equals the train's 4 × 13 windows. A full rig writes 70 vehicles and 70 shop lights through the production writer, with headings in all four quadrants and both directions. All 64 slots of both families then hold every field exactly at its independent offset: position, heading, half length, lamp offset, brake, power, width, height, id, paint, all three radiance channels, half sizes and frontage. The sign padding keeps its sentinel. The existing queue-overflow and night-replay tests still pass. |
| `bun tests/shaders/emitters-browser.ts` | The production-packed buffer is uploaded and read back with the shaders' index arithmetic, walking both mask halves at vehicle and sign slots 0, 1, 30, 31, 32, 33, 62 and 63. Every field, the sign padding lanes, and the production `paneAt` at windows −1, 0, 1, 50, 51 and 52 are read. All 216 values are bit-identical to the CPU floats at the hand-checked offsets, on the M5 hardware adapter and on SwiftShader. |
| `bun tests/lighting-browser.ts` | Real light-grid masks in the game: 33 vehicles and 40 signs reach their cells with no missed pair, and the crossing, window, road and taxi checks pass. |
| Production, against the night-after baseline | The emitted WGSL differs only in form: spaces kept at interpolation edges, `+0u` offsets, `.xyz` for `.rgb`, and `paneAt` assembling its result. All nine Bangkok shots are pixel-identical. `bun run handover` matches the previous run: 147 background requests, zero failures, no waits and no frame over 50 ms. `QUICK=1 first-live.mjs` reproduced 09:40.592 with 110 close passes and zero impacts. Openings, both handovers, the night street and the crossing ran in real time with no loading frames. One frame exceeded 25 ms (33.3 ms at the boarding handover) and none exceeded 50 ms. The compiler gates were not rerun on this WGSL, and Firefox and Windows were not tested. |

## Not yet verified

- **Hardware matrix:**
  - Not run: capture on Windows with either GPU, Safari, Chrome on the M1 Pro, and capture and numerics in Firefox on the M5. Firefox 162 on the M5 has run only the library suite through `matrix.ts` (18 December), which passed.
  - The Windows Firefox feature profile was never recorded. The committed profile is from macOS.
- **The current WGSL** has been recaptured only partly: a High practice run in Chrome 159 on the M5 with Firefox 162's macOS feature profile. On the `7e2f9d7` production JS, emitter layout included, all eleven corrected gates passed on 183 modules, 185 stage uses and 156 pipelines, with none unavailable. A fresh capture with the carriage glass fix (183 modules, 156 pipelines) also passed all eleven. Numerics on Windows have run at Low on the UHD 770 and at High on the RTX 5080 only. The full multi-preset corpora in [Measured results](#measured-results) are older (`8559388`) and have not been recaptured.
- **SwiftShader** has not been shown to reproduce Firefox's WGSL under `--device-profile`.
- **CI:** none. The tools run locally.
- **The Windows batch file** has not run since its exit-code handling was added. Its structure and every local verdict path are tested, but not on `cmd.exe`.
- **Firefox on macOS** discloses no adapter vendor; the matrix relies on `system_profiler` listing a single GPU. On a Mac with two GPUs it fails rather than guess.
- **The same `pow(1 − x)` pattern** without a clamp remains in the Bangkok lamp beam (`lamps.ts`, `1.0 - h` from an MSAA-extrapolated `uv`), Line 10 leaves (`sun.ts`) and Gutland foliage (`light.ts`, both `1.0 - abs(dot(normal, ray))`). None has been seen to fail, so they were left unchanged.
- **NVIDIA one-level differences** have not been traced (Chrome only in the latest run; Firefox matched exactly). The diagnostic names the render targets that change; the allowance is provisional.
- **Low** has no float `SceneColor`, so its radiance-domain and MSAA checks do not apply; only the canvas checks and Bangkok's five float targets do.
- **The settling draws** hide a first-draw difference after loading that was not traced to its cause. The two sampled draws must still match exactly.
- **FXC** and older shader models were not checked. DXC compiles with shader model 6.0, or 6.2 for 16-bit types; a browser may choose a higher model.
