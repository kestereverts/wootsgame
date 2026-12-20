# Development conventions

These conventions apply to the current prototypes and [the main game](../game/README.md). Keep [Gutland](../prototypes/countryside/) and [Line 10](../prototypes/bendy-bus/) independent, each with its own runtime dependencies, server and build. All three can consume [shared atmosphere](../prototypes/atmosphere/).

## Code

- Keep TypeScript strict. Never use `any`, explicit or implicit. Give external data an `unknown` boundary and validate it before use.
- Never cast through `unknown` with `as unknown as` or equivalent angle brackets. Narrow the value, correct the source type or write an adapter.
- Default to no code comments. Use one only to explain a hack, a non-obvious constraint or a workaround. Explain why it is necessary. Put design decisions in the docs.

Keep the main game under `game/`. Follow the [asset pipeline](../game/assets/README.md) for editable sources, provenance, exports and size checks. Only runtime exports belong in the public directory.

## Simulation

- **The simulation owns gameplay state.** Input adapters submit commands. Rendering, UI, audio and storage consume read-only state. Keep physics, scoring and progression independent of PlayCanvas, devices, browser globals, asset load order and saved records. Put new simulation modules under the game or relevant prototype’s `src/simulation/`.
- **Use consistent units.** Use metres, seconds, kilograms, radians and their derived units for physics. Specify axes, origins and positive rotation at coordinate boundaries. Convert to degrees for engine APIs that require them and to km/h for the HUD. Keep race time in integer ticks.
- **Make transitions explicit.** Define the entry conditions, allowed successors and effects of each state. Prefer representations that rule out impossible combinations. Pausing advances no ticks. Once finished, further driving commands cannot change the run. Only restart creates a fresh attempt.
- **Normalize input.** Map keyboard, touch and any future controller bindings to the same gameplay commands. Clear held inputs on pause, focus loss and restart. A replay must exercise the live simulation through the same command path.

## Deterministic runs

For a given rules version and seed, the same commands on the same ticks must produce the same gameplay state and result.

- Advance gameplay at the [agreed 120 Hz](DECISIONS.md). Use tick counts for splits, penalties and deadlines. Rendering may group ticks or interpolate between them.
- Record the version, seed and ordered, tick-indexed commands after input mapping. Include every choice that affects the run. Replaying saved positions would hide divergence.
- Start each retry with fresh input queues, random streams and pending events. Resolve ties in a stable order. Keep seeded gameplay randomness separate from cosmetic effects.
- **Version saved data and personal bests.** Identify the format and compatible rules. Change the version when physics, timing, scoring or course changes invalidate comparisons. Validate saved data, migrate compatible records deliberately and keep incompatible results separate. Reject incompatible replay versions explicitly.
- Compare gameplay checkpoints and the finish under different render schedules. Line 10 exercises a fixed course at one, two and four ticks per update. Gutland checks seeded generation separately.

## Resources and performance

- **Avoid allocations in hot loops.** Reuse scratch space and buffers. Measure allocations and frame pacing before accepting an exception. Record the reason and measurements in the change description. Review helper calls, temporary collections and closures as well as constructors.
- **Give resources an owner.** The creator must release or explicitly transfer ownership of listeners, timers, audio, GPU resources and pending work. A retry resets run state and reuses the scene. Check repeated restarts for growth and verify teardown disables old handlers.
- **Check [performance budgets](PERFORMANCE.md).** Compare the same seed, route, preset, viewport and hardware. Report cold load and download size, median, p95, p99 and worst frame intervals, hitches over 50 ms, draws, triangles and tracked memory. Investigate regressions even when averages look good.

## Reproducible bugs

Include the revision and rules version, prototype, seed or fixed course, initial state, tick-indexed command trace, first failing tick or checkpoint, expected result and observed result. Include the browser, device, graphics settings and frame schedule when relevant. Reduce the trace to the shortest reproducer you can replay. Keep a regression case for the fix.

## Tests and handover

Prefer end-to-end tests for player actions and formal verification for precise invariants. State the bounds of exhaustive checks. For example, Line 10 checks the boarding transition at each stop for every possible dwell counter with and without eligibility. That covers the discrete rule, not all vehicle poses. Use focused tests for calculations and regressions. Never add, run or require mutation tests.

Always verify changes empirically before handover. Run the [affected project's checks](DECISIONS.md#project-structure-and-tooling) and exercise the changed behavior directly. For gameplay, replay the relevant inputs. For visual changes, inspect motion from the player's camera and measure changed rendering costs. Report what ran, what you observed and any gaps. Mark blocked checks as unverified.

## Automated checks

| Check | Coverage |
| --- | --- |
| Root `bun run lint:conventions` | Prototype boundaries, explicit `any`, casts through `unknown`, direct clock and random sources, explicit `new` in named tick functions and inline frame handlers, object/array literals and arrow functions in simulation ticks, Stryker dependencies and commands |
| Main game `bun tests/shaders/lint.ts` | WGSL authoring rules for painted attributes, raw varyings in domain functions and FP64 literal selections. See [shader reliability](SHADERS.md). |
| Root `bun run verify` | Lint, tooling types, rule tests and a separate simulation type check with only ECMAScript globals |
| Main game `bun run verify` | Asset manifest, types, simulation, replay, production build budgets, unsupported browser checks, WebGPU recovery, WebGL2 fallback and Chrome playthrough |
| Both prototype builds | Strict TypeScript and compressed build budgets |
| Line 10 tests | Physical units, handling, discrete transitions, replay, keyboard and on-screen controls, score isolation, restart and teardown |
| Gutland verification and benchmark | Seeded generation, pixel ceilings, browser behavior, teardown and full-tour resource limits |

The [simulation type check](../tsconfig.simulation.json) covers the main game simulation, Line 10's drive and physics, Gutland's terrain and new simulation modules. Gutland's camera path also gets clock and randomness checks. Review indirect dependencies, APIs returning `any`, hidden allocations, unit conversions, version decisions, comment necessity and verification evidence. The mutation testing ban applies to every tool. Lint alone cannot establish determinism.
