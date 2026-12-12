"""Presentation only. No studio objects belong to the bus collection."""

from pathlib import Path
import bpy
from mathutils import Vector
from parts import HINGE, collection, blender
from depot import depot


def position(p):
    x, h, s = p
    return Vector(blender((x, h, s - HINGE)))


def look_from(p, to):
    return (position(to) - position(p)).to_track_quat("-Z", "Y")


def camera(where, name, eye, target, lens):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.016
    data.clip_end = 210.0
    obj = bpy.data.objects.new(name, data)
    where.objects.link(obj)
    obj.location = position(eye)
    obj.rotation_euler = look_from(eye, target).to_euler()
    return obj


def lamp(where, name, eye, target, power, color, size, height=None):
    data = bpy.data.lights.new(name, "AREA" if height else "SUN")
    data.energy = power
    data.color = color
    if height:
        data.shape = "RECTANGLE"
        data.size = size
        data.size_y = height
    else:
        data.angle = size
    obj = bpy.data.objects.new(name, data)
    where.objects.link(obj)
    obj.location = position(eye)
    obj.rotation_euler = look_from(eye, target).to_euler()
    obj.visible_glossy = name in ("Sun · last light", "Diffuser")
    return obj


def atmosphere(scene):
    world = bpy.data.worlds.new("Late shift · warm sky")
    scene.world = world
    nodes = world.node_tree.nodes
    env = nodes.new("ShaderNodeTexEnvironment")
    path = Path(bpy.utils.system_resource("DATAFILES", path="studiolights/world")) / "sunset.exr"
    env.image = bpy.data.images.load(str(path))
    env.image.pack()
    env.location = (-590, 320)
    bg = nodes.get("Background")
    bg.inputs[1].default_value = 0.45
    world.node_tree.links.new(env.outputs[0], bg.inputs[0])


def studio(body):
    scene = bpy.context.scene
    scene.name = "317 · Workshop"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.transparent_max_bounces = 16
    scene.cycles.sample_clamp_indirect = 4.0
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - High Contrast"
    atmosphere(scene)
    where = collection("Studio · exclude from export")
    depot(where)
    lamp(where, "Sun · last light", (6, 7, 31), (0, 0, 9), 9.5, (1.0, 0.635, 0.32), 0.072)
    lamp(where, "Long softbox", (-5, 5, 10), (0, 1, 10), 895, (1.0, 0.85, 0.70), 4, 16)
    lamp(where, "Fill", (5, 9, 10), (0, 2, 10), 1280, (0.72, 0.87, 1.0), 12, 4)
    lamp(where, "Hatch rim", (-6, 7, 23), (0, 1.3, 17), 415, (1.0, 0.79, 0.60), 3, 5)
    lamp(where, "Nose rim", (4, 4, -5), (0, 1.0, 1), 710, (1.0, 0.8, 0.64), 3, 4)
    lamp(where, "Rim bounce", (-4.3, 2.1, 10.6), (0, 0.46, 13), 118, (0.86, 0.94, 1.0), 2.6, 0.47)
    for z in (2, 5, 8, 12.5, 15.7):
        fixture = lamp(where, "Diffuser", (0, 2.73, z), (0, 0.3, z), 26, (1.0, 0.68, 0.37), 1.25, 1.35)
        fixture.parent = body.obj if z < HINGE else bpy.data.objects["Rear suspension"]
        fixture.location.z -= 0.32
    lamp(where, "Gangway light", (0, 2.528, HINGE), (0, 0.32, HINGE), 17, (1.0, 0.74, 0.44), 0.52, 0.164)
    cab_light = lamp(
        where, "Dash light", (-0.4, 2.584, 1.834), (-0.406, 1.13, 0.655), 12, (1.0, 0.765, 0.528), 1.1, 0.425
    )
    cab_light.parent = body.obj
    cab_light.location.z -= 0.32
    scene.camera = camera(where, "01 · Boarding", (7.5, 2.13, -6.165), (0, 1.55, 5.02), 39)
    camera(where, "02 · Rear", (-7.3, 2.04, 24.5), (0, 1.54, 12.77), 39)
    cab = camera(where, "03 · Cab", (-0.70, 1.92, 1.45), (-0.39, 1.594, 0.03), 12.8)
    cab.parent = body.obj
    cab.location.z -= 0.32
    dash = camera(where, "09 · Instruments", (-0.70, 1.92, 1.45), (-0.49, 1.285, 0.52), 21)
    dash.parent = body.obj
    dash.location.z -= 0.32
    camera(where, "04 · Saloon", (0.14, 1.86, 2.32), (0, 1.36, 9.8), 18)
    profile = camera(where, "05 · Profile", (26, 1.65, 9), (0, 1.65, 9), 42)
    profile.data.type = "ORTHO"
    profile.data.ortho_scale = 19.65
    profile.data.clip_start = 17
    camera(where, "06 · Joint", (-6, 2.23, 11), (0, 1.57, 10.45), 37)
    camera(where, "07 · Threshold", (3.6, 0.754, 0.16), (0.815, 0.971, 1.44), 29)
    camera(where, "08 · Front wheel", (3.32, 0.90, 2.28), (1.2, 0.69, 2.95), 38)
    camera(where, "10 · Chase", (-3.45, 4.14, 25.9), (0, 1.51, 13.4), 35)
    camera(where, "11 · Bend", (-8.98, 5.86, 23.64), (0, 1.15, 12.28), 28)
    camera(where, "12 · Vestibule", (3.51, 1.47, 12.77), (-0.307, 1.27, 13.20), 25)
    camera(where, "13 · Turntable", (0.24, 2.1, 8.29), (-0.076, 1.04, 10.46), 19)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = "SOLID"
            space.shading.color_type = "VERTEX"
            space.shading.show_cavity = True
            space.shading.cavity_type = "BOTH"
            space.shading.studio_light = "paint.sl"
            space.shading.type = "MATERIAL"
            space.shading.studio_light = "sunset.exr"
            space.shading.background_type = "WORLD"
            space.shading.studiolight_background_alpha = 0.13
            space.shading.studiolight_background_blur = 0.85
            space.region_3d.view_distance = 17.8
            space.region_3d.view_location = (0, 1.45, 1.6)
            space.region_3d.view_rotation = look_from((13, 5, -4), (0, 1.67, 8))
        elif area.type == "PROPERTIES":
            area.spaces.active.context = "OBJECT"
    bpy.context.view_layer.update()
    for obj in where.objects:
        if obj.type != "CAMERA":
            obj.hide_set(True)
