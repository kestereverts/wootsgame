"""Fleet 317. Working coordinates are (right, height, station aft of nose)."""

from math import cos, sin, pi
from pathlib import Path
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from geometry import Part, blender, material, X, Y, Z

HINGE = 10.45
ORIGIN = (0, 0, HINGE)
AXLES = 2.95, 8.80, 15.10
DOORS = 1.45, 13.45
CORAL, CREAM, PETROL = 0xD95540, 0xFFE2B0, 0x203E49
TRIM, SEAL, DARK, IRON = 0x303338, 0x171C21, 0x0F151B, 0x535A5C
RIM, CHROME, GOLD = 0xB6B4A8, 0xE2DFD3, 0xEEA832
RED, LEMON, AMBER = 0xBE1D20, 0xFFF3CB, 0xFF9A1D
GREY, FLOOR = 0x96948C, 0x585956


def finish_material(name, rough, metal=0, opacity=1, glow=0, coat=0, grain=0):
    m = material(name, rough, metal, opacity)
    m.use_backface_culling = False
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Coat Weight"].default_value = coat
    if coat:
        shader.inputs["Coat Roughness"].default_value = 0.11
    if glow:
        shader.inputs["Emission Strength"].default_value = glow
        color = m.node_tree.nodes.get("Color Attribute")
        m.node_tree.links.new(color.outputs[0], shader.inputs["Emission Color"])
    if grain:
        nodes = m.node_tree.nodes
        coord = nodes.new("ShaderNodeTexCoord")
        noise = nodes.new("ShaderNodeTexNoise")
        bump = nodes.new("ShaderNodeBump")
        coord.location = (-890, -100)
        noise.location = (-670, -100)
        bump.location = (-320, -130)
        noise.inputs["Scale"].default_value = grain
        noise.inputs["Detail"].default_value = 2
        bump.inputs["Strength"].default_value = 0.20
        bump.inputs["Distance"].default_value = 0.00055
        m.node_tree.links.new(coord.outputs["Object"], noise.inputs["Vector"])
        m.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        m.node_tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    if opacity < 1:
        m.surface_render_method = "BLENDED"
    return m


paint = finish_material("317 | Cellulose enamel", 0.23, 0.12, coat=0.58)
metal = finish_material("317 | Brushed alloy", 0.28, 0.78)
rubber = finish_material("317 | EPDM", 0.68, grain=190)
trim = finish_material("317 | Charcoal moulding", 0.44, 0.05, grain=320)
seat = finish_material("317 | Moquette", 0.86, grain=440)
pane = finish_material("317 | Petrol tint", 0.045, 0.38, 0.46, coat=0.85)
screen = finish_material("317 | Clear laminated glass", 0.040, 0.48, 0.206, coat=0.72)
silver = finish_material("317 | Mirror", 0.028, 1)
light = finish_material("317 | Lamp", 0.20, 0.06, glow=3.2)
led = finish_material("317 | LED", 0.26, glow=4.4)
lens = finish_material("317 | Prismatic lens", 0.15, 0.18, glow=0.42, coat=0.65)
cloth = finish_material("317 | Coated bellows", 0.58, 0.02, grain=120)


