# Fleet 317

Open [bus.blend](../../blender/bus.blend) in Blender 5.3.1. **Space** plays a 320-frame mechanical study in place. Frame 1 is the neutral pose. Frame 26 shows kneeling, 46 the front entrance, 66 both entrances, 152 ride height, 196 a left bend and 278 a right bend. **F12** renders the selected camera. All 13 cameras are in the Studio collection. The depot, lights and ground appear in renders and are hidden in the modelling viewport.

Select **Fleet 317** in the Outliner and expand **Object Properties → Custom Properties**. Turn off **Use timeline** to pose the bus manually. Bend and Steer are in radians. Kneel, the two doors and Tip seats take values from 0 to 1. Travel spins the wheels in metres. Speed and RPM drive the instruments. The controls are independent so the artist can test combinations. No gameplay or interlocks are baked into the model.

The origin is on the road below the hinge. Blender +Y is forward. Each axle carrier stays on its own frame. Lowering rotates the bodies about the left sill. Eight relative shape keys keep the bellows ends on their frames through combined yaw and kneeling. Matching seats, doors, roof pods and wheels share mesh data. Make a single-user copy before changing one instance.

Inspect the [boarding side](../../../../docs/art-direction/317-model-boarding.webp), [rear](../../../../docs/art-direction/317-model-rear.webp), [driver's view](../../../../docs/art-direction/317-model-cab.webp) and [saloon](../../../../docs/art-direction/317-model-saloon.webp) against the [design studies](../../../../docs/BUS-DESIGN.md). The four renders use cameras 01–04 at frames 46, 1, 1 and 196 respectively, with Cycles at 1920 × 960 and 28 samples. The WebP copies use `cwebp -m 6 -q 94`.

## Reproduce and inspect

Run from `game/`. Give the generator a new destination. It leaves the working scene alone. The verification command checks the glass wrap and clearance from the dashboard, displays and other fittings. It samples the doors, suspension, steering, gangway and timeline, then exports the vehicle alone to a temporary GLB and applies the game's geometry and budget checks.

```sh
blender=/Applications/Blender.app/Contents/MacOS/Blender
work=$(mktemp -d)
"$blender" -b --factory-startup --disable-autoexec --python-exit-code 1 --python assets/scripts/bus/model.py -- "$work/bus.blend"
"$blender" -b --factory-startup --disable-autoexec assets/blender/bus.blend --python-exit-code 1 --python assets/scripts/bus/check.py
```

[review.py](review.py) renders a 24 fps inspection sequence from the open model. The departure follows a low-speed rolling path for checking the mirrors and rear swing. Pass optional frame numbers after the width and sample count for individual shots. The review does not save the scene.

```sh
"$blender" -b --factory-startup --disable-autoexec assets/blender/bus.blend --python-exit-code 1 --python assets/scripts/bus/review.py -- "$work/review" 1280 8 0 77 218 245
```

Original project geometry, paint and procedural finishes based on the [approved studies](../../../../docs/BUS-DESIGN.md). The packed studio environment is Blender's CC0 `sunset.exr` by Greg Zaal, [Poly Haven](https://polyhaven.com/a/venice_sunset). Lighting, the depot and cameras stay out of the vehicle export. The [asset pipeline](../../README.md) calls the same check with `-- <output.glb>` and packages the validated geometry into `public/models/bus.glb.gz`. The [city loader](../../../src/city/index.ts) defers that file until a campaign, Line 10 practice or replay needs the bus.
