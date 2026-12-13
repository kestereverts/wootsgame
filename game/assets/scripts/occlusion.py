"""Bake contact visibility for the Bangkok models, leaving shader colour separate."""

from math import cos, sin

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def contact_shading(pieces, reach_at, count=64):
    """Store the cosine-weighted visibility of nearby surfaces in Paint.a."""
    bpy.context.view_layer.update()
    points, faces = [], []
    for obj in pieces:
        start = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        for f in obj.data.polygons:
            if obj.data.materials[f.material_index].name in ("404 | Smoke", "404 | Emitter"):
                continue
            faces.append([start + i for i in f.vertices])
    tree = BVHTree.FromPolygons(points, faces)
    rays = []
    for i in range(count):
        z = 2 * (i + 0.5) / count - 1
        radius = (1 - z * z) ** 0.5
        rays.append(Vector((radius * cos(2.4 * i), radius * sin(2.4 * i), z)))
    for obj in pieces:
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        mesh = obj.data
        paint = mesh.color_attributes["Paint"]
        matrix = obj.matrix_world
        rotation = matrix.to_3x3().inverted().transposed()
        # Limit the penumbra on rotating parts to the immediate hub and tread.
        reach = reach_at(obj)
        for v in mesh.vertices:
            normal = (rotation @ v.normal).normalized()
            p = matrix @ v.co + normal * 0.0008
            shadow = total = 0
            for ray in rays:
                weight = ray.dot(normal)
                if weight < 0.04:
                    continue
                total += weight
                distance = tree.ray_cast(p, ray, reach)[3]
                if distance is not None:
                    shadow += weight * (1 - distance / reach) ** 2
            color = paint.data[v.index]
            color.color = (*color.color[:3], 1 - min(0.94, shadow / max(total, 0.001)))
