# Assets for woot's game

Design against the [Dreamlike concept and Gutland capture](../../ART-DIRECTION.md). Inspect the header from the chase, cab and planning cameras, then watch a full pass and the truck approach. The game loads metres at unit scale. In PlayCanvas +Y is up, the driver faces −Z at heading zero and +X is on their right. Blender uses +Z up and +Y forward.

## Rebuilding

[Fleet 317](scripts/bus/README.md) is the Level 3 Blender source. It has a separate generator and export check while the playable game ends at the trailer. The harvest commands below leave the bus untouched.

Run from `game/` with Bun 1.4.5, Python 3, Blender 5.3.1 and cwebp 1.6.0. Set `BLENDER` to an executable path if Blender is outside PATH and the standard macOS location.

- `bun run assets:check` reads the sources and shipped files without starting Blender or cwebp. It checks hashes, GLB structure, triangle and byte counts, named attachment points, required metadata and unregistered exports.
- `bun run assets` exports the saved editable scenes in background mode, encodes the texture sources, bakes the valley and refreshes the manifest. Review the diff before accepting changes.
- `bun run assets -- --generate` rebuilds the scenes from the modelling script before export. **This replaces the generated Blender scenes.** Preserve hand edits first or move the asset to a separate hand-authored source.

## Ownership and layout

| Location | Role |
| --- | --- |
| `blender/` | Editable scenes, one per vehicle, with named rotating or sliding parts |
| `scripts/` | Authoring, export and verification code |
| [`sources/`](sources/README.md) | Driver head geometry, extraction recipe and license |
| [`textures/`](textures/README.md) | Photo textures and generation notes |
| `../public/models/` | Gzip-compressed binary glTF exports |
| `../public/textures/` | WebP maps |
| `../public/valley.bin.gz` | Linear RGBA horizon and single-channel cloud transmission |
| `manifest.json` | Source, attribution, usage terms, SHA-256, mesh triangles, raw and gzip bytes |

Keep proprietary source material and working backups outside the public directory. Register new assets and document rights before use. Include any required credits. Store the source and build recipe alongside the export. For generated assets record the tool, settings and inputs. Pin the toolchain for reproduction. Compare exported GLBs, since Blender can change internal save metadata.

The [loader](../src/world/assets.ts) opens the compressed GLBs in memory. It also accepts a web server that already decoded gzip. The manifest checks the container and the decompressed bytes.

A mesh triangle count describes the stored geometry. Repeated instances, shadow passes, cab mirrors and procedural scenery are counted in the [runtime benchmark](../../docs/PERFORMANCE.md). The build independently enforces the compressed download budget.

## Sunrise bake

The [baker](scripts/bake.ts) follows [the same placement and sun angles](../src/world/layout.ts) as the game. It samples terrain every half metre, approximates tree crowns, rails and farm buildings as heights and traces towards the sun for lighting. It then traces the horizon from 2.5 m above the field centre. The far ridge is an approximation. The reflection stays fixed in world space while the viewer and surface normals move. This is most useful on curved, imperfect surfaces.

The first 131,072 bytes after decompression are a 512 × 64 RGBA8 horizon. Alpha masks the sky. Mip levels soften the reflection on rough materials. The remaining 65,536 bytes are a tileable 256 × 256 R8 map of cloud gaps from the cosmetic `cloud breaks` stream. Sample along the sun direction for consistent illumination in the air and on surfaces. The panorama supplies sky colour. The directional light supplies the specular sun.

The [manifest](manifest.json) records the baker, layout, terrain, field dimensions and random stream source hashes. To check a bake independently, run `bun assets/scripts/bake.ts /tmp/valley.bin.gz` and compare it with the shipped file. Keep the standing crop out of the bake. The [runtime lighting](../src/world/daylight.ts) uses the live harvest mask for ground colour.

## Model details

[The mesh helpers](scripts/geometry.py) mark sharp edges and estimate ambient occlusion from 24 directions per vertex in Blender. Occlusion is stored in the paint attribute. The [bodywork](scripts/machinery.py), tyres, head, controls, cutter and tank fill have separate nodes so the materials move with them. Keep the driver head under the driver and the reel under the header. In the engine the wheel hubs and header are attached to the unsprung frame and the cab, driver and pipe follow the sprung chassis.

The 65,000-triangle cap applies to each stored vehicle. The active renderer also counts the current view, mirrors, shadow map, crops and environment. Use the [performance checks](../../docs/PERFORMANCE.md#main-game-harvest) after changing geometry or material passes.

## Calibration

Both vehicles use authored pivots at scale 1, yaw 0. Keep them when replacing the meshes. Recentring on the bounding box would move the cutter and outlet away from the simulated contact points.

| Source | Placement in metres | Runtime checks |
| --- | --- | --- |
| `combine.blend` | Front axle centre projected onto the ground. Rear axle 3.57 m behind. Knife 3.94 m ahead and 10 m wide. The guards extend to 10.132 m. | The front and rear tyre radii are 1.043 m and 0.838 m. At the starting pose the tread is within 1 mm of the soil. The extended outlet sits 6.8 m to the left and 0.33 m behind the front axle. |
| `truck.blend` | Trailer centre at (−26, −52). Place the visual 5 mm below the pivot to seat the tyres. | The sides enclose the grain. The cab points along −Z to the gate. |

The browser check transforms model vertices into world coordinates after a rendered frame. Recheck wheel contact, guard clearance, the unfolded pipe and the load in motion when changing either scene. [Vehicle animation](../src/world/vehicles.ts) owns the moving parts. The [field geometry](../src/simulation/field.ts) owns collision and scoring.
