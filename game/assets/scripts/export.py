"""Blender background export of the currently loaded scene."""

import bpy
import sys

status = bpy.ops.export_scene.gltf(
    filepath=sys.argv[-1],
    export_format="GLB",
    export_yup=True,
    export_materials="EXPORT",
    export_vertex_color="ACTIVE",
    export_animations=False,
    export_apply=True,
    export_normals=True,
    export_texcoords=False,
    export_cameras=False,
    export_lights=False,
)
if "FINISHED" not in status:
    raise RuntimeError(status)
