"""Generate a separately editable Blender scene for each member of the fleet."""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ducatij"))
from fabrication import Group, blender, collection


def stage(small):
    scene = bpy.context.scene
    studio = collection("Light table")
    scene.world = bpy.data.worlds.new("Bangkok night")
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.015, 0.021, 0.036, 1)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 960
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    w = 1 if small else 2

    def add(data, xyz):
        item = bpy.data.objects.new(data.name, data)
        studio.objects.link(item)
        item.location = blender(xyz)
        item.rotation_euler = (Vector((0, 0, 0.854)) - item.location).to_track_quat("-Z", "Y").to_euler()
        item.hide_set(True)
        return item

    for name, p, rgb, watts, sx, sy in [
        ("Window", (1.6, 4.0, -1.7), (0.94, 0.91, 1.0), 310, 3.8, 1.3),
        ("Canal", (-2.3, 1.41, -1.6), (0.2, 0.82, 1.0), 122, 0.32, 3.8),
        ("Stop", (0.72, 1.71, 2.0), (1.0, 0.092, 0.14), 73, 3.0, 0.27),
        ("Street light", (2.22, 1.03, 1.7), (0.58, 0.8, 1.0), 71, 0.32, 2.4),
        ("Kitchen", (-2.1, 1.7, 1.0), (1.0, 0.63, 0.37), 119, 1.7, 1.4),
        ("White", (0, 2.2, -3.3), (0.91, 0.97, 1.0), 113, 2.0, 1.7),
    ]:
        light = bpy.data.lights.new(name, "AREA")
        light.shape = "RECTANGLE"
        light.size, light.size_y, light.energy, light.color = sx * w, sy * w, watts * w * w, rgb
        add(light, (p[0] * w, p[1] * w, p[2] * w))
    for name, p, lens in [
        ("Prow", (2.39, 1.28, -3.02), 45),
        ("Chase", (-1.68, 1.26, 3.44), 44),
        ("Profile", (4.29, 1.15, 0.45), 50),
        ("Tail", (0, 1.03, 3.75), 44),
    ]:
        cam = bpy.data.cameras.new(name)
        cam.lens = lens
        node = add(cam, (p[0] * w, p[1] * w, p[2] * w))
        if name == "Chase":
            scene.camera = node
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = "VERTEX"
            view.shading.show_cavity = True
            view.shading.cavity_type = "BOTH"
            view.region_3d.view_distance = 3.176 * w
            view.region_3d.view_location = (0, 0, 0.841)
            view.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()


def build(path):
    if not bpy.app.background or path.exists() or path.suffix != ".blend":
        raise ValueError("Choose a fresh .blend in a background session")
    kind = path.stem.removeprefix("bangkok-")
    root = Group(kind, pivot=(0, 0, 0), where=collection("Traffic"))
    root.obj.location = (0, 0, 0)
    if kind == "scooter":
        from scooter import scooter

        scooter(root)
    else:
        from coachwork import car

        car(root, kind)
    stage(kind == "scooter")
    pieces = [o for o in root.where.all_objects if o.type == "MESH"]
    n = sum(len(o.data.loop_triangles) for o in pieces)
    print("Traffic", kind, len(pieces), "parts,", n, "triangles")
    if n > 65000:
        raise ValueError("High-detail mesh over 65,000 faces")
    bpy.context.scene.name = kind
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


build(Path(sys.argv[-1]).resolve())
