Follow [Development conventions](docs/CONVENTIONS.md) in every project. No TypeScript `any` or `as unknown as`. Comment only hacks, unclear code or workarounds. Preserve live input replay for each version and seed. Prefer end-to-end tests and formal verification. Never use mutation testing. Always verify changes empirically before handover and report the evidence and gaps.

Read [Project decisions](docs/DECISIONS.md) before changing gameplay, handling or project structure. Build the main game in `game/`. Follow [asset conventions](game/assets/README.md). Keep Gutland and Line 10 independent and check each affected prototype with its own scripts.

The simulation owns gameplay. Use SI units and radians, explicit transitions and device-independent commands. Version records and include reproducible traces in bug reports. Reuse resources in hot loops, release them on teardown and check performance budgets.

**Dreamlike realism is the definitive art direction.** Before visual work, read [ART-DIRECTION.md](ART-DIRECTION.md) and inspect its concept image and relevant prototype captures. Follow the level colour script. Use the Dreamlike prototype captures as the visual baseline. The other studies and the Original toggle are comparison material. Review changes in motion from the player's camera and check the [performance targets](docs/PERFORMANCE.md) when rendering costs change.

Use the skills for PlayCanvas as well as this link for full documentation: https://developer.playcanvas.com/llms-full.txt

Pick official examples and scripts over inventing things from memory whenever possible.

Inspect this PlayCanvas Engine project before building or editing. Reuse its existing patterns and
check the installed PlayCanvas types or official API reference instead of guessing APIs.