def collection(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


def put(obj, parent, pivot, where):
    dest = where if where is not None else parent.where
    for old in obj.users_collection:
        old.objects.unlink(obj)
    dest.objects.link(obj)
    if parent:
        obj.parent = parent.obj
    obj.location = blender(Vector(pivot) - (parent.pivot if parent else Vector(ORIGIN)))
    return dest


class Group:
    def __init__(self, name, parent=None, pivot=ORIGIN, where=None):
        self.obj = bpy.data.objects.new(name, None)
        self.obj.empty_display_size = 0.095
        self.pivot = Vector(pivot)
        self.where = put(self.obj, parent, pivot, where)


def corners(w, h, r, steps=3):
    r = min(r, w * 0.499, h * 0.499)
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(steps + 1 if r else 1):
            a = (i + j / steps) * pi / 2
            yield sx * (w * 0.5 - r) + cos(a) * r, sy * (h * 0.5 - r) + sin(a) * r


class Piece(Part):
    def __init__(self, name, parent, surface=trim, pivot=ORIGIN, where=None):
        super().__init__(name, pivot, surface)
        self.where = put(self.obj, parent, pivot, where)
        self.bands = [(0, 0)]

    def use(self, surface):
        index = self.mesh.materials.find(surface.name)
        if index < 0:
            index = len(self.mesh.materials)
            self.mesh.materials.append(surface)
        if self.bands[-1][1] != index:
            self.bands.append((len(self.faces), index))
        return self

    def finish(self, angle=0.78):
        super().finish()
        indices = []
        for (start, mat), (end, _) in zip(self.bands, self.bands[1:] + [(len(self.faces), 0)]):
            indices.extend([mat] * (end - start))
        self.mesh.polygons.foreach_set("material_index", indices)
        self.mesh.set_sharp_from_angle(angle=angle)
        if self.mesh.validate(verbose=True):
            raise ValueError(f"Bad mesh: {self.obj.name}")
        return self

    def copy(self, name, parent, pivot):
        other = self.obj.copy()
        other.name = name
        put(other, parent, pivot, self.where)
        return other

    def panel(self, color, centre, width, height, depth, r, u=X, v=Y, steps=3, lip=0):
        c = Vector(centre)
        n = u.cross(v)
        rim = list(corners(width, height, r, steps))

        def row(z, inset):
            for x, y in rim:
                yield c + n * z + u * (x * (1 - 2 * inset / width)) + v * (y * (1 - 2 * inset / height))

        d = depth / 2
        layers = [row(-d, 0), row(d, 0)]
        if lip:
            layers = [row(-d, lip), row(-d + lip, 0), row(d - lip, 0), row(d, lip)]
        self.stack(color, layers)

    def bezel(self, color, centre, width, height, radius, border, u=X, v=Y, steps=3, rise=0):
        c = Vector(centre)
        a, b = [
            self.ring(
                color,
                (
                    c + u * x + v * y + u.cross(v) * z
                    for x, y in corners(width - 2 * d, height - 2 * d, max(0.0001, radius - d), steps)
                ),
            )
            for d, z in ((0, 0), (border, rise))
        ]
        self.join(a, b)

    def sheet(self, color, rows, out):
        last = None
        reverse = None
        for row in rows:
            current = self.ring(color, row)
            if last is not None:
                for a, b, d, c in zip(last, last[1:], current, current[1:]):
                    if reverse is None:
                        p, q, t = (Vector(self.points[i]) for i in (a, b, d))
                        reverse = (q - p).cross(t - p).dot(Vector(blender(out))) < 0
                    self.faces.append((a, d, c, b) if reverse else (a, b, c, d))
            last = current

    def quad(self, color, a, b, c, d):
        self.faces.append(self.ring(color, (a, b, c, d)))

    def pipe(self, color, path, r=0.016, n=7):
        # A U-shaped rail's end-to-end chord can be parallel to the usual starting normal.
        points = list(map(Vector, path))
        guide = min((X, Y, Z), key=lambda x: abs((points[1] - points[0]).dot(x)))
        rings = []
        for i, point in enumerate(points):
            along = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
            tangent = along.cross(guide).normalized()
            guide = tangent.cross(along)
            rings.append(
                [point + r * (guide * cos(2 * pi * j / n) + tangent * sin(2 * pi * j / n)) for j in range(n)]
            )
        self.stack(color, rings)

    def text(self, color, label, centre, height, u=X, v=Y, width=None):
        vertices, faces, w = lettering(label)
        c = Vector(centre)
        ids = self.ring(
            color, (c + u * (x * (width / w if width else height)) + v * y * height for x, y in vertices)
        )
        self.faces.extend(tuple(ids[i] for i in f) for f in faces)


_glyphs = {}


def lettering(label):
    if label not in _glyphs:
        path = bpy.data.curves.new(label, "FONT")
        path.body = label
        path.resolution_u = 2
        path.space_character = 1.05
        obj = bpy.data.objects.new(label, path)
        bpy.context.scene.collection.objects.link(obj)
        mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        xs, ys = zip(*[(v.co.x, v.co.y) for v in mesh.vertices])
        cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
        h = max(ys) - min(ys)
        _glyphs[label] = (
            tuple(((x - cx) / h, (y - cy) / h) for x, y in zip(xs, ys)),
            tuple(tuple(f.vertices) for f in mesh.polygons),
            (max(xs) - min(xs)) / h,
        )
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
        bpy.data.curves.remove(path)
    return _glyphs[label]


def drive(owner, field, expression, variables, index=None):
    curve = owner.driver_add(field) if index is None else owner.driver_add(field, index)
    d = curve.driver
    d.type = "SCRIPTED"
    for name, (source, prop) in variables.items():
        var = d.variables.new()
        var.name = name
        var.type = "SINGLE_PROP"
        var.targets[0].id = source.obj
        var.targets[0].data_path = f'["{prop}"]'
    d.expression = expression
    return d
