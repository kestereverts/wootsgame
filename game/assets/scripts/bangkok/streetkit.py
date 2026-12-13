"""Finishes and pressed panels for the close-passing traffic. Metres, +Y up, -Z forward."""

from fabrication import Panel, Vector, X, Y, finish_material
from parts import corners

BLACK, TYRE, INK, SLATE, RUBBER = 0x0F1116, 0x181A20, 0x1B2330, 0x353B46, 0x222632
STEEL, ALLOY, CHROME, WHITE = 0x636A73, 0xA7A9B2, 0xE0DFCF, 0xF5F1E2
RED, LEMON, AMBER, GLASS = 0xB3090D, 0xFFD23F, 0xF88422, 0x1E373F


def finish(code, name, rough, metallic=0, **kwargs):
    mat = finish_material("Soi | " + name, rough, metallic, **kwargs)
    mat["finish"] = code
    return mat


trim = finish(0, "Injection moulding", 0.57)
paint = finish(1, "Enamel", 0.19, 0.23, coat=0.86)
glass = finish(2, "Tint", 0.08, 0.47, coat=0.96)
dipped = finish(3, "Projector", 0.14, glow=4)
tail = finish(4, "Stop", 0.19, glow=2.3)
lamp = finish(5, "Taxi meter", 0.36, glow=1.27)
roof = finish(6, "Second colour", 0.21, 0.19, coat=0.76)
metal = finish(7, "Alloy", 0.25, 0.78)
tire = finish(8, "Sipes", 0.61, grain=196)
indicator = finish(9, "Reflector", 0.24, 0.23, coat=0.7)
reflective = finish(10, "Reflective trim", 0.39, 0.13)
shell = finish(11, "Helmet", 0.19, 0.26, coat=0.9)
cloth = finish(12, "Canvas", 0.69, grain=284)
plate = finish(13, "Registration", 0.39)
livery = finish(14, "Door lettering", 0.26)
number = finish(15, "Rider number", 0.56)
lightbox = finish(16, "Roof lettering", 0.32, glow=0.85)
haulier = finish(17, "Dispatch", 0.44)
delivery = finish(18, "Courier", 0.57)
moped = finish(19, "Rear registration", 0.53)
visor = finish(20, "Smoked visor", 0.09, 0.67, coat=0.98)
vinyl = finish(21, "Vinyl", 0.37, grain=225)
vest = finish(22, "Rider vest", 0.62, grain=186)


class Part(Panel):
    def __init__(self, name, parent, surface=trim, pivot=None, band=0):
        super().__init__(name, parent, surface, pivot)
        self.obj["band"] = band
        self.printed = {}

    def image(self, surface, centre, width, height, u=X, v=Y):
        c = Vector(centre)
        points = [(0, 0), (1, 0), (1, 1), (0, 1)]
        for i, uv in enumerate(points):
            self.printed[len(self.points) + i] = uv
        self.use(surface).quad(
            WHITE, *(c + u * ((a - 0.5) * width) + v * ((b - 0.5) * height) for a, b in points)
        )

    def finish(self, angle=0.77):
        super().finish(angle)
        layer = self.mesh.uv_layers.new(name="Graphics")
        for loop in self.mesh.loops:
            layer.uv[loop.index].vector = self.printed.get(loop.vertex_index, (0, 0))
        return self

    def shape(self, color, rows, n=16, power=0.83):
        def signed(a):
            return abs(a) ** power * (1 if a > 0 else -1)

        from math import cos, sin, tau

        self.stack(
            color,
            [
                [(x + w * signed(cos(tau * i / n)), y, z - d * signed(sin(tau * i / n))) for i in range(n)]
                for x, y, z, w, d in rows
            ],
        )

    def pressed(self, color, sections, steps=4):
        # Height / half width / nose / tail / radius. Bulge at the middle of
        # each flank keeps luminous signs moving smoothly around the corners.
        rows = []
        for y, w, front, back, radius in sections:
            ring = list(corners(2 * w, back - front, radius, steps))
            row = []
            for i, (x, z) in enumerate(ring):
                row.append((x, y, (front + back) / 2 - z))
                if (i + 1) % (steps + 1) == 0:
                    x2, z2 = ring[(i + 1) % len(ring)]
                    for t in (0.12, 0.5, 0.88):
                        camber = 0.013 * (1 - (2 * t - 1) ** 2)
                        a = x + (x2 - x) * t
                        c = z + (z2 - z) * t
                        if x == x2:
                            a += camber * (1 if x > 0 else -1)
                        else:
                            c += camber * (1 if z > 0 else -1)
                        row.append((a, y, (front + back) / 2 - c))
            rows.append(row)
        self.stack(color, rows)
