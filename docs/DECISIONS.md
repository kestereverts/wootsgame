# Project decisions

[woot's game](../game/README.md) is the title. The [README](../README.md) describes the connected run. The current speedrun connects the field to the Saturday bus shift and ends in Bangkok. Level 2 delivery and Level 5 clean-up remain outside the main game.

## Main game decisions

- Open on a live cinematic view of the field with a minimal menu. Offer a speedrun and individual practice. Store settings, versioned replays and personal bests locally. Share only on request. Accept a public time or an unlisted link after replaying the controls on the server. Separate the four leaderboards by mode and rules version. Keep scores visible when old replays are no longer compatible.
- Prioritise competitive desktop play. Support keyboard and gamepad, with best-effort touch on mobile. English is the default. Ship Luxembourgish alongside it. Use environmental and mechanical sound with restrained cinematic music.
- Use one fixed speedrun seed for fair comparisons. Generate fresh 128-bit seeds with browser crypto only for deliberately new courses outside the simulation. Use versioned, independently derived xoshiro128** streams for seeded variation. Cosmetic choices must never advance gameplay streams. Reset streams on retry.
- Build a fictional, convincing Gutland and a modern yellow combine. Default to the chase camera, with elevated planning and first-person cab views, instruments and working mirrors. Use the actual [art references](../ART-DIRECTION.md) during development. Follow the [asset pipeline](../game/assets/README.md).
- Aim for about three minutes from first input to the last grain for a skilled player. Test 95% coverage and a single unload first. Tune both through driving. Keep stubble persistent and show progress. Plan the final pass to line up the pipe. Collisions cost momentum. Recovery returns to a safe checkpoint while the clock runs. No damage or extra penalties.
- Play the competition seriously. Give Manuel unmistakable ginger hair if visible. Draw occasional visual gags from the local, untracked reference book. No initial dialogue, voice lines or messages from friends. Keep the book out of the build.

## Connected run

- **Make it for woot and the group.** A friend should be able to open a link and play in a browser. Use Manuel's real stories and the jokes we share. He drove trucks and buses. The fact that he never farmed is the reason the game starts in a combine.
- **Race one clock through connected jobs.** Harvest wheat in Gutland, unload into the truck and take over the articulated bus at the bakery. Keep the player in the same run through the handover. Each job should reward a skill the player can improve on the next attempt.
- **Make the machines feel different.** Keep basic controls familiar. Reward planning the last harvesting pass, lining up the trailer and leaving room for the back of the bus. The route and handling should be learnable across retries.
- **Make retries comparable.** For a given game version and seed, the same tick-by-tick inputs must reproduce the same run in the live game. Follow the [replay conventions](CONVENTIONS.md#deterministic-runs) so players can tell whether a different line or braking point saved time. Use splits to show where time changed. The individual split triggers are still being worked out.
- **Use dreamlike realism throughout.** Treat the ordinary tasks seriously. The setting, lighting and palette change with the job. The [art guide](../ART-DIRECTION.md) records the chosen look, the five-level colour script and the two in-engine references.

## Gutland harvest

The speedrun opens on the Gutland field. Practice starts the same job with its own records. Time starts with the first driving or harvesting command. Looking around, changing the camera and reading the controls are free. Record the field split when the last grain reaches the trailer. In harvest practice and original rules 1 recordings, this is the finish. Connected speedruns continue on the same clock through the bus shift.

Give the combine rear-wheel steering, automatic forward and reverse, a header the player can lower and raise, a working reel and an unloading pipe. Reward clean passes and finishing near the truck. Start with one tank large enough for the field. The initial coverage threshold, machine speeds and field dimensions are tuning decisions. A rules change that affects comparisons needs a new version. See [the game guide](../game/README.md) for the playable rules.

Use rules 13 for harvest practice and the field leg of speedrun rules 16. Speedrun rules 16 combine that harvest with Line 10 rules 15 and Bangkok rules 14. The practice versions 14 and 15 are never speedrun versions. Both long fences follow the planted edges, with extra grass for turning at the ends. Start with all the wheat standing. The grassy margin never counts towards the 95% target. Keep the tapered field with its cleared headlands for rules 8 replays.

The governor smooths fresh crop intake over distance. Taller, denser wheat and a wider cut slow the machine. Keep the truck lane level while the crop and wheel contacts follow the rolling ground.

Give the combine 840 ticks (seven seconds) of NITROS per attempt. Consume a tick only while the driver holds boost under forward power with the header down and the brake released. The cutting speed limit rises to 6.6 m/s during boost. Release to save the remaining charge. Keep the three-second charge for rules 11 and 12, with an uninterrupted burst in rules 11. Keep normal acceleration, braking and steering grip. Recovery keeps the clock running and does not restore the charge.

Park the truck at the gate throughout the harvest. At 95%, guide the player to the red trailer. Start unloading when the combine has stopped with the fully extended pipe over the trailer. Only rules 8 and 9 recordings use the moving truck and allow unloading while driving.

The [combine suspension](../game/src/simulation/suspension.ts) follows four wheel contacts on the same relief used to draw the field. Apply load transfer on acceleration, braking and turns. Let the body settle as the grain tank fills. Keep the header on its own ground-following linkage and keep the chase camera independent of body roll. This response adds visual feedback at 120 Hz. The version 1 path, braking distance, cut mask and finish remain comparable.

Check the materials from driving distance and from the cab. Players should see the tread on rubber, the grain along a wooden rail and the individual blades around the field. After cutting, leave golden stubble and scattered straw over textured brown soil. Use the Dreamlike concept and Gutland's low pass for comparison. Woot has a seated adult build, ginger hair and a beard. The [driver geometry](../game/assets/sources/README.md) is generic.

Keep editable models, generation code and texture sources separate from deployable files. Check provenance, usage terms, triangle counts and transfer costs alongside the build. Include assets in the same performance checks as procedural scenery.

## Main game Line 10

Play [the Saturday service](LEVEL-3.md) in the speedrun or in **Practice**. Use **Watch** on Line 10 to ride along. Traffic, the street signal and passenger events use bus ticks so a better harvest cannot change the city at departure. The [built-in recording](../game/src/city/line-10-v2.json) drives the production code and cannot set a personal best. Keep the original harvest practice recordings playable under rules 1.

Fleet 317 runs on a fictional network inspired by Luxembourg City. The bend, cathedral and viaduct share the space the player drives through. Choose a street after Ville Haute, serve the remaining stops in order and record the split on the last alighting step at Gare Centrale. This remains the finish in bus practice and speedruns using rules 2 and 3. The [bus guide](../game/README.md#line-10) documents the playable tolerances and timings.

[Rules 15](../game/README.md#line-10) start 34 m from the bakery and add four distinct approaches with matching kerbs and obstacles. Keep rules 2 and 3 geometry for older recordings.

Rules 3 use the amber bay for alignment. Allow one door to serve a wide arrival and reward a close, straight approach with two streams. A service request at walking pace can finish braking. Check placement again at rest and kneel automatically when the floor is too high. Keep manual kneeling and the high-platform lockout. Preserve rules 2 stop checks for previously recorded inputs.

## Main game Bangkok

[Bangkok](LEVEL-4.md) is the Level 4 finale. Jump straight from the bus to the Ducatij on the same clock. Reset the traffic timetable to local tick zero and clear held controls. Offer practice and a built-in demonstration. Use [rules 14](../game/DUCATIJ.md) for new rides and the final leg of speedrun rules 16. Retain rules 7 for the motorcycle leg of rules 8 through 13 speedruns. Keep the original recovery positions for rules 6 and earlier. Preserve the forward-only handling for rules 5. Run the first Bangkok recordings with the [rules 4 motorcycle](../game/src/simulation/motorcycle-v4.ts), preserving their original scores and traffic interactions. Older speedrun, field and bus records keep their own rules.

From rules 5 onward the [bike](../game/src/simulation/motorcycle.ts) integrates the two contact patches in two half steps per 120 Hz tick. The rider controls lean and balances the bars. Tyre force, slip and yaw determine the path. On release the rider aims down the avenue from the current position. Never pick a destination lane. Read the same [drainage field](../game/src/simulation/water.ts) for adhesion and the visible water film. Spray, short-lived tracks and reflections are visual effects and cannot change a replay.

From rules 6 onward the reverse command still brakes a moving bike. From rest it lets the rider walk the bike back at up to 1.65 m/s. Keep the steering active, roll both wheels backwards and stop at the start line, closed barriers, dividers or waiting traffic. The dedicated brake holds the bike still.

Under rules 7, check the traffic queue before placing the rider behind a railway gate after an impact. If that space is occupied, use a clear recovery point farther back on the left. Check the starting lanes too. If all five are blocked, stop upright in place. Keep the clock running.

The rider may move continuously across either carriageway and switch sides at junctions. Keep traffic on the left. Enforce the median and the outer edges of the avenue even where side streets are visible. The same rail clock controls the visible train, its signals and collision. Reward arrival time only. Record the six district splits, close passes, longest wheelie and impacts for comparison.

## What we learned from driving Line 10

| Keep | Why |
| --- | --- |
| Centre the front wheels on release and let the bus settle on its new heading. | Road alignment used to undo small steering taps. |
| Follow the heading of the front section with the camera. | Blending in the rear heading made the view rotate as the hinge straightened. The rear can still push through the joint. |
| Give the tyres finite grip and share it between braking and cornering. | Entering too fast should cause understeer. A player who brakes before the turn should be able to take a tighter line. |
| Keep parking precise and check both sections at the stop. | A driver can put the front door on the mark while the rear door is still too far from the kerb. |
| Advance the simulation at a fixed 120 Hz, independently of rendering. | A lower graphics preset should preserve the steering response and braking distance. |

The [handling tests](../prototypes/bendy-bus/tests/drive.test.mjs) exercise these behaviours, including taking the same corner at 30 and 58 km/h. Those speeds are a regression test for this route. Tune each vehicle separately.

The [bus model](../prototypes/bendy-bus/src/physics.ts) uses separate masses and yaw inertia, a damped hinge, tyre slip, longitudinal load transfer and a simpler rolling model near walking speed. Body roll, brake dive, engine sound and tyre squeal provide feedback. Its coefficients, one-second boarding rule and local personal bests belong to the prototype. Tune the truck and production bus separately.

## Project structure and tooling

| Project | Purpose | Development and verification |
| --- | --- | --- |
| [Main game](../game/) | Speedrun and practice | Bun, port 5174. Run `bun run verify` in the game. |
| [Repository tools](../README.md#repository-checks) | Shared checks and documentation | Run `bun run verify` at the root with Bun. |
| [Gutland](../prototypes/countryside/) | Repeatable scenery tour, free flight and performance benchmark | Bun, port 5175. Run `bun run verify` in the prototype, then `bun run benchmark high` for the full loop. |
| [Line 10](../prototypes/bendy-bus/) | Playable handling and stopping course | Node.js and pnpm, port 5173. Run `pnpm test`, `pnpm build` and `pnpm test:browser` with its dev server running. |
| [Shared atmosphere](../prototypes/atmosphere/) | Lighting, sky, foliage and particles used by both prototypes | No server or install of its own. Check changes in both consumers. |

The game and both prototypes use the **PlayCanvas Engine directly with TypeScript**. Vite serves and bundles each project into static files. Playwright drives Chrome for browser checks. All three builds run the same [download budget check](../tests/budget.ts) with their own runtime.

Keep package versions in each project's manifest and lockfile. CI is optional and runs only on manual dispatch. In GitHub Actions, select **Verify conventions, game and prototypes** and choose **Run workflow**. The [workflow](../.github/workflows/verify.yml) runs the root [convention checks](CONVENTIONS.md#automated-checks) and each project's checks separately.

## Rendering and loading

**Prefer WebGPU and fall back to WebGL2.** Serve over HTTPS or use localhost on the development machine. Create the [device](../game/src/graphics.ts) explicitly and pass it to PlayCanvas `AppBase`. Keep WebGPU validation, native WGSL and all three quality presets on both renderers. Write materials once in WGSL and let the [WebGL2 device](WEBGL2.md) translate them. New GPU-driven work can start on WebGPU, but give it a WebGL2 counterpart before release. Respect PlayCanvas driver restrictions, including PowerVR. Start iPhones and iPads on WebGL2 before the field loads. On a physical iPhone running iOS 27.2.1, opening Bangkok on both Medium and Low terminated WebKit’s GPU process with [invalid resource code 9](https://github.com/WebKit/WebKit/blob/main/Source/WebGPU/WebGPU/Queue.mm#L591-L594). Device creation succeeded and some losses left the HUD over a blank scene. Keep `?renderer=webgpu` available for controlled retesting. If WebGPU is missing or device creation fails, use WebGL2 at the saved quality. Keep only the current job on the GPU on phones, because iOS ends Safari’s GPU process at about 300 MB. The standalone prototypes keep their own renderers.

Show the illustrated sunrise while starting the engine. Cover practice transitions with the selected job until its first frame has been submitted. Validate the first frames before enabling input. On device loss, clear held commands and pause play. Validate the rebuilt resources and a rendered frame before showing the pause menu again. Offer a fresh WebGL2 start after WebGPU rendering or recovery fails. If both devices are unavailable, explain the problem in the selected language and offer a reload before fetching the world. Preserve settings, records, simulation rules and replay formats.

The [manual workflow](../.github/workflows/verify.yml) runs CPU checks, the production build and expected startup failures separately from positive rendering checks. By default a software WebGPU adapter draws all three jobs and exercises recovery, retry and overlapping practice loads. Set the repository variable `WEBGPU_RUNNER` to a trusted runner label with Bun support, Chrome and working hardware WebGPU for the full playthrough. Only hardware runs count towards performance comparisons.

Target **60 fps at 1080p** on desktop and a playable first scene within **three seconds at 20 Mbit/s**. The [performance guide](PERFORMANCE.md) owns the budgets, measurement method and lower-end targets.

One **Start speedrun** action prepares the field, Line 10 and Bangkok before live play. Enter the field automatically at zero. Keep the clock and held input out of preparation. Reuse prepared jobs on retry and refresh their pipelines when the graphics preset changes. Practice still loads individual jobs. Saved speedruns may prepare later jobs in the background. Check the cost of keeping all three environments resident.

Gutland demonstrates seeded placement, instancing, distance-based crop detail and a ceiling on internal resolution. Preserve the seed and camera path when comparing changes. The field benchmark exercises the cutter, crop mask, two mirrors and transfer shot. The city adds three live cab mirrors, reflections on the articulated body, street traffic, boarding and separate camera tours.

## Still open

- Delivery gameplay and where to reintroduce the truck. Route times, kerb tolerances and recovery points can be tuned after more people have driven Line 10.
- Whether the [flooded condo](../README.md#thailand) follows the bike ride and whether to clear water or fix the leak.
- The production HUD, exact colour values, final vehicle assets, lower-end reference hardware and which experiments to keep.
