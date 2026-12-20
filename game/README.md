# woot's game

Harvest in Gutland, unload into the red trailer, take the night shift home on Line 10 and ride through Bangkok on a Ducatij. The speedrun cuts directly between Levels 1, 3 and 4. Open **Practice** to choose a job. **Watch** on [Line 10](../docs/LEVEL-3.md) or [Bangkok](../docs/LEVEL-4.md) plays a recorded trip from start to finish.

## Run locally

From `game/` with Bun 1.4.5, run `bun install --frozen-lockfile` and `bun run dev`. Open [localhost:5174](http://localhost:5174). Use Chrome with hardware acceleration for the reference run. Blender and cwebp are only needed to [rebuild assets](assets/README.md).

For local frame pacing checks, run `bun run dev --mode play` and open [localhost:5174/?timings=1](http://localhost:5174/?timings=1). This selects the release engine while keeping hot reload and the timing readout. Plain `bun run dev` keeps PlayCanvas debug checks enabled. Use the production build for final benchmarks.

**The game prefers WebGPU and falls back to WebGL2.** iPhones start on WebGL2 because Safari’s GPU process can crash when Bangkok opens, even on Low. For a deliberate WebGPU test, use `?renderer=webgpu`. Use HTTPS for a deployed build or another device on the network. The [renderer](src/graphics.ts) tries WebGL2 automatically when WebGPU is unavailable or initialization fails, including on PowerVR devices blocked by PlayCanvas. If the device resets during a run, the game pauses until it renders successfully again. After a WebGPU rendering or job loading failure, **Try WebGL2** starts a fresh session. Add `?renderer=webgl2` to open that mode directly and remove the parameter to try WebGPU again.

If PlayCanvas rejects a texture or model, the loading screen shows its filename and the underlying error.

Touch devices with a coarse primary pointer default to Low. WebGL2 always uses Low and leaves the saved WebGPU preset intact. The game shares the simulation, commands, audio, scoring and recordings across renderers.

## Rules

Choose **Start speedrun** to load all three jobs. Follow the progress on the preparation screen or return to the menu to cancel. Once the jobs are ready, you enter the field automatically. The clock starts on your first driving or harvesting input. Retries reuse the prepared scenes.

Choose **Practice** then **Wheat harvest** for the field alone. Lower the header, harvest at least 95% of the wheat and unload into the red trailer. Stop beside the parked truck at the gate with the pipe over the trailer. A fast run should take about three minutes. The time target is for tuning and never ends a run.

In the field the chase camera is the default. Switch to the cab to see the cutting edge and mirrors, or look down from the high camera to plan the next pass. Collisions cost momentum and recovery keeps the timer running. Pausing freezes the run.

## Line 10

It’s **Saturday, 05:00**. Choose **Practice → Line 10** to try the four approaches with Fleet 317 under rules 15. The first service or driving input starts the clock. The current speedrun uses the same approaches. **Watch** and earlier recordings keep the original streets and start parked at the bakery.

1. **Boulangerie** starts 34 m ahead. Accelerate with **W**, tap **D** to ease right, then **A** to run parallel. Brake with **Space**. Line the front door up with the pale strip across the pavement and look for **Both doors**.
2. At **Ville Haute**, leave room beside the bollards on the inside of the bend. Unwind the steering early and let the rear follow into the bay. Hold **Shift** for the right mirror. After the stop, take the dogleg to the right or the boulevard past the orangerie. Both lead to **Pont Adolphe**. **F** sounds the horn.
3. At **Avenue de la Liberté**, clear the first pair of parked cars before turning into the recess. Straighten before the shelter. Leave left of the second pair and watch the signal.
4. At **Gare Centrale**, pass the parked coach on the left. Come back right as it clears the mirror and brake before the raised island. Stay upright at the high platform. The last passenger’s step stops the bus clock. In the speedrun the timer keeps running as you take the bike.

Press **E** while stopped, coasting or braking at up to 7.2 km/h. The bus finishes braking and checks both doors again. An amber ring means the bus will kneel first. A solid green light means that door can open at ride height. Press **E** again to close when everyone is clear. **Q** lets you lower or raise the bus manually with the doors shut.

| Platform | Kerb | Step upright / lowered | Service |
| --- | ---: | ---: | --- |
| Boulangerie | 120 mm | 200 / 120 mm | Kneel |
| Ville Haute | 180 mm | 140 / 60 mm | Either height |
| Avenue de la Liberté | 160 mm | 160 / 80 mm | Kneel |
| Gare Centrale | 220 mm | 100 mm upright | Kneeling inhibited |

Aim to put the bus centreline inside the painted bay at either entrance. The game allows 1.5 m past either end of the paint and about 20° of angle. If both doors are within 1.2 m of the kerb, both can serve. If you stop wider, the closest usable entrance can still open. Touching the kerb counts. The bus stays where you parked and the passengers walk the extra distance. Back up gently or use **R** to recover a missed stop.

Kneeling takes 144 ticks, opening or closing 96, and rising 180. Each available doorway has its own queue. Anyone getting off goes first. Riders take 60 ticks to cross a step up to 120 mm or 84 on a higher one, plus time to walk from their seat or waiting spot. At Ville Haute a well-placed bus can save the lowering and refill time. Review **Line 10 splits** on the results screen to compare stops.

The [approaches](src/simulation/approaches.ts) are fictional. The [Dudelange stop study](https://www.adapth.lu/j5/index.php/news/143-shared-space-a-dudelange-phase-1) and [Luxembourg stop guide, pp. 10–12](https://www.adapth.lu/j5/a_documents/vvb_brochure_FR.pdf#page=10) informed the tactile strips, pole signs and road markings. The entry and exit space draws on [Waka Kotahi’s articulated bus tracking diagrams, pp. 10–11](https://nzta.govt.nz/assets/resources/network-infrastructure-for-articulated-buses/Articulated-buses-infrastructure-24-May-2024.pdf#page=10). The [street details](src/city/stop-details.ts) are original procedural geometry. No reference images ship with the game.

## Bangkok

[Bangkok practice uses rules 14](DUCATIJ.md). The linked notes cover the rider controls, braking, suspension, traffic and a short out-and-back ride. The speedrun uses the same bike. **Watch** plays the historical demonstration.

Start in Nana on the left of the median. **W** accelerates. Hold **S** or **↓** to brake and then walk the bike backwards. Steer as you back up and release to stop. Use **Space** to hold still at a crossing. Lean with **A** and **D**. Start a turn before reaching the gap. A short countersteer rolls the bike into the turn. Release early to leave room for the bike to stand up and settle. The rear wheel drives the bike. Hold **E** under power in a low gear to shift back. With enough grip, the front lifts. Release **E** to land before you need to steer.

The little map shows traffic ahead. Watch for scooters between cars. Cross to the right only through the openings at junctions. Traffic on that side is coming towards you. Side streets are closed to the rider. Red lamps and a bell announce a crossing train. Allow room for the traffic queue as well as your own braking distance. The clock keeps running during collisions, recovery and waits at the railway.

The finish is the chequered line at the Talat Noi market, 7.2 km from the start. Six district times help compare approaches. Close passes and wheelies are statistics. Only the time decides the record. [The level guide](../docs/LEVEL-4.md) has the route and handling details.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Forward and reverse | W / S or ↑ / ↓ | Right / left trigger |
| Steer | A / D or ← / → | Left stick |
| Brake | Space | B |
| Lower and engage the header, or raise it | E | A |
| Extend or fold the unloading pipe | Q | X |
| Recover to the last safe checkpoint | R | Left bumper |
| Open doors or request closure | E | A |
| Kneel or return to ride height | Q | X |
| Hold to lift the front under power on the bike | E | A |
| NITROS on the combine, horn on the bus and bike | F | Right bumper |
| Hold the kerb mirror or look back on the bike | Shift | Right stick click |
| Cycle chase, cab and high views, plus tracking on the bike, scenic and saloon on the bus | C | Y |
| Freeze a bus or motorcycle photo, then look around to compose or scroll to zoom | V | Pause menu |
| Look around | Click to start, move the mouse, click to hold the view | Right stick |
| Reset the view | X | Cycle the camera |
| Pause and resume | Esc or P | Menu |
| Select and confirm | ↑ / ↓ and Enter, ← / → between practice jobs | D-pad and A |
| Show controls, toggle sound | H, M | Menu options |

English is the default. Choose **EN** on the title screen or open Settings to switch to Lëtzebuergesch. Touch controls appear on coarse pointers. Play in landscape on a phone. Desktop is the competitive target.

Click the scene once for free look. A second click releases the mouse and keeps the angle. Dragging with the mouse or a finger also leaves the camera in place. Press **X** or select **Reset view** to centre it. The camera button shows **C** on keyboard and **Y** on a standard gamepad. Changing the view costs no race time before you start.

From **Photo mode**, switch viewpoints, adjust the zoom and use **Save photo** to download a PNG of the scene without the dashboard overlay. **V** or **Esc** returns to the previous screen. On touch, hold the two door indicators to check the kerb.

The wheat fits inside a 48 × 88 m plot. All the wheat is standing at the start. Follow the bends with the 10 m cutter or work in parallel passes and use the 5% allowance for the corners. Turn on the grass between the wheat and the fence. Taller wheat puts more load on the reel. Take a narrower cut to gain speed. Keep the header down for tight turns. The map shows standing wheat in gold, the trailer in red and the header ahead of the white vehicle.

Hold **F**, the right bumper or the **NITROS** button while accelerating with the header down. The combine can cut at up to 23.8 km/h. A blue flame shoots from the short exhaust stack on the right behind the cab. Release to save the rest of the seven-second charge for another pass. Restarting restores the charge.

Aim to finish near the gate with the truck on your left. After 95%, the ring shows where the outlet will land when fully extended. Extend the pipe and stop when the ring turns green over the red trailer. The grain pours automatically.

## Sound and music

When sound is enabled the game prepares a silent audio context while the field loads, so opening the output device does not interrupt the first steering input. Starting muted skips device preparation.

Click, tap or press a key to enable audio. **M** or the speaker button mutes the whole game. In Settings, press the speaker beside a channel to toggle it or adjust its slider. The three levels are saved locally. Music starts at 50% unless you already have a saved level. Moving the vehicle slider previews the current machine at idle. Use the left and right arrow keys or the D-pad to change a selected slider.

- **Vehicles & FX** covers engines, gears, contact, traffic, mechanisms, horns and warnings. Listen for fresh wheat entering the cutter, the brake release at a stop and the brief cut in power between motorcycle gears.
- **Ambience** covers wind, birds, street noise, rain and the passing trains overhead. Change camera to hear the difference between the open air, the cab and the helmet.
- **Music** has a separate [original score](assets/audio/README.md#music) for each job, the menu and the results. The road scores respond to speed and leave room for the railway warning.

## Records and replay

The fastest recorded finish in each mode stays in this browser with its input trace. Use Personal bests to watch it. Watch the latest finish directly from Results or copy its split and total into chat. Replaying a run cannot replace a record. If browser storage is unavailable, the best run remains available during the session. A recording covers up to 30 minutes at 120 Hz. Longer runs still finish and can be shared as text.

**While watching**, use the playback bar or press **1**, **2**, **4** or **8** to choose a speed. **Space** pauses or resumes in place. Drag the timeline to preview a time, then release to jump. **←** and **→** skip ten seconds. On a gamepad the D-pad changes speed vertically and skips horizontally. **Esc** still opens the pause menu.

Playback runs the original inputs at 120 simulation ticks per recorded second at all speeds. Rewinding rebuilds the scene from the recording in small batches. A jump to a later job can briefly show its loading screen. Playback starts at 1× each time and never changes the recorded time.

**Share replay or post time** on Results or the share icon in Personal bests opens two options. **Copy replay link** uploads an unlisted recording. Anyone with the link can watch it. **Post to leaderboard** shares the driver name, time and replay publicly. Both options are voluntary. A shared replay never sets a personal best.

**Leaderboard** ranks the speedrun and each practice job separately. Current rules appear first, with older times grouped by version. The fastest 50 runs per group are shown. Each playable row has watch and copy-link controls.

The [replay service](server/README.md) runs alongside Vite locally. Public hosting needs a persistent database and an API route in addition to the static files.

Record format 1 keeps scores separate by rules version. Harvest practice uses rules 13. Speedruns use rules 16. The original rectangular harvest and first speedruns used rules 1. The first connected speedrun and Line 10 runs used rules 2, including field ticks and four city splits. Rules 3 add more forgiving stop positioning and automatic stopping and kneeling. Rules 4 introduced Bangkok. Rules 5 introduced the two-tyre simulation. Rules 6 introduced reverse. Rules 7 check for waiting traffic when recovering at the start or after a train impact. Rules 8 introduced the tapered field, crop load and moving truck. Rules 9 start with an untouched crop and curve the fence around the planting. Rules 10 park the truck at the gate again and require a stop to unload. Rules 11 fire one continuous NITROS burst. Rules 12 let you split three seconds across passes. Rules 13 increase the charge to seven seconds. Speedruns through rules 13 retain the original approaches and motorcycle handling. Rules 14 update Bangkok practice and rules 15 update Line 10 practice. Rules 16 combine the rules 13 harvest, rules 15 bus and rules 14 bike. The [reference ride](src/bangkok/night-v5.json) uses the dedicated brake and takes 22,019 ticks under rules 5, 6 and 7, with a 15.304 m wheelie and no impacts. The [earlier ride](src/bangkok/night-v4.json) finishes at its original 22,035 ticks. Earlier runs remain watchable under Personal bests with their original rules. The [reference recording](tests/fixtures/harvest-v1.json) fixes the expected result of 13 command changes at 20,215 ticks. The speedrun and practice seed is `4755544c414e442d57484541542d3031`. There is no course reroll. The field and truck have authored dimensions. Named xoshiro128** streams drive variation in scenery and bird calls. A graphics change cannot advance the simulation. The [seed policy](../docs/DECISIONS.md#main-game-decisions) reserves browser entropy for a future new-course action.

The combine’s front axle starts at (19.2, 49) m, facing −Z. X points east, Z south, positive heading turns clockwise. [Commands](src/simulation/commands.ts) encode signed throttle and steering in two bytes, then flags for brake, header, pipe and recovery. The bus uses the two implement flags for doors and kneeling. The bike uses the first flag as a held rider weight shift. The horn bit fires a single burst in rules 11 and records held NITROS from rules 12 onward. It sounds the horn on the bus and motorcycle. Each [replay](src/simulation/replay.ts) stores alternating tick and command integers. Tick zero is the first active input. A command holds up to the next change. Discrete actions pulse for one tick. Positions, the 384 × 704 harvest mask and results are recomputed by the live simulation. A stored result is accepted only if its format, rules, mode, seed, finish tick, coverage and threshold tick match.

| State | Entry and next step |
| --- | --- |
| Ready | Set up a fresh attempt. Camera and menu changes leave the clock at zero. |
| Driving | Advance on the first driving or harvesting command. Only forward travel with the header fully lowered cuts fresh cells. Collisions stop the machine. Recovery returns to a previous straight stretch and preserves work and time. |
| Unloading | After reaching 95%, stop with the extended pipe over the parked trailer. Lock driving and transfer for 1,440 ticks. |
| Handover | On the last unloading tick transfer control to 317 and clear held controls. The following tick belongs to the city. |
| Service | Drive, lower if needed, open, board, close and rise. Each stop unlocks the next one. At the terminus, finish or change to the bike according to the recording version. |
| Riding | Run the street timetable from local tick zero. Each 1,200 m records one split. The last one finishes the speedrun. |
| Finished | Freeze the result. A new attempt or replay resets the simulation and reuses the loaded scene. |

Pause and focus loss release controls and stop tick delivery. View changes and sound settings remain outside the recording. Keep incompatible rules separate when changing the course or physics.

## Machine and field

Each simulation tick samples the [soil profile](src/simulation/relief.ts) under four wheels. Each contact contributes a spring and a damper. The [chassis](src/simulation/suspension.ts) rises, pitches and rolls under the combined forces, including acceleration and cornering moments. The 14,300 kg empty mass, up to 3,580 kg of grain, 300 kN/m stiffness and 36.7 kN·s/m damping per wheel are tuning assumptions for this fictional machine. The chassis returns toward its empty ride height as grain flows into the trailer.

The cutter follows the higher points along its own 10 m span. The cab follows its seat and filters pitch and roll. The wheels turn at individual speeds through a corner, with a tighter steering angle on the inside rear wheel. Suspension provides motion cues. It does not change the version 1 ground path, tyre grip, collision rules or harvest scoring.

Each planted 12.5 cm cell anchors a [wheat plant](src/world/wheat.ts). The [GPU selector](src/world/wheat-visibility.ts) builds separate lists for the player and each mirror, then draws them indirectly. Only the simulation changes the harvest mask. The kernels, awns and leaves are drawn into a seeded texture atlas. The stalks bend more toward their tips. Gusts cross the field and the reel pulls the closest stalks toward the knife. The distant crop groups the same plants into lighter geometry. The mask decides which stems become short stubble. The high camera and mirrors are useful for checking the next row.

The [meadow](src/world/grass.ts) combines close individual blades with moving tufts and a textured surface farther out. After cutting, dry earth, loose straw and the short stems stay visible. A [tyre map](src/world/tracks.ts) records wheel contact at 12 samples per metre. Grass bends under passing tyres and their tread darkens the soil. The map is drawn from live simulation state, clears on restart and has no effect on grip or harvest coverage.

## Sunrise and mirrors

On WebGPU, High and Medium use a floating-point camera target with four samples per pixel when available. A fixed exposure keeps turns consistent. Bloom and colour grading run before the final display transform. The HUD stays outside it. Low and devices without that target draw directly to the canvas. All presets retain the cut line, tyre marks and both live mirrors.

WebGL2 draws directly to the canvas with a 737,280-pixel ceiling. [Instanced wheat](src/world/webgl-field.ts) reads the simulation mask in each view. Line 10 retains live mirrors and cab indicators. [Bangkok GLSL](src/bangkok/webgl-night.ts) draws traffic, barriers and signals from the same game state and samples the drainage map for wet patches. It uses simple lighting and rain without compute, planar reflections or tyre wakes. Preparation draws real cab and chase frames for each job and waits on WebGL fences.

High samples the shared sun shadow map along sightlines through the mist. The ground and the air see the same cloud gaps. The two rear cameras share simpler terrain, trunks and separate wheat and stubble lists. They keep the live machine, trailer, fence and actual wheel positions. [The visual plan](../docs/VISUAL-PLAN.md) explains the experiments and tradeoffs.

On the development server, compare one effect at a time with `?indirect=0`, `?reflections=0`, `?air=0`, `?grade=0` or `?hdr=0`. The grade switch also removes bloom. These switches leave the simulation and exposure fixed and are ignored by production builds.

## Luxembourg rendering

[The city](src/city/index.ts) loads separately. The road surface, curb geometry, platform markings and moving traffic follow [the simulation streets](src/simulation/streets.ts). Road surfaces use two scales of aggregate, tyre paths, repair seams and glancing sun. The view across the Pétrusse combines a sculpted gorge, rolling mist, elevated terraces, a three-spired cathedral and a double stone arch. A train crosses the road to the station.

The [Blender bus](assets/scripts/bus/README.md) keeps the suspension, wheels, dial needles, steering, rocker switches, folding joint and four door leaves on their own frames. High and Medium use the engine's planar renderer for exterior reflections. Both the front and rear saloon have their own plane. The cab has three live mirrors, including the aisle. Reflections, flags, walking, sitting, sound, photos and replay cuts do not control the physics.

[Baked light](assets/README.md#luxembourg-and-fleet-317) follows both routes. The same sky visibility and reflected sunlight reach the buildings and the moving coach. The saloon has its own lighting in the two suspension frames. The bakery lamps illuminate the counter and pavement. The enamel picks up the street from the existing window reflection cameras. On compatible High and Medium devices the city has a separate golden-hour grade with a cooler shadow colour.

In the development build, use `?indirect=0` for uniform sky and ground fill, `?saloon=0` to remove the interior lighting volume or `?cityGrade=0` for the harvest grade. Compare the same [Line 10 recording](../docs/LEVEL-3.md#reproduce-the-gallery) with each switch. Check the boarding step, the cream stripe under the trees, the road from the cab and the aisle on the bridge.

## Night rendering

The [monsoon](src/bangkok/rain.ts) uses the player camera’s motion to stretch the rain across the exposure. Streetlights and vehicle lights pick out warm and cool highlights. A near layer times the splash of each drop to a ring on the road. Compare the opening, the first gate at 0:34–0:38 and the bridge at 2:44 using **Practice → Bangkok → Watch**.

[Bangkok](src/bangkok/index.ts) loads before a live speedrun, during the bus leg of a saved speedrun or on demand in practice. The [Ducatij](assets/scripts/ducatij/), [traffic fleet](assets/scripts/bangkok/), [railway hardware](assets/README.md#bangkok-crossing-hardware), [street kit](assets/README.md#bangkok-street-kit) and fourteen surface and city maps load separately from the opening field. The [material scans](assets/textures/README.md) include aggregate, fractures, concrete and leather. Street cameras supply local reflections, and the headlamp casts shadows from its position on the sprung frame. On High, the HDR camera integrates scattering through the air and darkens contact edges. In helmet view the rear camera feeds the two stem mirrors and a lens effect refracts the street through droplets.

The [tyre history](src/bangkok/wake.ts) records wheel motion and contact wetness on each simulation tick. The renderer uses these samples for splash, airborne droplets, mist and patches of displaced water. See the [level guide](../docs/LEVEL-4.md) for modelling choices, sources and limitations.

Bangkok prepares its camera pipelines before the practice clock starts. The speedrun preparation screen also warms the reflection mipmaps and night camera effects before the first timed input. On High and Medium, [adaptive resolution](src/world/resolution.ts) can step the scene down to 90%, then 80% of each canvas dimension if frames keep arriving late. The cockpit, traffic lights, rain and water effects stay enabled. The HUD keeps its original resolution and photo mode restores the full scene. Use `?adaptive=0` on the dev server to compare a fixed resolution.

Choose **Low** for integrated graphics. It uses a [fixed pixel budget](../docs/PERFORMANCE.md#low-on-integrated-graphics) and a single sample per pixel. In Bangkok the traffic still follows the same timetable. Cars use the street light volume, headlamp and storefront reflections for their paint, with smaller meshes beyond seven metres. Rain, spray, brake lamps and wet roads remain visible. Expect sharper stair steps on cables and railings than on Medium or High.

Near the railway gates the renderer also checks for work backing up on the GPU. Queue delays alone can trigger only the first step. The game waits until traffic clears the crossing before restoring detail. See the [first-train measurements](../docs/PERFORMANCE.md#bangkok-practice-on-a-cold-gpu).

Open the dev server with `?timings=1` and press **Esc** after a hitch or a drop in detail. The pause and results screens show the longest frame, its race time and counts over 25 and 50 ms. If the scene scaled down, the report also shows its lowest size and the time it first reached that size. The report stays in memory and resets with the next attempt. This readout is excluded from the production build.

## Verification

Run `bun run verify` here and at the repository root. Game checks include the asset manifest, TypeScript, replay, production build size and browser play. The root checks also typecheck the simulation without browser globals. See the [conventions](../docs/CONVENTIONS.md), [design decisions](../docs/DECISIONS.md) and [performance targets](../docs/PERFORMANCE.md).

| Command in `game/` | What it exercises |
| --- | --- |
| `bun run assets:check` | Read-only validation of the [art and audio pipelines](assets/README.md) with Python 3 |
| `bun run listen` | Render and check all three opening mixes in Chrome. Set `CAPTURES=/tmp/mixes` to write the full stereo WAVs. |
| `bun test` | Command encoding, coverage, recovery, suspension, unloading conditions, saved records and deterministic playback |
| `bun run build` | Static production files in `dist/` and the shared compressed download limits |
| `bun run verify:base` | Asset manifest, lint, types, simulation, build and rejection checks when both renderers are unavailable |
| `bun run test:webgl2` | Automatic fallback including PowerVR, frame readbacks, context loss, settings, replay seeking and retry |
| `bun tests/first-speedrun.ts --webgl2` | Force WebGL2 for the live keyboard route with sound and compare the saved run with the reference |
| `bun run test:webgpu` | Read back every job, reset devices, check recovery and retry, and overlap scene loads in both orders |
| `WEBGPU_CORE=1 WEBGPU_HARDWARE=1 bun run test:browser` | Require a hardware adapter and request no optional WebGPU features or extra limits |
| `WEBGPU_CORE=1 WEBGPU_SOFTWARE=1 bun run test:webgpu` | Isolated Chrome SwiftShader checks at 480 × 270 against the local production build for CI machines without GPUs |
| `bun run test:browser` | Production Chrome run, five keyboard passes, replays, cross-tab records, controls, settings, hub contact, body angles, wind, tyre marks, graphics presets, retries, [overlapping practice loads](tests/loading-browser.ts) and teardown |
| `bun run startup` | Fresh Chrome profile with cache disabled, 20 Mbit/s, 20 ms latency and a throttle input after automatic preparation. Append `--practice` for the field alone |
| `bun run benchmark high` | Real-time replay across cameras at 1920 × 1080 counting triangles on WebGPU render pass encoders, including instances and mip generation |
| `bun run benchmark high bus` | Full-speed Line 10 with camera changes. Append `--legacy` for rules 3. Append `cab` for all three mirrors, or set `LONG=1` for the boulevard |
| `bun run headroom high` | Measure [rendering headroom](../docs/PERFORMANCE.md#bangkok-rendering-headroom) at nine fixed Bangkok views. Use `medium` or `low` for older hardware. |
| `bun run headroom low --gpu-budget` | Require hardware WebGPU timestamps and check the 25 ms GPU budget at each view. |
| `WEBGPU_HARDWARE=1 bun run benchmark low bangkok --check-pace` | Check Low at normal speed on a 60 Hz reference display. Replace `bangkok` with `bus` or omit it for the harvest. |
| `bun run handover low` | Check single-sample background pipeline preparation and both switches on Low. Add `--check-pace` with `WEBGPU_HARDWARE=1` to flag clustered stalls. |
| `bun run benchmark high bangkok` | Full-speed 1080p night ride with camera changes. Append `--legacy` for rules 7. Append `cab` for the helmet view and live mirrors. |
| `CAPTURES=/tmp/bangkok bun tests/night-look.ts` | Fixed frames from the production ride. Set `HUD=1` for instruments or select shots with `SHOTS=0:0,10:1,18:3,36:0,124.4:0,167:2`. |
| `WEBGPU_HARDWARE=1 bun tests/first-speedrun.ts` | Measure preparation, then drive the current route with keyboard events and sound. Use `--opening` for just the first 38 seconds. Check both transfers and compare the saved commands and results. Add `FULL=1` for real time throughout. |
| `bun run handover` | Check both vehicle changes, memory and loader visibility. Verify hidden scenes prepare render and compute pipelines asynchronously with one request in flight. |
| `WEBGPU_HARDWARE=1 bun tests/bangkok-handover.ts high --prepared --check-pace` | Prepare a speedrun, then seek a recording near the bike switch. Check the visible rev counter through the first upshift, new pipelines and frames over 50 ms. Omit `--prepared` to test replay loading alone. |
| `bun tests/practice-browser.ts` | Open Bangkok through Practice with sound and immediate throttle. Check pipeline scheduling, the first camera switch, resolution under load and full-size photo mode. |
| `bun tests/lighting-browser.ts` | Read GPU lighting and tyre wave data, switch off one carriage window at tick 4,320, move an occluder into the light path, check shade and sheltered rain under a shop awning and verify the restored frame |
| `FULL=1 bun run handover` | Play the entire connected recording in real time with audio, checking all splits, close passes, impacts and loader visibility through the finish |
| `CAPTURES=/tmp/line10 HUD=1 bun tests/line-look.ts` | Fixed ticks in the production recording. Override with `SHOTS=0:0,20:0,24:1,84:3,90:4` for seconds and camera index |
| `MOVIE=/tmp/bangkok.webm bun tests/line-film.ts bangkok` | Record the directed Bangkok replay from the canvas and game audio to a fresh WebM file |
| `MOVIE=/tmp/line10.webm bun tests/line-film.ts` | Record the built-in ride from the WebGPU canvas and game audio to a fresh WebM file |
| `PROFILE=1 bun run benchmark high` | Separate diagnostic run with WebGPU timestamps when available, render passes, mirror triangles, target sizes, pipeline creation and camera cuts |
| `CAPTURES=/tmp/harvest bun tests/look.ts` | Matching production frames at fixed ticks, clean and with the HUD, from the menu through unloading |
| `bun tests/shaders/capture.ts --device-profile tests/shaders/devices/firefox-162-macos.json --profile firefox-162` then `bun tests/shaders/compile.ts --corpus .shader-corpus/firefox-162` | Capture the WGSL Firefox 162 receives and run all eleven gates with pinned Naga, Tint, DXC, Metal and spirv-val. A full-feature Chrome capture contains `enable subgroups`, which Naga rejects, so gate it with `--gates tint,tint-hlsl,tint-msl,tint-spirv,bindings,limits,features`. See [profiles](../docs/SHADERS.md#capture-profiles-and-real-hardware). |
| `bun run gpu:generate` and `bun run gpu:check` | Regenerate or verify the TypeGPU-generated WGSL in `src/bangkok/water-normal.generated.ts`, `src/world/sway.generated.ts`, `src/shaders/numerics.generated.ts`, `src/shaders/filtering.generated.ts`, `src/bangkok/brdf.generated.ts`, `src/world/daylight.generated.ts` and `src/bangkok/night.generated.ts`, and the Bangkok emitter layouts in `src/bangkok/{vehicle-light,sign-light,train-pane}.generated.ts` from `gpu/emitters.ts`. `bun run build` and `bun test` run the read-only check, which tolerates only CRLF line ends; the repository's `.gitattributes` keeps these files LF in every checkout. To change an emitter record, edit `gpu/emitters.ts`, regenerate, update `tests/emitter-layout.ts`, then run `bun test` and the readback below. |
| `bun tests/shaders/water-normals-browser.ts` | Byte-for-byte parity of the generated water normal encoding with the original kernel |
| `bun tests/shaders/brdf-browser.ts` | Bit-for-bit parity of the generated Bangkok BRDF with the previous handwritten functions, and the zero result for opposite view and light directions |
| `bun tests/shaders/daylight-browser.ts` | Bit-for-bit parity of the generated Gutland and Line 10 sky, rays and aerial perspective with the previous expressions, finite results at the pole and toward the sun, and full back-seam blending |
| `bun tests/shaders/night-browser.ts` | Bit-for-bit parity of the generated Bangkok sky, haze on both scattering paths and neon colour with the previous code, and u = 0.57 at both poles |
| `bun tests/shaders/emitters-browser.ts` | GPU readback of the production-packed emitter buffer: every vehicle and sign field in both mask halves, awning measurements and `paneAt` at the edges, compared bit for bit with the hand-checked offsets |
| `bun tests/shaders/numerics-browser.ts high,medium,low` | Check HDR targets for invalid values, MSAA edges, black specks and frozen-frame determinism at the canvas's own resolution, plus sub-pixel flicker, from every manual camera in every job. `--update-baseline` rewrites the M5 flicker baseline only when every other check passes. |
| `bun tests/shaders/library-browser.ts` (and the other `*-browser.ts` parity suites) | Run kernels through the shared [GPU harness](tests/shaders/gpu-harness.ts): one device, input at binding 0, output at binding 1, readback and disposal. Each suite keeps its own reference and assertions. Add `WEBGPU_SOFTWARE=1` for SwiftShader. |
| `bun tests/shaders/matrix.ts --browser chrome` | Run capture, numerics and library on this machine's GPU. Each suite must log the adapter it used: the requested browser, not a fallback adapter, from the expected vendor (Apple by default on macOS). It refuses `WEBGPU_SOFTWARE`, `WEBGPU_CORE` and a conflicting `WEBGPU_BROWSER`. See [Hardware matrix](../docs/SHADERS.md#hardware-matrix). |

Build before running the browser, startup, benchmark or capture commands. Append `cab` to `bun run benchmark high` to use the mirrors throughout the driving section. Set `CAPTURES` to an output directory for browser-test frames. The tests use the engine inspector hook and a temporary loopback server. They supply frame intervals for the exact keyboard trace and use real frames for interaction checks. The benchmark uses normal frame pacing. `bun tests/route.ts` prints the per-pass telemetry for the [reference drive](tests/route.ts).

The [browser harness](tests/preview.ts) rejects WebGL context requests in WebGPU tests. Compatibility tests explicitly allow WebGL2. It allows 10 s from navigation to the first drawn frame, 30 s on Windows hardware (Firefox on the UHD 770 took 10.6 s) and 120 s on SwiftShader. The [recovery test](tests/webgpu-browser.ts) destroys a real device with a simulated recoverable loss reason during each job. It compares GPU readbacks of the harvest, tracks, city signs and rain history before and after the reset, checks the frozen clock and tests retry after a failed frame or restoration. Software checks exercise rendering only. Use the hardware run for [performance measurements](../docs/PERFORMANCE.md#webgpu-migration).

The [film recorder](tests/line-film.ts) requests 30 WebGPU frames per second while the replay and audio run in real time. Set `SECONDS_TO_RECORD` for a short clip. When `ffprobe` is available, the command also reports the encoded video frame count, average rate and longest gap. The recorder’s draw rate is independent of normal gameplay.

The [PlayCanvas 2.24.4 patch](patches/playcanvas@2.24.4.patch) lets [background preparation](src/city/warm.ts) compile pipelines without submitting unfinished draws. The [Bangkok compute kernels](src/bangkok/compute.ts) prepare their layouts asynchronously before constructing the engine jobs. Bun applies the patch during installation. When updating PlayCanvas, check for native async pipeline support and run the handover test on a fresh install. A visible draw always has a synchronous path if its pipeline is still pending.
