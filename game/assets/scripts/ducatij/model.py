"""Build the editable bike, a short rig test and an off-export lighting stage."""

from pathlib import Path
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabrication import bike, blender, group, collection, REAR, NECK
from drive import suspension
from chassis import wheel, swingarm, fork, engine
from bodywork import tank, nose, tail
from rider import rider


def pose(lean, pitch, steer, front, rear, torso, helmet):
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start, scene.frame_end = 1, 144
    for frame, bank, lift, angle in [
        (1, 0, 0, 0),
        (26, -0.51, 0, 0.07),
        (48, 0, 0, 0),
        (73, 0.51, 0, -0.07),
        (92, 0, 0, 0),
        (115, 0, 0.39, 0),
        (128, 0, 0.13, 0),
        (144, 0, 0, 0),
    ]:
        for obj, rotation in [
            (lean, (0, bank, 0)),
            (pitch, (lift, 0, 0)),
            (steer, (0, 0, angle)),
            (front, (-(frame - 1) * 0.45, 0, 0)),
            (rear, (-(frame - 1) * 0.43, 0, 0)),
            (torso, (0, 0.14 * bank, 0)),
            (helmet, (-lift * 0.52, -0.45 * bank, 0)),
        ]:
            obj.obj.rotation_euler = rotation
            obj.obj.keyframe_insert(data_path="rotation_euler", frame=frame)
    scene.frame_set(1)


def studio():
    stage = collection("Studio")
    scene = bpy.context.scene
    scene.name = "Ducatij · 404 R"
    scene.world = bpy.data.worlds.new("Midnight")
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.008, 0.021, 0.059, 1)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - High Contrast"

    def place(data, p, target=(0, 0.74, -0.725)):
        obj = bpy.data.objects.new(data.name, data)
        stage.objects.link(obj)
        obj.location = blender(p)
        obj.rotation_euler = (Vector(blender(target)) - obj.location).to_track_quat("-Z", "Y").to_euler()
        obj.hide_set(True)
        return obj

    for name, p, rgb, watts, width, height in [
        ("Pearl", (1.3, 3.8, -2.4), (0.96, 0.94, 1), 305, 3.8, 1.4),
        ("Canal", (-2.2, 1.95, -1.7), (0.11, 0.75, 1), 175, 0.32, 3.5),
        ("Ruby", (0.5, 1.95, 1.64), (1, 0.07, 0.19), 108, 3.1, 0.38),
        ("Rim", (2.55, 0.71, 0.45), (0.54, 0.75, 1), 66, 0.38, 1.9),
        ("Sodium", (-2.41, 1.14, 0.74), (1, 0.64, 0.38), 112, 1.78, 1.13),
        ("Fill", (0.1, 2.1, -3.15), (0.73, 0.87, 1), 105, 1.8, 0.7),
    ]:
        light = bpy.data.lights.new(name, "AREA")
        light.shape = "RECTANGLE"
        light.size, light.size_y, light.energy, light.color = width, height, watts, rgb
        place(light, p)
    for name, p, aim, lens in [
        ("Profile", (4.66, 1.1, -0.63), (0, 0.948, -0.72), 48),
        ("Prow", (2.83, 1.15, -3.83), (0, 0.793, -0.83), 46),
        ("Chase", (-1.81, 1.29, 2.65), (0, 0.716, -0.59), 39),
        ("Exhaust", (1.12, 0.53, 1.24), (0.06, 0.476, -0.245), 59),
        ("Tail", (0, 1.38, 2.59), (0, 0.719, -0.44), 34),
    ]:
        data = bpy.data.cameras.new(name)
        data.lens = lens
        cam = place(data, p, aim)
        if name == "Prow":
            scene.camera = cam
    mesh = bpy.data.meshes.new("Cyclorama")
    mesh.from_pydata([(-100, -100, 0), (100, -100, 0), (100, 100, 0), (-100, 100, 0)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new("Wet concrete", mesh)
    stage.objects.link(floor)
    floor.hide_set(True)
    surface = bpy.data.materials.new("Midnight concrete")
    shader = surface.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.031, 0.045, 0.082, 1)
    shader.inputs["Roughness"].default_value = 0.25
    mesh.materials.append(surface)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = "VERTEX"
            view.shading.show_cavity = True
            view.shading.cavity_type = "BOTH"
            view.region_3d.view_distance = 3.45
            view.region_3d.view_location = (0, 0.72, 0.79)
            view.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()


def build(path):
    if not bpy.app.background or path.exists() or path.suffix != ".blend":
        raise ValueError("Use a fresh Blender background session and an unused .blend destination")
    root = bike()
    chassis = group("Wheelie", root, REAR, "01 · Contact")
    arm = swingarm(chassis)
    back = wheel(arm, False)
    body = group("Sprung frame", chassis, REAR, "02 · Frame")
    steering = group("Steering head", body, NECK, "03 · Fork")
    sliders = fork(steering)
    front = wheel(sliders, True)
    engine(body)
    suspension(body, arm)
    carapace = group("Vermilion", body, REAR, "04 · Bodywork")
    tank(carapace)
    nose(carapace)
    tail(carapace)
    person, head = rider(body)
    pose(root, chassis, steering, front, back, person, head)
    studio()
    guide = bpy.data.texts.new("404 R · Read me")
    guide.write("""Ducatij 404 R      /      Bangkok, after midnight
Run the timeline at 24 fps to check left and right lean and front-wheel lift.
Frame 1 is the neutral export pose. The contact patch is the origin. +Y is forward.
The Studio collection is excluded from glTF. F12 for the nose, or choose Profile,
Chase, Tail or Exhaust. Use the named groups for the wheels, body and rider.
""")
    guide.use_fake_user = True
    count = 0
    for o in root.where.all_objects:
        if o.type == "MESH":
            count += len(o.data.loop_triangles)
    print("Stored triangles", count)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


if __name__ == "__main__":
    build(Path(sys.argv[-1]).resolve())
