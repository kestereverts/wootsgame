Follow [Development conventions](docs/CONVENTIONS.md) in every project. No TypeScript `any` or `as unknown as`. Comment only hacks, unclear code or workarounds. Preserve live input replay for each version and seed. Prefer end-to-end tests and formal verification. Never use mutation testing. Always verify changes empirically before handover and report the evidence and gaps.

Read [Project decisions](docs/DECISIONS.md) before changing gameplay, handling or project structure. Build the main game in `game/`. Follow [asset conventions](game/assets/README.md). Keep Gutland and Line 10 independent and check each affected prototype with its own scripts.

The simulation owns gameplay. Use SI units and radians, explicit transitions and device-independent commands. Version records and include reproducible traces in bug reports. Reuse resources in hot loops, release them on teardown and check performance budgets.

**Test the first speedrun a player experiences.** For rendering, loading or performance changes, launch the production build in a fresh Chrome profile with the shader disk cache disabled (`--disable-gpu-shader-disk-cache`). Choose **Start speedrun** and drive immediately with live input and sound on. Check frame intervals during the opening seconds of each job, while the next scene loads and at both handovers. Practice and replay tests supplement this check.

Keep cold and warm results separate. A smooth repeat or high average FPS can hide first-run stalls. Investigate clusters of slow frames and stalls tied to the same gameplay event. Record isolated peaks on a busy machine without chasing a perfectly clean run. Run `bun run handover` in `game/` to verify [background pipeline compilation](docs/PERFORMANCE.md#speedrun-background-loading) stays asynchronous. Recheck fixes under the original conditions and add a regression check for the cause.

**Dreamlike realism is the definitive art direction.** Before visual work, read [ART-DIRECTION.md](ART-DIRECTION.md) and inspect its concept image and relevant prototype captures. Follow the level colour script. Use the Dreamlike prototype captures as the visual baseline. The other studies and the Original toggle are comparison material. Review changes in motion from the player's camera and check the [performance targets](docs/PERFORMANCE.md) when rendering costs change.

Use the skills for PlayCanvas as well as this link for full documentation: https://developer.playcanvas.com/llms-full.txt

Pick official examples and scripts over inventing things from memory whenever possible.

Inspect this PlayCanvas Engine project before building or editing. Reuse its existing patterns and
check the installed PlayCanvas types or official API reference instead of guessing APIs.

# TypeGPU

This project is transitioning to use TypeGPU. Its API is newer than most models' training data.
Before writing or fixing TypeGPU code, read node_modules/typegpu/skills/typegpu/SKILL.md
and the references it names. They match the installed version, and the .d.ts files in
node_modules/typegpu are the exact API.

In 'use gpu' functions:

- Vectors, matrices, structs and arrays are references. Copy them (d.vec3f(v)) before
  assigning to a let, or use const.
- Write d.f32(1) where a float is needed. Scalar a / b divides as floats; use
  std.intdiv for integers. Shift u32 right with >>>.
- Use `std.*` math, not `Math.*`.
- Write GPU methods as properties (step: () => { 'use gpu'; ... }), not shorthand methods.
- Values captured from the outer scope are baked in as constants. Use uniforms for
  anything that changes.

After editing, run the type check and the linter (eslint-plugin-typegpu).