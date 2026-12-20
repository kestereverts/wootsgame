# WebGPU for woot’s game

**Renderer and roadmap · 18 December 2026 · reference build `abad1b4`**

[345 technique decisions](webgpu/TECHNIQUES.md) · [Feasibility tests and sources](webgpu/FEASIBILITY.md) · [Shader reliability](SHADERS.md) · [Art direction](../ART-DIRECTION.md) · [Replay rules](CONVENTIONS.md#deterministic-runs)

**Watch Bangkok’s first rail crossing.** At 34 seconds the rider is braking at 14.7 m/s. Three seconds later the bike is stationary while the train keeps moving. Watch a window’s reflection run along the flank of the taxi. Its light catches the pickup and the puddle between them. Turn your head and the light still comes from the window.

**Implemented.** On the primary rendering path all three jobs in the main game use the [WebGPU device](../game/src/graphics.ts) and native WGSL with PlayCanvas 2.24.4. The 120 Hz simulation, saved input traces and standalone prototypes are unchanged. See [local lighting costs](PERFORMANCE.md#local-lighting-and-atmosphere), [migration measurements](PERFORMANCE.md#webgpu-migration), [crossing checks](PERFORMANCE.md#bangkok-moving-light-and-water) and [verification commands](../game/README.md#verification).

**What worked in isolation.** PlayCanvas ran a combined depth, fog, reflection and lighting test with Bangkok High’s settings on Chrome, Firefox and WebKit on one Apple M5. The field mask drove an indirect draw with zero incorrect cells. A software ray tracer agreed with the CPU on all 12,288 building visibility tests. The GPU’s water-depth estimate stayed within 0.007 mm of the simulation throughout the reference ride. These results justify the next experiments. [Test conditions and limits](webgpu/FEASIBILITY.md) matter before drawing any conclusions about frame rate.

![Amber and blue carriage windows reflected in the taxi, the pickup and the road between them.](art-direction/bangkok-moving-light.webp)

*Helmet view at 36 s. Reproduce this frame in the production build with `CAPTURES=/tmp/bangkok SHOTS=36:1 bun tests/night-look.ts` from `game/`. The gallery copy uses `cwebp -m 6 -q 92`.*

## Bangkok on Firefox for Windows

On `04f559e`, two Bangkok pipelines could fail in `Device::create_render_pipeline` with `0x80070057`. A later invalid pipeline at submission and an audio context closing during teardown can follow that first error. Start with **Practice → Bangkok → Play** in a fresh, windowed Firefox profile. An adapter that supports double precision can conceal the problem.

The [spray vertex shader](../game/src/bangkok/spray.ts) picked wheel radius and width using nested selections of scalar constants. Firefox’s translation through HLSL could introduce double-precision instructions, as in [wgpu issue 10925](https://github.com/gfx-rs/wgpu/issues/10925). Pairing the values as `vec2f` keeps those selections in single precision. The [browser regression](../game/tests/lighting-browser.ts) checks both compiled spray variants for the original pattern.

[Shader reliability](SHADERS.md) now automates these checks on every job and preset. To check the backend by hand, capture the WGSL passed to `createShaderModule` for the suspended spray and tyre spray pipelines. Translate with Naga 30.0.0 targeting shader model 6.0 and compile the vertex entry with `dxc -HV 2018 -Ges -E vertexMain -T vs_6_0`. Inspect the DXIL for a double-precision requirement. The original build required doubles in two of the 45 distinct vertex and fragment stages captured during warm-up. The revised build required none.

A direct D3D12 test compiled both shader pairs using Firefox 162.0.1’s DXC library. The Intel UHD 770 rejected both original pipelines and accepted both revised ones, including with 4× MSAA and RGBA16F blending. The RTX 5080 accepted both versions. Firefox itself ran both builds on the dual-GPU desktop and did not identify which adapter it selected. Six matched Firefox captures on Apple M5 were pixel-identical.

### Black specks at the edges of the bike

On `cc8fb60`, a side view at the Bangkok start produced flickering black pixels on the helmet, jacket and bike in Firefox 162.0.1 on Windows. The [lighting test](../game/tests/lighting-browser.ts) uses two nearby camera angles and checks the half-float scene texture before tone mapping. With 4× MSAA the pixel centre can be outside a triangle that covers one or more samples. Extrapolating the painted occlusion there can give a negative value. Its square root is invalid, and sharpening can spread the result across adjacent pixels.

In the 1180 × 675 Intel UHD 770 capture, the original scene had 394 non-finite pixels at full resolution and 351 at 80% scale. At 80% the final image contained 1,269 pure black pixels. Disabling fog, ambient occlusion or rain did not clear the defect. Clamping the interpolated occlusion before the square root eliminated the invalid pixels with MSAA and sharpening still enabled. The revised build also bounds the vehicle colours and prevents negative incident colour from reaching the haze calculation. Across 23 captures per GPU at 100%, 90% and 80% scale, the UHD 770 and RTX 5080 produced no negative or non-finite scene values.

The separate dotted lines on the footpath came from undersampling narrow tile joints. The [street shader](../game/src/bangkok/materials.ts) filters each axis using the projected footprint of a pixel, reducing contrast as the lines get narrower.

## Five things worth building

### 1. Bangkok · Every window has a source

**Implemented in the crossing pass.** Four [carriages](../game/src/bangkok/trains.ts) with thirteen [openings per side](../game/src/bangkok/commuter.ts) provide 52 emitting panels facing the rider. At 18 m/s a carriage moves 30 cm per 60 Hz frame. The same windows drive the interior light, the projected highlights and the spill in rain, spray and fog. A live orthographic view adds the train body and passengers to reflections on High and Medium.

The [compute passes](../game/src/bangkok/clusters.ts) use world-space cells so the road, mirrors and main camera can share light selection even when the source leaves the screen. The GPU groups nearby vehicle lamps and illuminated shop signs, evaluates window visibility against the gate and traffic, and stores the result at four heights. The [water pass](../game/src/bangkok/ripples.ts) reconstructs spreading waves from the same contacts that seed the spray. The [drainage field](../game/src/simulation/water.ts) still owns the grip input.

**Rain in motion.** The [monsoon pass](LEVEL-4.md#rain-in-the-streetlights) follows the camera’s translation and rotation. It uses the existing light volume, the headlamp shadow and the overhead structures to shade the drops. The closest layer shares impacts with the road. The game keeps the same falling drop count and render passes. [The headroom test](PERFORMANCE.md#bangkok-rendering-headroom) measures the cost at a fixed resolution.

**Next experiments.** Test short hierarchical depth traces for close details on curved paint and use local captures for off-screen content. Investigate temporal reconstruction only if it improves fine details in motion. Keep the existing MSAA path as a reference.

**Proof.** Replay 28–40 seconds in helmet, tracking and chase views. Disable one window in a diagnostic run. Its contribution must disappear from the emitter, nearby paint, road and spray. Move a blocker between source and receiver, then look away from the train. Occlusion should change the light. Crossing the screen edge alone should leave the light in place. Repeat at the expressway exit and the bridge’s gold-to-cyan transition around 2:44. The signal, barrier and two consecutive traffic gaps must remain readable.

**Shopfronts and market.** The [light volume](../game/src/bangkok/clusters.ts) projects sign colour past each lit shop’s awning. It tests passing traffic before applying spill near the road. Paper lanterns form rows of light across the street. At the market, counter lamps pick out the people and stalls. The two sides of the street, rain and road all use the same volume. See [the in-game checks](LEVEL-4.md#shopfronts-and-lanterns).

### 2. Gutland · Read the last pass in the light

The existing [wheat](../game/src/world/wheat.ts) bends into the header and leaves real gaps. The [lighting](../game/src/world/daylight.ts) already uses cut coverage for indirect colour. A [previous probe experiment](VISUAL-PLAN.md#what-shipped-in-the-harvest-renderer) found little consistent benefit on the open field.

**Moving air.** A cloud gap travels across the hills, crop, machine and [chaff](../game/src/world/chaff.ts) on the harvest clock. The light shafts use the same projected gap. Dust keeps the position and heading of the combine when it was released, including as the machine turns away. Dust settles on the combine’s vents and ledges in proportion to the square root of the cut fraction. This makes the first pass visible and keeps the parked truck clean. Check the first turn and the last pass against the same saved commands.

**Next.** Use the exact 384 × 704 harvest mask to classify and compact visible crop tiles. Keep rooted stalk IDs independent of draw order. Generate bent leaves, awns, stubble and scattered straw at different distances. The same gust reaches trees, ears, chaff and dust with different delays. Preserve the honey edge of backlit wheat, sage ridges and brown soil. Keep distant lighting simple until a matched comparison justifies a volume.

**Proof.** At 10 seconds inspect the tyre contact, shaded grille and church. During the first turn at 27–35 seconds the warm transmission should leave one side of the crop as the sun moves behind the driver. Intentionally miss a narrow strip. It must remain visible in both mirrors, the cab and the high view. Compare the cut edge against the exact CPU mask, including after a retry. The [reference harvest](../game/tests/fixtures/harvest-v1.json) still finishes at tick 20,215 with 267,209 cells cut.

### 3. Luxembourg · Carry the street light into the saloon

The [street bake](../game/assets/README.md#luxembourg-and-fleet-317) records sky visibility, RGB light from two diffuse bounces and its horizontal direction. The front and rear coaches sample that field through their windows and open doors. Compare the cream stripe under the plane trees with the same paint on the bridge. Inside, watch the light reach the seats as the driver opens a door at the bakery.

**Next.** Test a local dynamic probe field only where a moving light makes a visible difference. Check the effect on the shaded pavement, the cream stripe and a pole inside the coach at fixed exposure.

Give a night-shift worker a recognisable apron. Plant a foot on the kneeling step, grip a rail and shift weight as the rear swings. The passenger state drives the threshold crossing, footstep and change of surface sound. Closing the doors muffles the street. The camera can follow this person without changing the timetable.

**Proof.** Check boarding near 2 seconds, the Corniche at 20 seconds, the meeting on the bridge near 83 seconds, the aisle at 89 seconds and the high kerb at the station. Open and close a door at fixed exposure. Reject glowing floors, sliding feet, light through opaque panels and a visible seam between coach halves. Confirm the three cab mirrors and both route choices. Preserve the [reference service](LEVEL-3.md#from-sketch-to-playable-route) at 27,437 ticks.

### 4. Replay photography · Let a still take longer than a frame

Extend the [existing photo camera](../game/src/photo.ts) so a shot can be revisited. [Today](../game/src/main.ts) it opens in Line 10 and Bangkok. Add field camera controls and an export name before promising harvest photographs. Store an optional shot separately from the input trace, with a tick, camera transform, sensor, lens, focus, aperture, exposure and sample sequence. Freeze geometry, lighting, particles, material animation and random state. Render the same instant more accurately without moving the clock.

During a run the cloud projection and [chaff](../game/src/world/chaff.ts) follow harvest ticks. Reconstruct the last 64 discharge samples at four ticks per sample. The [wind clock](../game/src/world/index.ts) and [night idle time](../game/src/bangkok/index.ts) still depend on frame time. Anchor race visuals to job ticks, record any pre-start phase and reconstruct stateful effects from a checkpoint plus fixed visual steps. A finite particle lifetime permits a bounded replay window. A persistent ripple field needs its own checkpoint or a specified reset and pre-roll. Store the visual model version alongside the shot. Compare reopened images at different frame cadences.

Start with linear HDR accumulation, subpixel jitter and a matched lens. Then test a software BVH over selected opaque triangles, sky and local lights with importance sampling, soft shadows and one indirect bounce. Add glass, rolling wheels sampled from replay time and complex materials only after the simple scene agrees with an offline reference. A full path-traced street is a research goal. The [measured ray test](webgpu/FEASIBILITY.md#luxembourg) covers proxy visibility only.

**Proof.** Use the same aperture, exposure and framing at 1, 16, 64 and 256 samples. Compare to a high-sample reference, inspect bias and noise, and reset accumulation on every edit. Cancel midway and resume with the same tick, held-input state and final result. An export must never improve a personal best.

### 5. A world you can drive by ear

Build on [camera-aware mixing](../game/src/audio/voices.ts) and the [adaptive score](../game/src/audio/mix.ts). Use vehicle position, tyre load, canopy cover and door opening for visual, acoustic and optional gamepad feedback together. A scooter should pass the rider’s left shoulder in sound before slipping into the left mirror. A viaduct takes the sharp edge off the rain and adds an engine tail. In the field, the header goes quiet on a previously cut swath.

**Proof.** Compare stereo and headphone spatialisation on the same recorded pass with the picture hidden. Record side and direction errors, railway-warning recognition and audio discontinuities during camera changes. Repeat with sound muted and haptics unavailable. Every required cue must remain visible. Keep steering and the driving camera stable.

## Delivery order

Milestones 0–5 describe the migration and its acceptance checks. Use `abad1b4` as a separate visual reference. The current build contains a single rendering backend. Milestone 6 covers the first moving light and water implementation. Use `7430f6a` for the WebGPU comparison.

| Milestone | Work and ownership | Ready when |
| --- | --- | --- |
| 0 · Lock the references | Rebuild `abad1b4`. Capture fixed poses and motion on each route, all mirror views, UI-free photos, timing, playback checkpoints and first loads. | Two baseline captures reveal which pixels vary. Archive per-job inputs, settings, build hashes, camera cuts and browser/device versions. |
| 1 · Require WebGPU (original migration) | Replace implicit startup in [main](../game/src/main.ts), the [HDR check](../game/src/world/exposure.ts), loading errors and GL-based tests. Split the [workflow](../.github/workflows/verify.yml) as described below. | A fixture renders before game integration. A missing API, refused device or failed shader yields a useful English or Luxembourgish message. All paths request zero WebGL contexts. |
| 1a · Prove one real crossing shot | Use a replay snapshot, the actual road, one moving carriage and one taxi. Port their depth, reflection, headlamp, coverage, contact data and fog passes together. Read the [engine test results](webgpu/FEASIBILITY.md#combined-rendering) first. | Compare the helmet view at ticks 4,080 and 4,440 and the movement between them on a core device. Check directional bumps, readable lamps, correct occlusion, restored textures, a nonblank PNG and recovery before porting the whole field. |
| 2 · Port the field | Move shared sky, motes, [projection](../game/src/world/projection.ts), [lighting chunks](../game/src/world/light.ts), [finishes](../game/src/world/finishes.ts), foliage, grain, chaff and mirror materials to native WGSL. Keep game-local variants of shared prototype shaders. | Reference passes finish. Correct alpha coverage, shadow positions, stubble, texture orientation and reflections survive a turn, resize, camera switch, restart and unload. |
| 3 · Port Line 10 | Port [daylight and glass](../game/src/city/sun.ts), [indirect light](../game/src/city/indirect.ts), passenger contacts, reflection and mirror layers. Rework [warm-up](../game/src/city/warm.ts) for actual pipelines. | The two bus halves agree in direct, reflected and mirror views. Both routes, boarding, high kerb, signs, first switch and the first connected handover pass. |
| 4 · Port Bangkok | Port [pass variants](../game/src/bangkok/light.ts), moving car and wheel transforms, glass, [water](../game/src/bangkok/asphalt.ts), headlamp, visor, rain, spray and street materials. Check each bind layout on a core device. | Depth, forward, shadow and reflected silhouettes agree. Test actual rail events, wheelie, reverse, recovery, all cameras, photo export and both handovers. |
| 5 · Qualify the whole run | Replay all supported formats, run the connected route at different render cadences, test loss and teardown, and restore practice scenes in both orders. | The rules 7 reference finishes at tick 69,671, with all earlier splits, 110 close passes and zero impacts. No invalid pipelines, stale effects or silent renderer changes. Report measured cost and untested hardware separately. |
| 6 · Build the crossing | Add stable emitter IDs, area lighting, visibility and the shared water disturbance. Compare against the port at fixed exposure, then add temporal reconstruction where needed. | The window, blocker, wheel and camera tests above pass. A viewer can see what changed during normal driving. |
| 7 · Extend the strongest results | Compact the crop on the GPU. Couple gusts, dust and cloud shadows. Bake directional bounce in the bakery and articulate the saloon light. Add replay shot state, the field photo controls and a frozen reference camera. | The measured crop coverage survives every view, the aisle has no lighting seam and a reopened shot reproduces its cosmetic state. Compare at the same tick and exposure. |

Two tracks can run alongside the port. **Audio and feedback** can start after milestone 0 using the existing recordings, spatial emitters, door and roof filters, reverb zones and optional haptics. Evaluate at the milestone 5 replay checks with and without headphones. **The passenger** starts after milestone 3 with one rig, blended clips, foot and hand targets, a follow camera and surface-synchronised footfalls. Expand the cast only after both doors, the articulated aisle and the high platform pass.

### Browser and release policy

The [main game prefers WebGPU](DECISIONS.md#rendering-and-loading) and offers [WebGL2 compatibility mode](../game/README.md#sunrise-and-mirrors). Use HTTPS for deployment and phone testing over the LAN. Localhost is suitable for development on the same machine. On unsupported devices explain the requirement before fetching the world, keep settings and records intact and offer a retry.

Use the ordinary browser-selected WebGPU adapter and check its actual capabilities. Do not request a fallback adapter. If the browser identifies a software WebGPU adapter, report it explicitly and allow a reduced WebGPU path for functional testing. Only hardware runs qualify for performance claims. A refused adapter or device starts WebGL2 automatically. A later WebGPU failure offers a clean WebGL2 restart.

The [workflow](../.github/workflows/verify.yml) runs CPU replay, type, asset and deliberate rejection checks separately from positive rendering checks. Positive tests require a real first frame and clean validation scopes. Keep WebGL context requests at zero on successful WebGPU starts. Exercise fallback separately. The prototypes retain their independent checks.

### Rules for the renderer

- **Explicit backend selection.** The PlayCanvas 2.24.4 [device helper](https://github.com/playcanvas/engine/blob/v2.24.4/src/platform/graphics/graphics-device-create.js) appends WebGL2. Use the verified [direct WebGPU path](webgpu/FEASIBILITY.md#startup). A capability check alone cannot guarantee successful adapter, device or pipeline creation. Allow cheaper effects within WebGPU. On device loss, pause the run, clear held commands and invalidate GPU history. Verify resource restoration before resuming, or offer a clean retry. Preserve saved runs.
- **One simulation.** Command input, contact, grip, harvest, passenger timing and scoring stay on the 120 Hz CPU path. Feed the renderer snapshots with previous transforms and stable IDs. Never feed an indirect count, a noisy light estimate or a visual water field back into a rule. A replay specifies gameplay. Camera tracks and cosmetic sample sequences can be recorded separately.
- **One light calculation per contribution.** Keep linear HDR through lighting, atmosphere, reflections and lens effects. Composite the UI outside the grade. Establish colour and roughness against a neutral reference before trying a new display curve. A powered sign should not also receive an unrelated painted glow for the same bounce.
- **One history per view.** Reproject from the last displayed pose. Interpolate continuous visual poses between the two completed ticks with the remaining fractional tick. Keep discrete cuts, service states and contacts on their actual ticks. On discontinuities reset both endpoints. Measure steering latency before accepting interpolation for the player vehicle. Never advance the simulation for an extra displayed frame. Test 30, 60 and 144 Hz, including frames that consume zero or several ticks.
- **Reject stale history.** Track moving wheels, both halves of the coach, wind and newly cut stalks. Reject newly uncovered pixels. Invalidate on camera cut, resize, restart, recovery, level switch, photo reframe and device replacement. Transparent mist, drops and signs need explicit rejection rules. Keep MSAA as the sharp reference until reconstruction wins in motion.
- **One dependency graph.** Prepare read-only state, cull per view, update shadows and reflection captures, render depth and motion where needed, build the depth hierarchy, shade the opaque scene, integrate fog and transparent effects, then compose and display. A pass cannot sample its own writable attachment. Keep current-frame depth dependencies distinct from previous-frame culling. Release histories and transient targets with their owners.

### How far to push

| Question | Preferred starting point | Promote the ambitious option only if… |
| --- | --- | --- |
| How much GI? | Baked multi-bounce architecture, local directional probes, dynamic direct light. | Visibility-aware dynamic probes reproduce a moving bounce missing from the bake. Test screen-space GI, surfels or voxels one at a time. |
| How many lights? | Stable clustered lists, exact lamps near hazards and chosen soft shadows. | Reservoir sampling beats the same light list in motion without stale signals, light leaks or flicker. A sampling algorithm still needs visibility. |
| How much geometry? | Instancing, HLOD, compute compaction and indirect draws per view. | Mesh clusters improve an actual dense block with stable silhouettes. Start with conventional indexed draws and a conservative occlusion test. |
| How sharp? | Four-sample HDR, alpha-to-coverage and filtered specular highlights. | Per-object reconstruction beats the same fast pan and fine-wire test, including the first frame after a cut. |
| How cinematic? | Stable controls, fixed exposure, restrained bloom and authored colour. | Adaptation, blur or lens effects improve visibility or a chosen replay shot. Keep creative lens controls out of competitive handling. |

### Beyond the current three jobs

If [delivery](../README.md#2-the-delivery--planned) returns, move from burnt-orange roofs and an olive valley into the shadow of a bakery yard. Stream the approach and its reflected views together. Use the trailer’s rear corners and the light at the loading bay to judge clearance.

If the [flooded condo](../README.md#5-the-flooded-condo--planned) goes ahead, it is the best small test for multi-bounce light, refraction and interactive shallow water. Sweep aquamarine water through pale-yellow lamplight, exposing a dry strip with lavender shadows under the furniture. Solve mass, drains, wet area and the finish deterministically. Let GPU waves, foam and projected caustics decorate that state. Both jobs remain potential future work.

**Build policy.** The WebGPU migration preserves the existing [download caps](../tests/budget.ts) and [memory checks](../game/tests/preview.ts). Keep measurements visible during the lighting experiments. Revisit release limits using actual play on representative hardware.
