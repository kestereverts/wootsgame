"""Render a 12-second study of the saved vehicle in the depot. Does not edit the source."""

from pathlib import Path
import sys
import bpy
from mathutils import Vector
from math import sin, cos, tan, pi, atan, hypot


def trip():
    # Ideal low-speed rolling at the middle axle with the hinge 1.65 m behind it.
    dt = 1 / 120
    x, y, a, b = 0.0, 1.65, 0.0, 0.0
    distance = 0.0
    turns = [0.0] * 6
    for i in range(661):
        t = i * dt
        v = min(6.6, t * 1.72)
        k = 0.083 * sin(2 * pi * min(1, distance / 12.7)) if distance > 0 else 0
        yaw = v * k
        aft = (v * sin(a - b) - 1.65 * yaw * cos(a - b)) / 4.65
        rear = v * cos(a - b) + 1.65 * yaw * sin(a - b)
        rates = [v + 1.076 * yaw * side for side in (-1, 1)]
        speeds = (
            [hypot(rate, 5.85 * yaw) for rate in rates]
            + rates
            + [rear + 1.106 * aft * side for side in (-1, 1)]
        )
        x -= v * sin(a + yaw * dt / 2) * dt
        y += v * cos(a + yaw * dt / 2) * dt
        a += yaw * dt
        b += aft * dt
        distance += v * dt
        turns = [angle + s * dt / 0.49 for angle, s in zip(turns, speeds)]
        if i % 5 == 0:
            yield x + 1.65 * sin(a), y - 1.65 * cos(a), a, b - a, -atan(5.85 * k), v, distance, turns


def camera(number):
    return next(o for o in scene.objects if o.type == "CAMERA" and o.name.startswith(f"{number:02} "))


def track(number, eye, aim, lens):
    cam = camera(number)
    cam.location = eye
    cam.rotation_euler = (Vector(aim) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    return cam


def shot(f):
    scene.frame_set(min(152, max(1, f - 30)))
    if f < 32:
        t = f / 32
        return track(1, (7.87 - 0.34 * t, 16.75 - 0.32 * t, 2.19 - 0.24 * t), (0, 5.62, 1.56), 37.6 + 0.7 * t)
    if f < 90:
        t = (f - 32) / 58
        return track(7, (4.32 - 0.21 * t, 10.48 - 0.57 * t, 1.12 - 0.13 * t), (0.87, 8.66, 0.958), 26.2)
    if f < 140:
        t = (f - 90) / 50
        return track(1, (7.35 + 0.59 * t, 16.8 + 0.8 * t, 2.27 + 0.24 * t), (0, 5.64, 1.54), 38.5)
    if f < 182:
        return camera(3)
    x, y, a, b, s, v, d, turns = path[f - 182]
    root["Use timeline"] = False
    root.location = x, y, 0
    root.rotation_euler.z = a
    root["Bend"] = b
    root["Steer"] = s
    root["Travel"] = d
    root["Speed"] = v * 3.6
    root["RPM"] = 710 + v * 130
    root.update_tag()
    for i, angle in enumerate(turns):
        sign = -1 if i % 2 == 0 else 1
        name = ("Steer", "Centre", "Drive")[i // 2] + (" L" if sign < 0 else " R")
        wheel = bpy.data.objects[name]
        wheel.driver_remove("rotation_euler", 0)
        wheel.rotation_euler.x = -sign * angle
        if i < 2:
            carrier = wheel.parent
            carrier.driver_remove("rotation_euler", 2)
            carrier.rotation_euler.z = (pi if sign < 0 else 0) - atan(
                tan(s) / (1 - 1.076 * sign * tan(s) / 5.85)
            )
    if f < 220:
        return camera(3)
    t = (f - 220) / 68
    return track(
        2, (8.21 - 0.29 * t, y - 14.65 - 0.45 * t, 2.49 + 1.53 * t), (x - 0.54, y - 1.46, 1.58), 37 - 2.2 * t
    )


scene = bpy.context.scene
root = bpy.data.objects["Fleet 317"]
root["RPM"] = 710.0
root.update_tag()
scene.render.use_persistent_data = True
path = list(trip())
args = sys.argv[sys.argv.index("--") + 1 :]
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
scene.render.resolution_x = int(args[1])
scene.render.resolution_y = int(args[1]) // 2
scene.cycles.samples = int(args[2])
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
for frame in sorted(map(int, args[3:])) if args[3:] else range(288):
    scene.camera = shot(frame)
    scene.render.filepath = str(out / f"{frame:03}.png")
    bpy.ops.render.render(write_still=True)
