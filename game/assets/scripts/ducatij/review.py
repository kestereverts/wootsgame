"""Render the study cameras from the saved model without changing it."""

import bpy
import sys
from pathlib import Path

args = sys.argv[sys.argv.index("--") + 1 :]
folder = Path(args[0])
folder.mkdir(exist_ok=True, parents=True)
scene = bpy.context.scene
scene.cycles.samples = int(args[1])
scene.render.resolution_percentage = int(args[2])
for name in args[3:]:
    camera, _, frame = name.partition("-")
    scene.frame_set(int(frame or "1"))
    scene.camera = bpy.data.objects[camera]
    scene.render.filepath = str(folder / f"{name}.png")
    bpy.ops.render.render(write_still=True)
