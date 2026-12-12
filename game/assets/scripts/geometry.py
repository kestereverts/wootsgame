"""Shared mesh authoring primitives. Dimensions in metres, Y up, nose towards -Z."""

from mathutils.bvhtree import BVHTree
from math import cos, sin, pi, tau
import bpy
from mathutils import Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

YELLOW, GOLD, EDGE = 0xF9B519, 0xCA790A, 0xFFD34E
BLACK, IRON, STEEL = 0x161C21, 0x343B40, 0x878F91
TYRE, LAMP, RED, WINDOW = 0x17181B, 0xFFF7CB, 0xD91F10, 0x264856
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def blender(point):
    x, y, z = point
    return (x, -z, y)


def colour(rgb):
    return ((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1)


def material(name, roughness, metallic=0, opacity=1):
    m = bpy.data.materials.new(name)
    nodes = m.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Alpha"].default_value = opacity
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Paint"
    paint.location = (-500, 300)
    m.node_tree.links.new(paint.outputs["Color"], shader.inputs["Base Color"])
    m.use_backface_culling = True
    return m


enamel = material("Enamel", 0.35, 0.14)
rubber = material("Rubber and steel", 0.72, 0.03)
glass = material("Tinted glass", 0.14, 0.14, 0.19)
cloth = material("Driver fabric", 0.81)
trim = material("Hardware", 0.44, 0.36)
coating = material("Bodywork", 0.28, 0.175)
cereal = material("Grain", 0.81)


class Part:
    def __init__(self, name, pivot=(0, 0, 0), surface=enamel, parent=None):
        self.pivot = Vector(pivot)
        self.mesh = bpy.data.meshes.new(name)
        self.obj = bpy.data.objects.new(name, self.mesh)
        bpy.context.scene.collection.objects.link(self.obj)
        if parent:
            self.obj.parent = parent.obj
        self.obj.location = blender(self.pivot - parent.pivot if parent else self.pivot)
        self.mesh.materials.append(surface)
        self.points, self.faces, self.colours = [], [], []

    def finish(self):
        self.mesh.from_pydata(self.points, [], self.faces)
        self.mesh.update()
        self.mesh.polygons.foreach_set("use_smooth", [True] * len(self.mesh.polygons))
        self.mesh.set_sharp_from_angle(angle=1.13 if self.obj.name.startswith("Driver") else 0.91)
        attr = self.mesh.color_attributes.new(name="Paint", type="BYTE_COLOR", domain="POINT")
        attr.data.foreach_set("color_srgb", self.colours)
        return self

    def ring(self, paint, points):
        indices = []
        rgba = colour(paint)
        for point in points:
            indices.append(len(self.points))
            self.points.append(blender(Vector(point) - self.pivot))
            self.colours.extend(rgba)
        return indices

    def join(self, a, b):
        for i in range(len(a)):
            self.faces.append((a[i - 1], a[i], b[i], b[i - 1]))

    def stack(self, paint, rings):
        last = None
        for row in rings:
            indices = self.ring(paint, row)
            if last is None:
                self.faces.append(indices[::-1])
            else:
                self.join(last, indices)
            last = indices
        self.faces.append(last)

    def box(self, paint, centre, size, bevel=0, rot=None):
        x, y, z = (s / 2 for s in size)
        c = Vector(centre)
        r = min(bevel, x * 0.87, y * 0.87, z * 0.87)

        def row(depth, cut):
            for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for j in range(3 if r else 1):
                    a = (i + j / 2) * pi / 2
                    p = Vector((sx * (x - r) + cos(a) * (r - cut), sy * (y - r) + sin(a) * (r - cut), depth))
                    yield c + (rot @ p if rot else p)

        layers = (
            [row(-z, r * 0.8), row(-z + r, 0), row(z - r, 0), row(z, r * 0.8)]
            if r
            else [row(-z, 0), row(z, 0)]
        )
        self.stack(paint, layers)

    def tube(self, paint, path, radii, sides=9):
        points = list(map(Vector, path))
        axis = points[-1] - points[0]
        guide = X if abs(axis.normalized().x) < 0.85 else Y
        rings = []
        for i, p in enumerate(points):
            along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
            v = along.cross(guide).normalized()
            u = v.cross(along)
            guide = u
            r = radii[i]
            rings.append(
                [p + r * (u * cos(tau * j / sides) + v * sin(tau * j / sides)) for j in range(sides)]
            )
        self.stack(paint, rings)

    def form(self, paint, sections, sides=18):
        self.stack(
            paint,
            [
                [(x + w * cos(tau * i / sides), y, z - d * sin(tau * i / sides)) for i in range(sides)]
                for x, y, z, w, d in sections
            ],
        )

    def rod(self, paint, start, end, radius, sides=10, tip=None):
        a, b = Vector(start), Vector(end)
        axis = (b - a).normalized()
        u = axis.cross(Y if abs(axis.y) < 0.9 else X).normalized()
        v = axis.cross(u)

        def circle(p, r):
            return [p + (u * cos(i * tau / sides) + v * sin(i * tau / sides)) * r for i in range(sides)]

        self.stack(paint, [circle(a, radius), circle(b, radius if tip is None else tip)])

    def ball(self, paint, centre, size, n=10):
        x, y, z = size
        c = Vector(centre)
        rings = []
        for j in range(7):
            a = (j / 6 - 0.5) * 3.04
            rings.append(
                [
                    c + Vector((x * cos(a) * cos(i * tau / n), y * cos(a) * sin(i * tau / n), z * sin(a)))
                    for i in range(n)
                ]
            )
        self.stack(paint, rings)


def rotation(angle, axis):
    return Matrix.Rotation(angle, 3, axis)


def shade_cavities():
    bpy.context.view_layer.update()
    meshes = [
        obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.name not in ("Glazing", "Load")
    ]
    points, faces = [], []
    for obj in meshes:
        base = len(points)
        points.extend(obj.matrix_world @ vertex.co for vertex in obj.data.vertices)
        faces.extend([base + i for i in polygon.vertices] for polygon in obj.data.polygons)
    tree = BVHTree.FromPolygons(points, faces)
    rays = []
    for i in range(24):
        z = (i + 0.5) / 12 - 1
        radius = (1 - z * z) ** 0.5
        rays.append(Vector((radius * cos(2.4 * i), radius * sin(2.4 * i), z)))
    for obj in meshes:
        reach = 0.068 if obj.name.startswith("Driver") else 0.52
        attr = obj.data.color_attributes["Paint"]
        for vertex in obj.data.vertices:
            normal = vertex.normal
            p = obj.matrix_world @ vertex.co + normal * 0.002
            shadow, total = 0, 0
            for ray in rays:
                weight = ray.dot(normal)
                if weight <= 0.04:
                    continue
                total += weight
                distance = tree.ray_cast(p, ray, reach)[3]
                if distance is not None:
                    shadow += weight * (1 - distance / reach) ** 2
            factor = 1 - 0.75 * min(1, shadow / max(0.001, total))
            c = attr.data[vertex.index]
            r, g, b, a = c.color
            c.color = (r * factor, g * factor, b * factor, a)
