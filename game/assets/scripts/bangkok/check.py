"""Pack an editable traffic model into one indexed, instanced mesh at the road datum."""

import sys
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from occlusion import contact_shading


def encode(obj):
    mesh = obj.data
    colors = mesh.color_attributes["Paint"]
    band = obj["band"]
    codes = [-1] * len(colors.data)
    for face in mesh.polygons:
        material = mesh.materials[face.material_index]
        finish = material["finish"]
        for i in face.vertices:
            if codes[i] not in (-1, finish):
                raise ValueError(f"{obj.name}: split this material seam before packing")
            codes[i] = finish
    if band in (32, 64):
        bottom = min((obj.matrix_world @ v.co).z for v in mesh.vertices)
        if abs(bottom) > 0.001:
            raise ValueError(f"{obj.name}: tyre {bottom} m off road")
    for color, code in zip(colors.data, codes):
        if not 0 <= code < 32:
            raise ValueError((obj.name, code))
        r, g, b, visibility = color.color
        ao = 0.37 + 0.63 * visibility
        if code in (1, 6, 11, 22):
            r = g = b = 1
        if code in (3, 4, 5, 9, 10, 13, 14, 15, 16, 17, 18, 19):
            ao = 1
        color.color = (r * ao, g * ao, b * ao, (band + code) / 255)


def export(path):
    parts = [o for o in bpy.data.collections["Traffic"].all_objects if o.type == "MESH"]
    root = next(o for o in parts if o["band"] == 0 and o.matrix_world == Matrix.Identity(4))
    if not {0, 32, 64}.issubset({o["band"] for o in parts}):
        raise ValueError("Both rotating axles required")
    contact_shading(parts, lambda o: 0.083 if o["band"] else 0.27, 32)
    for obj in bpy.context.scene.objects:
        obj.select_set(False)
    for obj in parts:
        encode(obj)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.object.join()
    root.parent = None
    root.name = path.stem
    root.data.name = path.stem
    root.data.materials.clear()
    root.data.materials.append(bpy.data.materials["Soi | Enamel"])
    if root.data.validate(verbose=True):
        raise ValueError("Invalid merged mesh")
    result = bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_animations=False,
        export_apply=False,
        export_normals=True,
        export_cameras=False,
        export_lights=False,
    )
    if "FINISHED" not in result:
        raise RuntimeError(result)


export(Path(sys.argv[-1]).resolve())
