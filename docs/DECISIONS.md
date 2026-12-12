# Project decisions

This is the record of choices to carry into the main game. The [README](../README.md) describes the proposed run in more detail. The prototypes let us test individual ideas before integrating them.

## The game

- **Make it for woot and the group.** A friend should be able to open a link and play in a browser. Use Manuel's real stories and the jokes we share. He drove trucks and buses. The fact that he never farmed is the reason the game starts in a combine.
- **Race one clock through connected jobs.** Harvest wheat in Luxembourg, deliver the grain by truck to a bakery in Luxembourg City, then carry passengers in an articulated bus. Keep the player in the same run through the handovers. Each job should reward a skill the player can improve on the next attempt.
- **Make the machines feel different.** Keep basic controls familiar. Reward planning the last harvesting pass, lining up the trailer and leaving room for the back of the bus. The route and handling should be learnable across retries.
- **Make retries comparable.** Keep the starting conditions consistent so the player can tell whether a different line or braking point saved time. Use splits to show where time changed. The individual split triggers are still being worked out.
- **Use dreamlike realism throughout.** Treat the ordinary tasks seriously. The setting, lighting and palette change with the job. The [art guide](../ART-DIRECTION.md) records the chosen look, the five-level colour script and the two in-engine references.

## What we learned from driving Line 10

| Keep | Why |
| --- | --- |
| Centre the front wheels on release and let the bus settle on its new heading. | Road alignment used to undo small steering taps. |
| Follow the heading of the front section with the camera. | Blending in the rear heading made the view rotate as the hinge straightened. The rear can still push through the joint. |
| Give the tyres finite grip and share it between braking and cornering. | Entering too fast should cause understeer. A player who brakes before the turn should be able to take a tighter line. |
| Keep parking precise and check both sections at the stop. | A driver can put the front door on the mark while the rear door is still too far from the kerb. |
| Advance the simulation at a fixed 120 Hz, independently of rendering. | A lower graphics preset should preserve the steering response and braking distance. |

The [handling tests](../prototypes/bendy-bus/tests/drive.test.mjs) exercise these behaviours, including taking the same corner at 30 and 58 km/h. Those speeds are a regression test for this route. Tune each vehicle separately.

The [bus model](../prototypes/bendy-bus/src/physics.ts) uses separate masses and yaw inertia, a damped hinge, tyre slip, longitudinal load transfer and a simpler rolling model near walking speed. Body roll, brake dive, engine sound and tyre squeal provide feedback. Its coefficients, one-second boarding rule and local personal bests belong to the prototype. The main game's vehicle implementation remains open.

## Project structure and tooling

| Project | Purpose | Development and verification |
| --- | --- | --- |
| [Main game](../README.md#run-the-main-project) | Browser game entry point. Currently a PlayCanvas startup and resize check. | Bun, port 5174. Run `bun run verify` at the root. |
| [Gutland](../prototypes/countryside/) | Repeatable scenery tour, free flight and performance benchmark | Bun, port 5175. Run `bun run verify` in the prototype, then `bun run benchmark high` for the full loop. |
| [Line 10](../prototypes/bendy-bus/) | Playable handling and stopping course | Node.js and pnpm, port 5173. Run `pnpm test`, `pnpm build` and `pnpm test:browser` with its dev server running. |
| [Shared atmosphere](../prototypes/atmosphere/) | Lighting, sky, foliage and particles used by both prototypes | No server or install of its own. Check changes in both consumers. |

Use the **PlayCanvas Engine directly with TypeScript**. The project lives in Git, builds to static files and can be developed locally without a hosted editor. Bun runs the main project's package management, scripts and unit tests. Vite serves and bundles the browser code. Biome checks formatting, lint rules and imports. TypeScript 7 checks browser code separately from Bun tooling. Playwright drives Chrome for browser checks.

Keep dependency versions in the [package manifest](../package.json) and lockfiles. The [main CI workflow](../.github/workflows/verify.yml) runs a frozen install and the root verification command. The prototypes retain their own dependencies, tests and build outputs. A green root check alone says nothing about either prototype.

## Rendering and loading

Target **60 fps at 1080p** on desktop and a playable first scene within **three seconds at 20 Mbit/s**. The [performance guide](PERFORMANCE.md) owns the budgets, measurement method and lower-end targets.

Use the time spent in one job to prepare the next. The player can see the truck from the field before the city needs to be ready. Check the cost of having both environments in memory at the handover.

Gutland demonstrates seeded placement, instancing, distance-based crop detail and a ceiling on internal resolution. Preserve the seed and camera path when comparing changes. The next useful test includes a vehicle, working mirrors and harvesting effects at cab height.

## Still open

- The exact locations and routes in Luxembourg, the bakery night shift, handover shots, harvest percentage, checkpoint rules and split triggers.
- The [Bangkok motorcycle ride and flooded condo](../README.md#two-more-level-ideas-for-thailand) are planned themes with agreed palettes. Their order, the transition to Thailand and whether the condo revolves around clearing water or fixing the leak are proposals.
- The production HUD, exact colour values, final vehicle assets, lower-end reference hardware and which prototype code to bring into the main game.
