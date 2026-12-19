"""404 R. Coordinates in metres, relative to the rear contact patch, forward along -Z."""

from math import cos, sin, tau
from pathlib import Path
import sys
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bus"))
from parts import Group, Piece, collection, finish_material, X, Y, Z
from geometry import blender as blender, rotation as rotation

RED, HOT, DARK_RED = 0xED202B, 0xFF4932, 0x98112C
MILK, INK, SLATE, RUBBER = 0xFFF3DC, 0x111524, 0x34394B, 0x1C1F27
ALLOY, CHROME, GOLD, TITANIUM = 0x999DAD, 0xE2E9ED, 0xE9A353, 0x695552
AQUA, LEMON = 0x66F4FF, 0xFFD133
BRONZE, TI_LIGHT, TI_DARK = 0x936740, 0x9A99A7, 0x514E59
GOLD_RIM, GOLD_SHOCK = 0xC2893D, 0xF5B51C
CARBON_DEEP, LEATHER_INK, LEATHER_MID = 0x161A26, 0x1B1F2D, 0x272C3B
AMBER, ANOD_BLUE = 0xFF861C, 0x2D6AA8
REAR, FRONT = (0, 0.318, 0), (0, 0.302, -1.45)
NECK, HIP = (0, 0.86, -1.193), (0, 0.888, -0.411)
ORIGIN = (0, 0, 0)
lacquer = finish_material("404 | Vermilion clearcoat", 0.16, 0.24, coat=0.9)
metal = finish_material("404 | Anodised", 0.24, 0.84)
rubber = finish_material("404 | Road rubber", 0.58, grain=320)
carbon = finish_material("404 | Carbon", 0.28, 0.35, coat=0.35, grain=520)
leather = finish_material("404 | Kangaroo grain", 0.50, 0.04, grain=310)
shield = finish_material("404 | Iridium", 0.07, 0.90, coat=0.85)
glass = finish_material("404 | Smoke", 0.11, 0.36, 0.36, coat=0.92)
led = finish_material("404 | Emitter", 0.16, glow=4.4)
titanium = finish_material("404 | Exhaust titanium", 0.29, 0.85)
silver = finish_material("404 | Satin silver", 0.22, 0.93, coat=0.3)
stop = finish_material("404 | Stop optic", 0.14, 0.12, glow=0.45, coat=0.8)
chain = finish_material("404 | Roller chain", 0.31, 0.78)


