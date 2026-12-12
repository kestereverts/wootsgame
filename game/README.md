# woot's game

Harvest a field in Gutland, pull alongside the waiting trailer and unload the grain. Campaign and practice share the field and keep separate personal bests. This first playable chapter ends at the truck. The [connected run](../README.md#the-first-run-through-luxembourg) will continue into Luxembourg City.

## Run locally

From `game/` with Bun 1.4.5, run `bun install --frozen-lockfile` and `bun run dev`. Open [localhost:5174](http://localhost:5174). Use Chrome with hardware acceleration for the reference run. Blender and cwebp are only needed to [rebuild assets](assets/README.md).

## Rules

Choose Campaign or Practice. The clock starts on your first driving or harvesting input. Lower the header, cut at least 95% of the field and stop with the extended pipe above the trailer. Allow the grain to finish pouring. A fast run should take about three minutes. The time target is for tuning and never ends a run.

The chase camera is the default. Switch to the cab to see the cutting edge and mirrors, or look down from the high camera to plan the next pass. Collisions cost momentum and recovery keeps the timer running. Pausing freezes the run.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Forward and reverse | W / S or ↑ / ↓ | Right / left trigger |
| Steer | A / D or ← / → | Left stick |
| Brake | Space | B |
| Lower and engage the header, or raise it | E | A |
| Extend or fold the unloading pipe | Q | X |
| Recover to the last safe checkpoint | R | Left bumper |
| Cycle chase, cab and high cameras | C | Y |
| Look around in an exterior view | Drag across the field | Right stick |
| Pause and resume | Esc or P | Menu |
| Select and confirm | ↑ / ↓ and Enter | D-pad and A |
| Show controls, toggle sound | H, M | Menu options |

English is the default. Choose **EN** on the title screen or open Settings to switch to Lëtzebuergesch. Touch controls appear on coarse pointers. Play in landscape on a phone. Desktop is the competitive target.

The field is 48 × 88 m. The 10 m cutter leaves a little room for overlap on five long passes. Aim to finish on the side nearest the truck. Keep the header down for tighter turns at cutting speed. The map shows standing wheat in gold, the trailer in red and the header ahead of the white vehicle. After 95%, the ring shows where the outlet will land when fully extended. It turns green over the trailer.

## Records and replay

The fastest finish in each mode stays in this browser with its input trace. Use Personal bests to watch it. Watch the latest finish directly from Results or copy its split and total into chat. Replaying a run cannot replace a record. If browser storage is unavailable, the best run remains available during the session. A recording covers up to 30 minutes at 120 Hz. Longer runs still finish and can be timed and shared. The online leaderboard is a later milestone.

The rules and recording format both start at version 1. The [reference recording](tests/fixtures/harvest-v1.json) fixes the expected result of 13 command changes at 20,215 ticks. The campaign and practice seed is `4755544c414e442d57484541542d3031`. There is no course reroll. The field and truck have authored dimensions. Named xoshiro128** streams drive variation in scenery and sound. A graphics change cannot advance the simulation. The [seed policy](../docs/DECISIONS.md#main-game-decisions) reserves browser entropy for a future new-course action.

The front axle starts at (19.2, 49) m, facing −Z. X points east, Z south, positive heading turns clockwise. [Commands](src/simulation/commands.ts) encode signed throttle and steering in two bytes, then flags for brake, header, pipe and recovery. Each [replay](src/simulation/replay.ts) stores alternating tick and command integers. Tick zero is the first active input. A command holds up to the next change. Actions pulse for one tick. Positions, the 384 × 704 harvest mask and results are recomputed by the live simulation. A stored result is accepted only if its format, rules, mode, seed, finish tick, coverage and threshold tick match.

| State | Entry and next step |
| --- | --- |
| Ready | Set up a fresh attempt. Camera and menu changes leave the clock at zero. |
| Driving | Advance on the first driving or harvesting command. Only forward travel with the header fully lowered cuts fresh cells. Collisions stop the machine. Recovery returns to a previous straight stretch and preserves work and time. |
| Unloading | Reach 95%, extend the pipe, position its outlet inside the trailer and stop. Lock driving and transfer for 1,440 ticks. |
| Finished | Freeze the result. A new attempt or replay resets the simulation and reuses the loaded scene. |

Pause and focus loss release controls and stop tick delivery. View changes and sound settings remain outside the recording. Keep incompatible rules separate when changing the course or physics.

## Machine and field

Each simulation tick samples the [soil profile](src/simulation/relief.ts) under four wheels. Each contact contributes a spring and a damper. The [chassis](src/simulation/suspension.ts) rises, pitches and rolls under the combined forces, including acceleration and cornering moments. The 14,300 kg empty mass, up to 3,580 kg of grain, 300 kN/m stiffness and 36.7 kN·s/m damping per wheel are tuning assumptions for this fictional machine. The chassis returns toward its empty ride height as grain flows into the trailer.

The cutter follows the higher points along its own 10 m span. The cab follows its seat and filters pitch and roll. The wheels turn at individual speeds through a corner, with a tighter steering angle on the inside rear wheel. Suspension provides motion cues. It does not change the version 1 ground path, tyre grip, collision rules or harvest scoring.

[Near wheat](src/world/wheat.ts) has eight individually rooted stems per 40 cm square. The kernels, awns and leaves are drawn into a seeded texture atlas. The stalks bend more toward their tips. Gusts cross the field and the reel pulls the closest stalks toward the knife. The distant crop groups the same plants into lighter geometry. The mask decides which stems become short stubble. The high camera and mirrors are useful for checking the next row.

The [meadow](src/world/grass.ts) combines close individual blades with moving tufts and a textured surface farther out. After cutting, dry earth, loose straw and the short stems stay visible. A [tyre map](src/world/tracks.ts) records wheel contact at 12 samples per metre. Grass bends under passing tyres and their tread darkens the soil. The map is drawn from live simulation state, clears on restart and has no effect on grip or harvest coverage.

## Sunrise and mirrors

High and Medium use a floating-point camera target with four samples per pixel on compatible WebGL 2 devices. A fixed exposure keeps turns consistent. Bloom and colour grading run before the final display transform. The HUD stays outside it. Low and devices without that target use the direct path. All presets retain directional fill, material detail, the cut line, tyre marks and both live mirrors.

High samples the shared sun shadow map along sightlines through the mist. The ground and the air see the same cloud gaps. The two rear cameras share simpler terrain, trunks and three cut-aware crop surfaces. They keep the live machine, trailer, fence and actual wheel positions. [The visual plan](../docs/VISUAL-PLAN.md) explains the experiments and tradeoffs.

On the development server, compare one effect at a time with `?indirect=0`, `?reflections=0`, `?air=0`, `?grade=0` or `?hdr=0`. The grade switch also removes bloom. These switches leave the simulation and exposure fixed and are ignored by production builds.

## Verification

Run `bun run verify` here and at the repository root. Game checks include the asset manifest, TypeScript, replay, production build size and browser play. The root checks also typecheck the simulation without browser globals. See the [conventions](../docs/CONVENTIONS.md), [design decisions](../docs/DECISIONS.md) and [performance targets](../docs/PERFORMANCE.md).

| Command in `game/` | What it exercises |
| --- | --- |
| `bun run assets:check` | Read-only validation of the [Blender pipeline](assets/README.md) with Python 3 |
| `bun test` | Command encoding, coverage, recovery, suspension, unloading conditions, saved records and deterministic playback |
| `bun run build` | Static production files in `dist/` and the shared compressed download limits |
| `bun run test:browser` | Production Chrome run, five passes through keyboard events, saved replay, controls, settings, hub contact, body angles, wind, tyre marks, graphics presets, retries and teardown |
| `bun run startup` | Fresh Chrome profile with cache disabled, 20 Mbit/s, 20 ms latency and a throttle input |
| `bun run benchmark high` | Real-time replay across cameras at 1920 × 1080 with all-pass WebGL triangle counts |
| `PROFILE=1 bun run benchmark high` | Separate diagnostic run with GPU timer queries when available, render passes, mirror triangles, target sizes, program links and camera cuts |
| `CAPTURES=/tmp/harvest bun tests/look.ts` | Matching production frames at fixed ticks, clean and with the HUD, from the menu through unloading |

Build before running the browser, startup, benchmark or capture commands. Append `cab` to `bun run benchmark high` to use the mirrors throughout the driving section. Set `CAPTURES` to an output directory for browser-test frames. The tests use the engine inspector hook and a temporary loopback server. They supply frame intervals for the exact keyboard trace and use real frames for interaction checks. The benchmark uses normal frame pacing. `bun tests/route.ts` prints the per-pass telemetry for the [reference drive](tests/route.ts).
