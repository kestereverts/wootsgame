# Ducatij 404 R

Open **Practice → Bangkok**. The silver **Ducatij** letters on the tail are individual solid profiles with 6 mm of relief. Their bevels catch different reflections as the rider leans. The split running lamps wrap around the fairing. Braking lights another twelve cells below them. The 404 plate has a separate lamp and folded metal stays.

Press **C** for the helmet view. Look below the live dash for the red 404 tag on the ignition key. Two more presses bring the camera down to the drivetrain. Press **V** to freeze a shot, drag to reframe it and scroll to zoom.

## Open the rig

Open [ducatij.blend](../../blender/ducatij.blend) in Blender 5.3.1. The source includes the layered vertex-painted surfaces and a separate studio with five cameras. Press F12 to render. Frame 1 is the export pose. Play the 24 fps study to see the two banks at frames 26 and 73 and the front wheel lift at 115.

In Blender, +Z is up and +Y is forward. The modelling helpers and the game use +Y up, −Z forward and +X to the rider’s right. The GLB loads at scale 1, yaw 0, with the origin on the road below the rear axle. These positions are in metres in that neutral frame.

| Attachment | Position | Parent and behaviour |
| --- | --- | --- |
| Wheelie and rear axle | (0, 0.318, 0) | The swingarm pivots at (0, 0.443, −0.551). The rear disc and six-bolt sprocket carrier rotate with the wheel. The caliper follows the arm. |
| Steering head | (0, 0.860, −1.193) | The clip-ons, ignition and upper fork move together. The gloves stay on the grips. |
| Front axle | (0, 0.302, −1.450) | Fork sliders carry the axle, calipers and mudguard along the raked fork. |
| Monoshock | (−0.085, 0.734, −0.462) | The top mount follows the sprung frame. The rod ends at the swingarm’s shock eye (−0.085, 0.419, −0.361). Only the coil scales between the spring seats. |
| Ducatij | (−0.002, 0.95494, 0.21766) | The [embossed glyphs](badge.py) sit on the tail insert. Its outward normal is (0, sin(0.35), cos(0.35)). |
| Afterburners | (0, 0.884, 0.227) | The [halo](../../../src/bangkok/lamps.ts) follows this point on the sprung tail, including during wheelies. |
| Exhaust outlets | (0.194, 0.444, 0.087) and (0.220, 0.552, 0.104) | Carbon cap centres on the sprung frame. The shared outlet axis is the unit vector along (0.048, 0.409, 1). |
| Rider and head | (0, 0.888, −0.411) and (0, 1.399, −0.858) | Acceleration braces the rider at the hips as the rear loads and the fork extends. The existing weight shift still takes precedence. The lower jacket and tabs flutter with speed and distance. |
| Iridium visor | (0, 1.498, −0.910) | The hinge rotates about X. The same displacement moves [helmet droplets](../../../src/bangkok/visor.ts) without shaking the camera. |
| Keychain | (−0.020, 0.998, −1.214) | The tag pivots through the key on the clip-ons. RPM, travel, acceleration, lean and roll drive the movement. |

The [renderer](../../../src/bangkok/ducatij.ts) reads `bike.frontCompression` in metres, positive from normal ride height into compression. Existing versions supply `bike.fork` in the same convention. The chassis pitch, slider travel, helmet angle and chase height use that one input. Ground correction follows the slider axis. Rear travel comes from `bike.rear`. The eye cancels the extra brace angle to keep the camera steady through gear changes. All motion is derived from the current ride pose and time, so seeking requires no additional history or gameplay state.

## Materials

The GLB contains 64,772 triangles, 32 mesh nodes and 69 primitives. The renderer packs the chassis, upper rider and flyscreen into three draws for a full view. A separate simplified reflection omits the tiny lettering and chain. Keep the 32-entry joint table in sync with the mesh nodes.

The bike’s `finishes` table resolves the Blender material names without their `404 | ` prefix. The bike fragment shader prepares albedo, normal, roughness, metalness and baked visibility for the existing `bodyLight` call. Codes 8–11 select **Exhaust titanium**, **Satin silver**, **Stop optic** and **Roller chain**. These finishes are independent of the traffic atlas. The spare panel channel stores tyre radius on the tyres and distance in pitches on the chain. Its 15.875 mm pitch, 42 rear teeth, 16 front teeth and tangent lengths match [drive.py](drive.py).

## Build and check

From `game/`, set `BLENDER` to the Blender executable. Choose an unused destination for each generated scene.

```sh
"$BLENDER" --background --factory-startup --disable-autoexec --python-exit-code 1 --python assets/scripts/ducatij/model.py -- /tmp/404.blend
"$BLENDER" --background --factory-startup --disable-autoexec /tmp/404.blend --python-exit-code 1 --python assets/scripts/ducatij/check.py -- /tmp/404.glb
"$BLENDER" --background --factory-startup --disable-autoexec /tmp/404.blend --python-exit-code 1 --python assets/scripts/ducatij/review.py -- /tmp/404-study 16 85 Prow Profile Chase Tail Exhaust Chase-26 Profile-115 Tail-73
```

[Check](check.py) verifies both contacts, neutral axle positions, attachment parents, shock alignment and wheel separation over 144 rig frames. It bakes visibility into Paint alpha using [64 weighted directions](../occlusion.py). The wheel, tyre, keychain and visor rays stop at 65 mm. The exporter selects only the vehicle collection. The WebGPU game animates [the exported mesh](../../../public/models/ducatij.glb.gz) from the [motorcycle simulation](../../../src/simulation/motorcycle.ts).

The [export pass](precision.py) uses Blender’s bundled NumPy to put positions on a 1/16,384 m grid for gzip. It preserves the original corners of any triangle whose oriented area vector would change by more than 10%, including copies at hard edges and material boundaries. Normals use 1/1,024 component steps, refined to 1/2,048 near the unit-length tolerance. The GLB keeps standard float accessors, updated bounds and the original index order. The editable Blender scene retains full precision.

The [shared build](../../README.md) packs the GLB and records the source, script and export hashes. The rig study stays in Blender. The web game owns its animation and replays tick-indexed inputs. The first mesh was authored with the existing fleet helpers and refined by Gemini 4 Neon, then calibrated against the riding cameras. No external model or photograph is included in this scene.

## Construction references

The 404 R remains fictional. The [Ducati 1198 parts catalogue, drawing 026a](https://cdn.dealerspike.com/imglib/Support/Ducati_Historical_Data/2010-1198.pdf#page=74) informed the carrier, cush drive, axle and disc. The [Panigale V2 Superquadro](https://www.ducati.com/au/en/bikes/panigale/panigale-v2-superquadro-final-edition) informed the fork, single-sided arm, monoshock and carbon guards. Compare the [rear silhouette](https://www.autocarindia.com/bikes/ducati/panigale-v2/images/rear-view) and [stacked titanium silencers](https://www.carpimoto.it/en-MS/Bike_Ducati_Streetfighter-1098-S-12-/Specific/34750_S-D10SO6C-HZT-Akrapovic-Street-Legal-Exhaust-for-Ducati-Streetfighter-Full-Titanium-Exagonal-mufflerS.htm). The [Alpinestars race suit](https://www.alpinestars.com/collections/road-suits/products/missile-v2-ward-1pc-leather-suit) informed the accordion panels and back protector. The silver wordmark uses original outlines.

The original [studio](../../../../docs/art-direction/404-studio.webp) and [rear study](../../../../docs/art-direction/404-rear.webp) show the earlier tail.
