# Ducatij 404 R

![The vermilion motorcycle and its helmeted rider in the Blender studio.](../../../../docs/art-direction/404-studio.webp)

Built for [Bangkok](../../../../docs/LEVEL-4.md), the fictional 404 R has a single-sided swingarm, split-spoke gold wheels, a tubular frame, a dry clutch, stacked titanium cans and a pair of chevron tail lamps. The rider wears a full-face helmet and a matching suit. Look for **woot** on the back of the suit in the chase view. The badge uses his spelling of the bike’s name.

## Open the rig

Open [ducatij.blend](../../blender/ducatij.blend) in Blender 5.3.1. The source includes the layered vertex-painted surfaces and a separate studio with five cameras. Press F12 to render. Frame 1 is the export pose. Play the 24 fps study to see the two banks at frames 26 and 73 and the front wheel lift at 115.

![Rear three-quarter view with the spring, drive chain and chevron lights](../../../../docs/art-direction/404-rear.webp)

The scene uses metres. In Blender, +Z is up and +Y is forward. The modelling helpers work in game space, with +Y up, −Z forward and +X on the rider’s right. The origin sits below the rear axle. The wheelie pivot is the rear hub. Its children include the swingarm, sprung frame, fork, rider, helmet and grips. Keeping the arms separate lets the helmet camera hide the neck and collar. The ankle guards, head, exhaust lips and tread are geometry.

## Build and check

From `game/`, set `BLENDER` to the Blender executable. Choose an unused destination for each generated scene.

```sh
"$BLENDER" --background --factory-startup --disable-autoexec --python-exit-code 1 --python assets/scripts/ducatij/model.py -- /tmp/404.blend
"$BLENDER" --background --factory-startup --disable-autoexec /tmp/404.blend --python-exit-code 1 --python assets/scripts/ducatij/check.py -- /tmp/404.glb
"$BLENDER" --background --factory-startup --disable-autoexec /tmp/404.blend --python-exit-code 1 --python assets/scripts/ducatij/review.py -- /tmp/404-study 16 85 Prow Profile Chase Tail Exhaust Chase-26 Profile-115 Tail-73
```

[Check](check.py) verifies both tyre contacts, the neutral axle positions, the helmet hierarchy and wheel separation over 144 rig frames. It bakes visibility in the alpha channel of the Paint attribute using [64 weighted directions](../occlusion.py) at each vertex. The tyre and hub rays stop at 65 mm to keep local shading attached as the wheels spin. The exporter selects only the vehicle collection for glTF. The WebGL study uses [the exported mesh](../../../public/models/ducatij.glb.gz) with its original pivots. It drives the individual wheels, fork travel, bank, suspension, steering, rider and helmet from [the motorcycle simulation](../../../src/simulation/motorcycle.ts).

The assembled mesh has 62,219 triangles. The rider’s jacket has seven waist pleats and stitched side panels. The yoke, cap adjusters, switch housings, fluid level and hose fittings sit below the live instrument screen. The web renderer packs 57 primitives into three draws per full view, retaining local-space grain and a matrix for each animated part. The gloves follow the steering head. The sleeves interpolate from shoulder to wrist as the rider changes posture.

The [shared build](../../README.md) packs the GLB and records the source, script and export hashes. The rig study stays in Blender. The web game owns its animation and replays tick-indexed inputs. The first mesh was authored with the existing fleet helpers and refined by Gemini 4 Neon, then calibrated against the riding cameras. No external model or photograph is included in this scene.