class Panel(Piece):
    def __init__(self, name, parent, surface=lacquer, pivot=None):
        super().__init__(name, parent, surface, pivot if pivot is not None else parent.pivot)

    def shell(self, color, rows, n=20, power=0.82):
        def signed(a):
            return abs(a) ** power * (1 if a > 0 else -1)

        self.stack(
            color,
            [
                [(w * signed(cos(tau * i / n)), y + h * signed(sin(tau * i / n)), z) for i in range(n)]
                for z, y, w, h in rows
            ],
        )

    def lathe(self, color, centre, rings, sides=48, close=True):
        x, y, z = centre
        loops = [
            self.ring(
                color,
                [(x + dx, y + r * cos(tau * i / sides), z + r * sin(tau * i / sides)) for i in range(sides)],
            )
            for dx, r in rings
        ]
        for a, b in zip(loops, loops[1:] + (loops[:1] if close else [])):
            self.join(a, b)

    def blade(self, color, s, rows, thickness=0.008):
        a = [(s * x, y, z) for x, y, z in rows]
        b = [(s * (x - thickness), y, z) for x, y, z in rows]
        self.stack(color, [b, a] if s > 0 else [a, b])

    def bolt(self, p, s, r=0.009):
        self.fastener(p, X * s, r, 0.0045)

    def fastener(self, p, normal, r=0.0052, height=0.0022):
        c = Vector(p)
        n = Vector(normal).normalized()
        u = n.cross(Y if abs(n.y) < 0.9 else X).normalized()
        v = n.cross(u)
        rays = [(u * cos(tau * i / 6) + v * sin(tau * i / 6)) * r for i in range(6)]
        base = self.ring(ALLOY, (c + d - n * 0.0008 for d in rays))
        rim = self.ring(CHROME, (c + d * 0.84 + n * height for d in rays))
        lip = self.ring(CHROME, (c + d * 0.48 + n * height for d in rays))
        self.join(base, rim)
        self.join(rim, lip)
        self.faces.append(self.ring(INK, (c + d * 0.61 + n * (height - 0.0004) for d in rays)))

    def ring_band(self, color, start, end, r_out, r_in, sides=20, tip_out=None, tip_in=None):
        a, b = Vector(start), Vector(end)
        axis = (b - a).normalized()
        u = axis.cross(Y if abs(axis.y) < 0.9 else X).normalized()
        v = axis.cross(u).normalized()
        ro2 = r_out if tip_out is None else tip_out
        ri2 = r_in if tip_in is None else tip_in

        def circle(pt, rad):
            return self.ring(
                color,
                [pt + (u * cos(tau * i / sides) + v * sin(tau * i / sides)) * rad for i in range(sides)],
            )

        o1, o2 = circle(a, r_out), circle(b, ro2)
        i1, i2 = circle(a, r_in), circle(b, ri2)
        self.join(o1, o2)
        self.join(o2, i2)
        self.join(i2, i1)
        self.join(i1, o1)

    def oval_tube(self, color, path, radii, sides=16, guide=None, close=True):
        pts = [Vector(p) for p in path]
        n_pts = len(pts)
        g_fixed = Vector(guide).normalized() if guide is not None else None
        g_curr = min((X, Y, Z), key=lambda k: abs((pts[1] - pts[0]).normalized().dot(k)))
        rings = []
        for i, p in enumerate(pts):
            along = (pts[min(i + 1, n_pts - 1)] - pts[max(i - 1, 0)]).normalized()
            if g_fixed is not None and abs(along.dot(g_fixed)) < 0.94:
                u = (g_fixed - along * g_fixed.dot(along)).normalized()
                v = along.cross(u).normalized()
            else:
                v = along.cross(g_curr).normalized()
                u = v.cross(along).normalized()
                g_curr = u
            rad = radii[i]
            ru, rv = rad if isinstance(rad, (tuple, list)) else (rad, rad)
            rings.append(
                [p + u * (ru * cos(tau * j / sides)) + v * (rv * sin(tau * j / sides)) for j in range(sides)]
            )
        if close:
            self.stack(color, rings)
        else:
            loops = [self.ring(color, r) for r in rings]
            for a, b in zip(loops, loops[1:]):
                self.join(a, b)

    def shell_patch(self, color, grid, thickness=0.008, out=None, back_offset=None):
        pts = [[Vector(p) for p in row] for row in grid]
        rows, cols = len(pts), len(pts[0])
        normals = [[Vector((0, 0, 0)) for _ in range(cols)] for _ in range(rows)]
        for i in range(rows - 1):
            for j in range(cols - 1):
                p00, p01 = pts[i][j], pts[i][j + 1]
                p10, p11 = pts[i + 1][j], pts[i + 1][j + 1]
                n = (p01 - p00).cross(p10 - p00) + (p11 - p01).cross(p10 - p11)
                for di, dj in ((0, 0), (0, 1), (1, 0), (1, 1)):
                    normals[i + di][j + dj] += n
        avg = Vector((0, 0, 0))
        for row in normals:
            for n in row:
                avg += n
        flip = False
        if out is not None and avg.dot(Vector(out)) < 0:
            flip = True
        for i in range(rows):
            for j in range(cols):
                n = normals[i][j]
                if n.length < 1e-8:
                    n = Vector(out) if out is not None else Y
                n = n.normalized()
                normals[i][j] = -n if flip else n

        outer = [self.ring(color, row) for row in pts]
        if back_offset is not None:
            bo = Vector(back_offset)
            inner = [self.ring(color, [p + bo for p in row]) for row in pts]
        else:
            inner = [
                self.ring(color, [pts[i][j] - normals[i][j] * thickness for j in range(cols)])
                for i in range(rows)
            ]

        def add_quad(a, b, c, d):
            self.faces.append((a, d, c, b) if flip else (a, b, c, d))

        for i in range(rows - 1):
            for j in range(cols - 1):
                add_quad(outer[i][j], outer[i][j + 1], outer[i + 1][j + 1], outer[i + 1][j])
                add_quad(inner[i][j], inner[i + 1][j], inner[i + 1][j + 1], inner[i][j + 1])

        for j in range(cols - 1):
            add_quad(outer[0][j], inner[0][j], inner[0][j + 1], outer[0][j + 1])
            add_quad(outer[rows - 1][j], outer[rows - 1][j + 1], inner[rows - 1][j + 1], inner[rows - 1][j])
        for i in range(rows - 1):
            add_quad(outer[i][0], outer[i + 1][0], inner[i + 1][0], inner[i][0])
            add_quad(outer[i][cols - 1], inner[i][cols - 1], inner[i + 1][cols - 1], outer[i + 1][cols - 1])

    def strip(self, color, path, width, normals, offset=0.0014, thickness=0.0014):
        pts = [Vector(p) for p in path]
        n_pts = len(pts)
        n_list = (
            [Vector(normals).normalized()] * n_pts
            if isinstance(normals, (Vector, tuple))
            and len(normals) == 3
            and not isinstance(normals[0], (tuple, list, Vector))
            else [Vector(n).normalized() for n in normals]
        )
        grid = []
        hw = width * 0.5
        for i, p in enumerate(pts):
            along = (pts[min(i + 1, n_pts - 1)] - pts[max(i - 1, 0)]).normalized()
            n = n_list[i]
            side = along.cross(n).normalized()
            c = p + n * offset
            grid.append([c - side * hw, c + side * hw])
        self.shell_patch(color, grid, thickness=thickness, out=n_list[n_pts // 2])


def group(name, parent, pivot, where):
    return Group(name, parent=parent, pivot=pivot, where=collection(where, parent.where))


def bike():
    root = Group("Ducatij 404 R", pivot=ORIGIN, where=collection("Ducatij"))
    root.obj.location = ORIGIN
    return root
