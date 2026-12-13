# The Bangkok fleet

Five original, editable Blender 5.3.1 scenes supply the vehicles riders pass at close range. The [Soi 110](scooter.py) has a pressed leg shield, a belt drive, a fork, split-spoke wheels and a rider in a numbered vest. The rear seat takes a removable insulated food carrier. The [four other bodies](coachwork.py) share a set of formed panels, valances and wheel wells. Look for the taxi meter, split rear doors on the van and pressed tailgate on the pickup.

[The study lights](model.py) and the Prow, Chase, Profile and Tail cameras stay in Blender. The registration plates, vest numbers, dispatch panels and roof lettering come from [an atlas drawn at load time](../../../src/bangkok/registration.ts). The corresponding surfaces in the editable files carry plain colour and UVs.

## Road calibration

Each GLB is in metres, with scale 1, ground offset 0 and yaw 0 for traffic heading down the left carriageway. The opposite carriageway uses a half turn. The local origin is the road below the simulated vehicle centre. X points right, Y up, and the nose faces negative Z. Mirrors and lamp trim can overhang the collision body. Keep the datum when editing.

| Scene | Stored triangles | Vertex bounds, width × height × length (m) | Wheel radius (m) | Front Z (m) | Rear Z (m) |
| --- | ---: | --- | ---: | ---: | ---: |
| [Soi 110](../../blender/bangkok-scooter.blend) | 15,764 | 0.694 × 1.706 × 1.806 | 0.236 | −0.650 | 0.636 |
| [Taxi](../../blender/bangkok-taxi.blend) | 17,449 | 2.174 × 1.679 × 4.454 | 0.313 | −1.346 | 1.311 |
| [Hatchback](../../blender/bangkok-compact.blend) | 17,080 | 2.022 × 1.583 × 3.900 | 0.299 | −1.191 | 1.185 |
| [Pickup](../../blender/bangkok-pickup.blend) | 19,349 | 2.208 × 1.781 × 5.058 | 0.354 | −1.529 | 1.532 |
| [Van](../../blender/bangkok-van.blend) | 18,048 | 2.190 × 2.214 × 5.060 | 0.342 | −1.526 | 1.511 |

[The exporter](check.py) checks ground contact and bakes short-range contact shading. It joins the parts of each vehicle into one instanced primitive. The low five bits of the paint alpha byte identify the material. The next two bits select the body, front axle, rear axle or optional carrier. [Traffic rendering](../../../src/bangkok/traffic.ts) rotates the axles by travel divided by radius and selects the vehicle colour, registration and load per instance. The [browser test](../../../tests/bangkok-browser.ts) checks that no triangle spans two moving parts and that rotating vertices stay inside their measured tread radii.

A [smaller mesh](../../../src/bangkok/vehicles.ts) supplies the wet-road reflection, headlamp shadow and middle distance. Vertices can share a cluster only if they belong to the same finish and rigid part. Tread, lamp and registration surfaces keep finer spacing. At close range the main camera draws the full mesh. The transition distance varies with the lens angle. The [browser checks](../../../tests/bangkok-browser.ts) exercise both meshes for all five vehicle types.

## Reproduce a model

From `game/`, set `BLENDER` to the Blender executable. Choose a new directory and keep the filename matching the model.

```sh
study="$(mktemp -d)"
name=bangkok-scooter
"$BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 1 --python assets/scripts/bangkok/model.py -- "$study/$name.blend"
"$BLENDER" -b "$study/$name.blend" --disable-autoexec --python-exit-code 1 --python assets/scripts/bangkok/check.py -- "$study/$name.glb"
gzip -dc "public/models/$name.glb.gz" | cmp - "$study/$name.glb"
"$BLENDER" -b "$study/$name.blend" --disable-autoexec --python-exit-code 1 --python assets/scripts/ducatij/review.py -- "$study/views" 8 75 Prow Chase Profile Tail
```

All five models and the [Ducatij](../ducatij/README.md) produced byte-identical uncompressed GLBs on the 13 December 2026 regeneration check. The [shared asset pipeline](../../README.md) records each source and export.
