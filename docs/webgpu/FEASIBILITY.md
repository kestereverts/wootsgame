# WebGPU experiments before the migration

[Back to the roadmap](../WEBGPU.md) · [Technique guide](TECHNIQUES.md)

**16 December 2026 · `abad1b46b633e3a742552bc12b56d09924b7dd49543cb2e06d5000513aeae931` · Apple M5 · macOS 26.7.3 · PlayCanvas 2.24.4 · Bun 1.4.5**

The native device, shaders and small compute tests worked across three browser engines on **one Apple M5 Mac**. These are isolated functional checks with game data. Source inventories and migration recommendations below refer to `abad1b4`. See [the main game measurements](../PERFORMANCE.md#webgpu-migration) for the integrated WebGPU renderer.

| Environment | Result | What was actually exercised |
| --- | --- | --- |
| Chrome 159.0.8154.107, headless | Pass | Apple Metal 3. Native fixture and all workloads with normal features and again with core features only. |
| Firefox 162.0, windowed, temporary profile | Pass | Normal and core-only. The vendor string was empty. The browser reported a non-fallback adapter. |
| macOS WebKit, temporary nonpersistent WKWebView | Pass in a visible window | Normal and core-only runs passed. Two background repeats timed out. Both passed again with a visible test window. Safari browser UI, iOS and iPadOS remain untested. |
| Firefox 162.0, headless | No adapter | WebGPU API present. A real request returned no adapter. The test stopped cleanly without trying WebGL. |

Real Windows, Linux, mobile and lower-end hardware remain open. The [browser implementation matrix](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) illustrates why checking a browser name alone is insufficient. Run the positive integration tests on a GPU-capable runner. The [current manual Ubuntu workflow](../../.github/workflows/verify.yml) needs a separate capability check. A missing adapter can verify rejection behaviour but cannot pass a rendering test.

## Startup

The [2.24.4 helper](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/graphics-device-create.js) **appends WebGL2 even to a list containing only WebGPU**. Checking the returned type is too late to guarantee zero WebGL requests. Calling [Application](https://github.com/playcanvas/engine/blob/v2.24.4/src/framework/application.js) without an injected device also selects WebGL. In a separate earlier experiment the menu opened with zero draws after a simple WebGPU switch. Adding the GLSL translators exposed sampling-macro errors, non-uniform derivatives and invalid generated WGSL.

The isolated test used the exported [WebgpuGraphicsDevice](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/webgpu/webgpu-graphics-device.js) directly. Check secure context and GPU availability, construct with opaque alpha and antialiasing, await `initWebGpu(undefined, undefined)`, verify the WebGPU context and inject the device into `Application`. Destroy a partially acquired device on failure. This lower-level route is version-sensitive. Isolate it and rerun the tests on every engine update.

- Intercepted HTML and available offscreen canvas context requests before creating a device. Simulated a missing GPU API, null adapter and rejected device request. All three stopped at the intended error. Both failures and successful runs made **zero WebGL context requests**.
- Drew two boxes and a corner stripe at 512 × 256 with native WGSL. One box used an emissive standard-material chunk, the other a custom shader. The stripe used the camera composition slot required by the [visor](../../game/src/bangkok/visor.ts). Verified a four-sample RGBA16F attachment, bloom, grading, 17 draw calls and four pixel checks. The measured RGB values were blue (43, 33, 241), red (243, 46, 44), green (46, 243, 44) and background (10, 30, 3). The engine inspector went from one app to zero on teardown. No game shader was ported.
- PlayCanvas’s bare device option requested no optional features on all three engines. Each reported only `core-features-and-limits`, 16 sampled textures and 16 samplers per stage, eight storage buffers per stage and 256 maximum invocations per workgroup. The shader and compute checks still passed. This exercises the core interface on the same hardware. It does not emulate slow GPUs or WebGPU Compatibility Mode.
- In the normal runs, all three browser engines enabled timestamps and shader f16. Only this Chrome device enabled subgroups. Treat these features as optional. No timings were inferred from availability. The page reported no captured shader or validation errors on successful runs. Firefox also printed a native texture warning outside the page during the windowed run. The marker checks still passed.

## Combined rendering

The first data tests used raw WebGPU through the device owned by PlayCanvas. A second fixture exercised the engine’s own render passes, compute and resource wrappers. Both the normal feature set and the core-only run passed with [Bangkok High’s post-processing values](../../game/src/world/exposure.ts) on each engine. This was a small, deliberately legible scene with two known surfaces. Full vehicle and street shaders still need a separate test.

| Test | Result in the six runs |
| --- | --- |
| Four-sample HDR, alpha-to-coverage and a custom WGSL depth variant | Observed a four-sample coverage pipeline and measured 2.5 m at the front face in the linear depth prepass. The headlamp pass wrote the expected blue marker to a top-origin target. |
| Combined SSAO and local spotlight fog | Both ran with the prepass and reflection camera. Final red and green samples were (241, 39, 36) and (43, 241, 43) in every engine. |
| PlayCanvas planar reflection | The 286 × 143 RGBA16F target enabled oblique clipping and Gaussian mip generation. Level 2 contained 698 nonblack texels. This checks output presence. It leaves clipping accuracy and moving reflection quality open. |
| Indexed indirect rendering | PlayCanvas `Compute` wrote a fresh slot in `indirectDrawBuffer` and echoed the count to a `StorageBuffer`. The 36-index box appeared, disappeared and returned for counts 1, 0, 1. Pixel checks agreed. |
| Binding pressure and atlas replacement | Twelve texture/sampler pairs reused one atlas alongside an unfiltered RGBA32F data texture. Resizing the atlas down to 2 × 2 and restoring a 32 × 16 canvas twice gave the intended red then green pixels with six levels. The production set of unique textures still needs testing. |
| Capture | Decoded the PNG from `toBlob` and checked both colours. A video element received a 512 × 256 frame with the green marker from `captureStream(30)`. Audio muxing, sustained rate and the complete WebM remain unverified. |

**A useful failure.** With the engine’s default SSAO radius of 30, the right surface’s occlusion byte was 0 on WebKit and 255 on Chrome and Firefox. The green channel fell to 81–82 on WebKit versus 243 elsewhere. The difference persisted without fog. Without SSAO the colours matched. Changing the radius alone to the game’s 0.69 restored agreement. This isolates a setting on this fixture. It does not establish a driver bug or a universal fix. Preserve explicit values and repeat across near objects, screen edges and moving views.

**Recovery.** In a separate Chrome debug run, `debugLoseContext(200)` destroyed the test device. PlayCanvas emitted `devicelost` then `devicerestored` and supplied a new device. After re-uploading the contact data and canvas, red and green markers returned and compute again reported one instance and 36 indices. This is a simulated loss. It does not prove that the entire game can resume an interrupted run.

The following five data tests ran directly on `graphics.wgpu` with automatic rendering off. The crop test used a four-word non-indexed command. The engine test above used the five-word indexed form. Integration of the real crop workload into PlayCanvas’s per-view frame graph remains open.

## Gutland

Replayed the [rules 1 harvest](../../game/tests/fixtures/harvest-v1.json), seed `4755544c414e442d57484541542d3031`. At seven ticks a WGSL compute shader read the packed 12.5 cm cells, compacted the standing IDs and wrote the instance count directly into an indirect command. A point draw wrote one integer pixel per standing cell to a 384 × 704 target. Readback happened after submission for verification only.

| Tick | Expected and observed standing cells | Wrong pixels |
| ---: | ---: | ---: |
| 0 | 270,336 | 0 |
| 1,200 | 251,382 | 0 |
| 3,428 | 215,424 | 0 |
| 3,968 | 214,311 | 0 |
| 10,416 | 115,577 | 0 |
| 17,714 | 13,471 | 0 |
| 20,215 | 3,127 | 0 |

All **1,892,352 pixel decisions per run** agreed with the simulation. This validates data flow and indirect addressing. Stalk geometry, wind, per-camera visibility and alpha coverage still need integration. Compaction order can change. Store the original cell or plant ID so randomness and previous poses survive reordering. Keep the indirect first instance zero unless the relevant [optional feature](https://www.w3.org/TR/webgpu/#indirect-first-instance) is enabled.

## Luxembourg

Generated 171 oriented building boxes from the actual [block generator](../../game/src/city/blocks.ts) along all four road sections. Built a 341-node hierarchy and took 96 upper-hemisphere rays at each of 128 roadside origins with a 52 m reach. A WGSL compute shader traversed the tree. An independent CPU loop intersected every box using the same rays.

**3,801 hits out of 12,288 rays. Zero hit/miss disagreements.** Maximum distance difference was 0.292 mm. This demonstrates software visibility on simplified opaque geometry. Roof profiles, moving vehicles, foliage, triangle shading, secondary bounces and frame time are outside the test.

Uploaded the [street and saloon bakes](../../game/assets/README.md#luxembourg-and-fleet-317) as 288 × 288 × 7 RGBA8 and 16 × 108 × 16 RG8 textures. Loaded each texel in compute and repacked the channels. All 2,377,728 source bytes matched. This checks layout and channel preservation. Validate interpolation, saloon axis order and leakage separately with rendered surfaces.

## Bangkok

Ran the [night recording](../../game/src/bangkok/night-v5.json) under rules 7. Used the rear spray origin, including its lean offset, at every tick. Sampled the real 128 × 128 drainage data in WGSL with linear repeat filtering. Evaluated the ruts, gutters, hollows and two covered sections, then compared with [CPU film depth](../../game/src/simulation/water.ts). Checked the [front spray multiplier](../../game/src/bangkok/wake.ts) separately.

| Over 22,019 samples | Observed |
| --- | ---: |
| Absolute film-depth difference, p99 | 0.00383 mm |
| Largest difference, tick 21,749 | 0.00699 mm |
| Zero front spray multiplier | 257 ticks on CPU and GPU |

These measurements show why graphics and physics must stay separate. Do not derive grip from the GPU. The test did not simulate splash trajectories, refraction or wave propagation. The normal ride finished at 7,200 m with 110 close passes and zero impacts. The separate [combined replay validator](../../game/tests/bangkok-route.ts) accepted 69,671 ticks under rules 7. That validation ran on the CPU.

## Porting traps in 2.24.4

- **A ready shader can still fail validation.** The [WGSL path](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/webgpu/webgpu-shader.js) marks a shader ready before browser validation is complete. Listen for uncaptured device errors, scope validation around warm-up, inspect compilation results on owned modules and verify the image before declaring a level ready. Attach the listener again to a replacement device.
- **Warm actual draws.** The [render pipeline](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/webgpu/webgpu-render-pipeline.js) depends on the vertex layout, blend, coverage, formats, depth and sample count. [Requesting a shader](../../game/src/city/warm.ts) alone cannot warm every pipeline. Spread small offscreen draws across loading frames for each distinct pass. Repeat after loss. Use PlayCanvas’s [GPU profiler](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/webgpu/webgpu-gpu-profiler.js) first. Normal runs produced pass timings, with clearer pass names in the debug build. Core-only runs had no timestamp data.
- **Use the engine’s recovery events.** Let PlayCanvas own reacquisition. On `devicelost` pause and invalidate, on `devicerestored` refill storage buffers and rebuild custom GPU state, and on `devicerestorefailed` offer a fresh WebGPU startup. A reallocated buffer starts empty. Schedule mask, contact and track uploads before the first consuming pass. The [texture uploader](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/webgpu/webgpu-texture.js) can submit pending work before a write.
- **Count both textures and samplers.** The assembled [road material](../../game/src/bangkok/asphalt.ts) already declares twelve texture inputs including the [projector](../../game/src/bangkok/projector.ts), sky and [drains](../../game/src/bangkok/ironwork.ts). Budget each shader stage separately. Split unused bindings by variant, pack compatible maps into arrays and put light lists in storage. The [WGSL processor](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/webgpu/webgpu-shader-processor-wgsl.js) can omit the sampler on a load-only binding. For [wheel contacts](../../game/src/bangkok/wake.ts), the test used PlayCanvas’s `texture_2d<uff>` annotation with `textureLoad`. PlayCanvas rewrites this engine-specific annotation to create an unfilterable binding.
- **Port shader intent.** [Field](../../game/src/world/light.ts) and [city](../../game/src/city/sun.ts) search for `dAtten *= shadow;`. The WGSL chunk uses `dAtten = dAtten * shadow;`. Check generated chunks at the pinned version and prefer explicit hooks. The [rain](../../game/src/bangkok/rain.ts) fragment-depth helper is `getLinearScreenDepthFrag()` in the WGSL chunk. For [material branches](../../game/src/bangkok/materials.ts), [visor early exits](../../game/src/bangkok/visor.ts) and shadow loops, compute gradients before divergence, pass them to `textureSampleGrad`, use explicit levels where valid or split the shader. Use `textureSampleCompareLevel` for a suitable level-zero shadow comparison.
- **Test the tangent frame.** Screen derivatives and render-target inversion affect [microSurface](../../game/src/bangkok/materials.ts). Follow the [engine’s WGSL tangent basis](https://github.com/playcanvas/engine/blob/v2.24.4/src/scene/shader-lib/wgsl/chunks/lit/frag/TBN.js) and its per-view `tbnBasis` sign. Put an asymmetric raised mark under a moving light. Check the same mark in the main view, mirror and reflection. A bump that becomes a dent can compile without errors.

## Original migration checklist

1. **Port the boundaries first.** Replace the synchronous default in [main](../../game/src/main.ts), the WebGL sample query in [exposure](../../game/src/world/exposure.ts) and both [language strings](../../game/src/text.ts). Check rejected adapters, device loss, shader failures and retries without losing records. On a replacement device recreate buffers, histories and pipeline state before drawing.
2. **Inventory by pass.** The main source has 14 `new ShaderMaterial` sites, 14 `getShaderChunks` calls and one camera effect, plus imported [sky](../../prototypes/atmosphere/sky.ts), [motes](../../prototypes/atmosphere/motes.ts) and [surface code](../../prototypes/atmosphere/surfaces.ts). These counts measure call sites. Compile forward, shadow, depth, mirror, headlamp and coverage variants on real vertex layouts. Calculate gradients before divergent branches or use explicit levels where valid. Preserve [camera-relative positions](../../game/src/world/projection.ts), texture origins and depth conventions. Exercise the [sign tests](../../game/tests/visibility.ts).
3. **Replace GL instrumentation.** Change [startup](../../game/tests/startup.ts), [benchmark](../../game/tests/benchmark.ts), [profiler](../../game/tests/profile.ts) and [handover](../../game/tests/handover.ts) to record actual backend, shader and pipeline failures, attachment sizes, pass names and draw counters. Instrument GPU-generated counts in a separate diagnostic capture. Timestamp queries are optional. Measure frame pacing and steering latency separately, with readback disabled. Check repeated practice loads, resource teardown, downloaded photos and film capture.
4. **Compare in motion.** Use the [field](../../game/tests/look.ts), [city](../../game/tests/line-look.ts) and [night](../../game/tests/night-look.ts) camera scripts. Fix seed, tick, animation phase, view, grade and resolution. A backend change alters numeric precision, so use matched images and clips for visuals and exact checks for replay state. Inspect silhouettes, route contrast, shadows, transparent surfaces and the first frame after a cut. Include mobile and non-Apple desktop devices before claiming broad coverage.

## Technical references

- [WebGPU](https://www.w3.org/TR/webgpu/) and [WGSL](https://www.w3.org/TR/WGSL/) define the portable API. Treat [inline ray queries](https://github.com/gpuweb/gpuweb/issues/11055) and [bindless resource tables](https://github.com/gpuweb/gpuweb/blob/main/proposals/bindless.md) as proposals. Compute can traverse custom acceleration structures and generate ordinary geometry. Dedicated ray hardware, hardware tessellation stages, programmable shading rates and independently scheduled queues are outside the portable plan.
- PlayCanvas documents [WGSL derivative restrictions](https://developer.playcanvas.com/user-manual/graphics/shaders/wgsl-specifics/), [custom effects](https://developer.playcanvas.com/user-manual/graphics/posteffects/cameraframe/custom-effects/), the [frame graph](https://developer.playcanvas.com/user-manual/graphics/advanced-rendering/frame-graph/) and [indirect drawing](https://developer.playcanvas.com/user-manual/graphics/advanced-rendering/indirect-drawing/). For integration, follow the [tagged example](https://github.com/playcanvas/engine/blob/v2.24.4/examples/src/examples/compute/indirect-draw/example.mjs). Allocate fresh slots each frame and match the argument layout to indexed or non-indexed geometry.
- Use [clustered lights](https://developer.playcanvas.com/user-manual/graphics/lighting/clustered-lighting/), [area shapes](https://developer.playcanvas.com/user-manual/graphics/lighting/lights/), [shadows](https://developer.playcanvas.com/user-manual/graphics/lighting/shadows/) and [volumetric fog](https://developer.playcanvas.com/user-manual/graphics/posteffects/cameraframe/volumetric-fog/) as baselines. Custom night shaders need explicit integration. [Hillaire’s atmosphere paper (PDF, 36 MB)](https://diglib.eg.org/server/api/core/bitstreams/f17c98cb-60c8-4a58-b459-181dd009ef4e/content) gives a route to coupled sky and haze.
- [DDGI](https://jcgt.org/published/0008/02/01/), [ReSTIR direct lighting](https://research.nvidia.com/labs/rtr/publication/bitterli2020spatiotemporal/), [SVGF](https://research.nvidia.com/labs/rtr/publication/schied2017spatiotemporal/) and [hybrid scene tracing](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine) inform separate experiments. No full implementation of those algorithms was tested.
- [CameraFrame TAA upscaling](https://developer.playcanvas.com/user-manual/graphics/posteffects/cameraframe/#taa-upscaling) is available. The [2.24.4 resolve](https://github.com/playcanvas/engine/blob/v2.24.4/src/extras/effects/taa/wgsl/resolve-ps.js) reprojects from depth and camera matrices. Moving-object vectors need further work. Compare [FSR2 reconstruction inputs](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/super-resolution-temporal/) and [NRD guides](https://github.com/NVIDIA-RTX/NRD). Treat [NVIDIA Streamline](https://developer.nvidia.com/rtx/streamline), [XeSS](https://github.com/intel/xess) and [HBAO+](https://github.com/NVIDIAGameWorks/HBAOPlus) as native references.
- [Animation blending](https://developer.playcanvas.com/user-manual/animation/), [Web Audio](https://www.w3.org/TR/webaudio/) and [optional gamepad haptics](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator) have their own integration paths. These goals do not depend on GPU access to gameplay state.
