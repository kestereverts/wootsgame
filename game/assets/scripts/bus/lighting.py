"""Bake the two saloons in the neutral pose, excluding moving doors and glazing."""

import gzip
from math import cos, sin, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


bpy.context.scene.frame_set(1)
graph = bpy.context.evaluated_depsgraph_get()
points, faces = [], []
for source in bpy.data.collections["317 · Line 10"].all_objects:
    if source.type != "MESH" or " door " in source.name or source.name == "Bellows":
        continue
    part = source.evaluated_get(graph)
    mesh = part.data
    base = len(points)
    points.extend(part.matrix_world @ v.co for v in mesh.vertices)
    for face in mesh.polygons:
        material = mesh.materials[face.material_index].name.split(" | ")[-1]
        if material not in ("Clear laminated glass", "Petrol tint", "Lamp"):
            faces.append([base + i for i in face.vertices])
tree = BVHTree.FromPolygons(points, faces)

# Half-metre samples along the diffusers of saloon.py, in Blender's hinge frame.
lamps = [Vector((x, 10.45 - s - d, 2.64))
         for start, count in ((1.445, 5), (12.21, 3))
         for i in range(count) for s in (start + i * 1.768,)
         for x in (-0.91, 0.91) for d in (-0.5, 0, 0.5)]
directions = []
for i in range(32):
    z = (i + 0.5) / 16 - 1
    r = sqrt(1 - z * z)
    directions.append(Vector((r * cos(2.4 * i), r * sin(2.4 * i), z)))


def side_light(p, side):
    # Trace to the side windows, including the clear parts of the doors.
    visible = 0
    for height in (1.36, 1.77, 2.18):
        for along in (-0.84, -0.28, 0.28, 0.84):
            delta = Vector((1.32 * side, p.y + along, height)) - p
            if tree.ray_cast(p, delta.normalized(), delta.length)[0] is None:
                visible += 1
    return round(255 * visible / 12)


def sample(p):
    blocked = 0
    for direction in directions:
        distance = tree.ray_cast(p, direction, 0.48)[3]
        if distance is not None:
            blocked += (1 - distance / 0.48) ** 2
    energy = 0
    for lamp in lamps:
        delta = lamp - p
        d = delta.length
        if d > 3.8 or delta.z <= 0:
            continue
        if tree.ray_cast(p, delta.normalized(), d)[0] is None:
            energy += (delta.z / d) * (1 - d / 3.8) / (0.32 + d * d)
    return (round(255 * (1 - blocked / len(directions))), round(255 * energy / (energy + 2.4)),
            side_light(p, -1), side_light(p, 1))


pixels = bytearray()
for y in range(16):
    for z in range(108):
        for x in range(16):
            p = Vector(((x - 7.5) / 6, 10.45 - (z + 0.5) / 6, 0.32 + (y + 0.5) / 6))
            pixels.extend(sample(p))
Path(sys.argv[-1]).write_bytes(gzip.compress(pixels, compresslevel=9, mtime=0))
