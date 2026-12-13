"""Four Bangkok silhouettes. All dimensions in metres from the traffic record's centre."""

from math import cos, pi, sin, tau

from fabrication import Vector, X, Y, Z
from streetkit import (
    ALLOY,
    AMBER,
    BLACK,
    CHROME,
    GLASS,
    INK,
    LEMON,
    RED,
    SLATE,
    STEEL,
    TYRE,
    WHITE,
    Part,
    dipped,
    glass,
    haulier,
    indicator,
    lamp,
    lightbox,
    livery,
    metal,
    paint,
    plate,
    reflective,
    roof,
    tail,
    tire,
    trim,
)

TONES = {"taxi": 0x158250, "compact": 0x9E3E34, "pickup": 0x5D6A75, "van": 0xE2DFD7}


class Body:
    def __init__(self, root, kind):
        self.root = root
        self.kind = kind
        self.body = TONES[kind]
        self.taxi = kind == "taxi"
        self.hatch = kind == "compact"
        self.truck = kind == "pickup"
        self.bus = kind == "van"
        self.top = LEMON if self.taxi else self.body
        # The axle centres must agree with the instanced rotor shader.
        self.w, self.r, self.l, self.front, self.back, self.h = {
            "taxi": (0.901, 0.313, 2.184, -1.346, 1.311, 1.458),
            "compact": (0.825, 0.299, 1.907, -1.191, 1.185, 1.517),
            "pickup": (0.918, 0.354, 2.487, -1.529, 1.532, 1.781),
            "van": (0.909, 0.342, 2.488, -1.526, 1.511, 2.148),
        }[kind]
        self.sill = self.r * 2 + 0.061
        self.belt = 1.069 if self.truck or self.bus else 0.942

    def wheels(self):
        for front, z in ((True, self.front), (False, self.back)):
            r = self.r
            c = Part("Front axle" if front else "Rear axle", self.root, tire, (0, r, z), 32 if front else 64)
            for s in (-1, 1):
                x = (self.w - 0.115) * s
                hub = (x, r, z)
                c.use(tire).lathe(
                    TYRE,
                    hub,
                    [
                        (-0.095, r * 0.64),
                        (-0.109, r * 0.846),
                        (-0.099, r * 0.938),
                        (-0.068, r),
                        (0.068, r),
                        (0.096, r * 0.95),
                        (0.11, r * 0.874),
                        (0.098, r * 0.64),
                    ],
                    32,
                )
                c.use(metal)
                c.lathe(
                    SLATE,
                    hub,
                    [
                        (0.035 * s, r * 0.64),
                        (0.024 * s, r * 0.717),
                        (0.103 * s, r * 0.704),
                        (0.104 * s, r * 0.653),
                    ],
                    24,
                )
                c.lathe(
                    ALLOY,
                    hub,
                    [
                        (0.103 * s, r * 0.63),
                        (0.115 * s, r * 0.687),
                        (0.107 * s, r * 0.716),
                        (0.099 * s, r * 0.711),
                    ],
                    32,
                )
                x += s * 0.064
                c.rod(STEEL, (x, r, z), (x + s * 0.008, r, z), r * 0.495, 24)
                c.rod(SLATE, (x + s * 0.008, r, z), (x + s * 0.046, r, z), r * 0.262, 16, r * 0.23)
                c.rod(CHROME, (x + s * 0.046, r, z), (x + s * 0.061, r, z), r * 0.13, 12, r * 0.11)
                spokes = 6 if self.truck or self.bus else 5
                for i in range(spokes):
                    angle = i * tau / spokes
                    a = r + 0.165 * r * cos(angle)
                    b = z + 0.165 * r * sin(angle)
                    c.rod(ALLOY, (x + s * 0.047, a, b), (x + s * 0.055, a, b), 0.009, 6)
                    for k in (-1, 1):

                        def spoke(t, offset, w, d, x=x, z=z, r=r, s=s, k=k, angle=angle):
                            p = angle + k * offset
                            return [
                                (
                                    x + s * (d + v * 0.011),
                                    r + t * r * cos(p) - u * w * sin(p),
                                    z + t * r * sin(p) + u * w * cos(p),
                                )
                                for u, v in ((1, 1), (-1, 1), (-1, -1), (1, -1))
                            ]

                        c.stack(
                            0x9C9C95,
                            [
                                spoke(0.19, 0.035, 0.018, 0.035),
                                spoke(0.345, 0.117, 0.013, 0.043),
                                spoke(0.69, 0.259, 0.011, 0.036),
                            ],
                        )
                c.rod(INK, (x, r, z), (x + s * 0.062, r, z), 0.023, 8)
            c.finish(0.65)

    def arches(self):
        c = Part("Wheel wells and sills", self.root, trim)
        width, r, l, h = self.w, self.r, self.l, self.sill
        bottom = 0.219 if not self.truck else 0.307
        rad = r + 0.045
        c.box(BLACK, (0, 0.377, 0), ((width - 0.16) * 2, 0.297, 2 * l - 0.627), 0.05)
        for s in (-1, 1):
            x = s * width
            last = -l + 0.185
            for z in (self.front, self.back):
                start = z - rad
                if z == self.back:
                    c.use(paint)
                    c.sheet(
                        self.body,
                        [
                            [(x - s * 0.022, bottom, start), (x - s * 0.022, bottom, last)],
                            [(x, bottom + 0.096, start), (x, bottom + 0.096, last)],
                            [(x + s * 0.003, 0.492, start), (x + s * 0.003, 0.492, last)],
                            [(x, h + 0.019, start), (x, h + 0.019, last)],
                        ],
                        s * X,
                    )
                points = []
                for j in range(19):
                    theta = pi * (1 - j / 18)
                    y = r + rad * sin(theta)
                    u = z + rad * cos(theta)
                    points.append((x + s * 0.011, y, u))
                c.use(paint)
                c.sheet(self.body, [[p, (x, h + 0.019, p[2])] for p in points], s * X)
                c.use(trim)
                c.sheet(BLACK, [[p, (x - s * 0.223, p[1], p[2])] for p in points], -s * X)
                c.use(trim if self.truck else paint).pipe(
                    INK if self.truck else self.body,
                    [(x, bottom, points[0][2]), *points, (x, bottom, points[-1][2])],
                    0.021 if self.truck else 0.013,
                    6,
                )
                last = z + rad
                c.use(trim).box(
                    0x151721, (x - s * 0.114, bottom + 0.013, last + 0.021), (0.203, 0.204, 0.023)
                )
            span = self.back - self.front - 2 * rad
            c.use(trim).box(
                INK,
                (x - s * 0.053, bottom - 0.013, (self.front + self.back) / 2),
                (0.106, 0.092, span),
                0.011,
            )
            c.use(metal).box(
                STEEL,
                (x + s * 0.002, bottom + 0.027, (self.front + self.back) / 2),
                (0.018, 0.019, span - 0.032),
            )
            if self.truck:
                c.use(metal).box(STEEL, (x + s * 0.039, 0.279, 0.0), (0.137, 0.061, span - 0.092), 0.017)
                c.use(trim).box(TYRE, (x + s * 0.045, 0.307, 0.0), (0.127, 0.017, span - 0.18))
        c.finish(0.67)

    def ends(self):
        w, l, r, h = self.w, self.l, self.r, self.sill
        c = Part("Front and rear valances", self.root, paint)
        y = 0.298 if self.truck else 0.224
        for sign in (-1, 1):

            def row(dy, half, reach, bend=0.17, sign=sign):
                z = l - reach
                end = abs(self.front if sign < 0 else self.back) + r + 0.044
                pts = [(half, dy, sign * end)]
                for side in (1, -1):
                    for i in range(7):
                        a = pi * 0.5 * ((i if side > 0 else 6 - i) / 6)
                        pts.append(
                            (side * (half - bend + bend * cos(a)), dy, sign * (z - bend + bend * sin(a)))
                        )
                pts.append((-half, dy, sign * end))
                return pts if sign < 0 else list(reversed(pts))

            c.use(trim)
            c.stack(
                INK,
                [
                    row(y - 0.042, w - 0.114, 0.153, 0.102),
                    row(y - 0.011, w - 0.038, 0.072),
                    row(y + 0.091, w - 0.019, 0.034),
                ],
            )
            c.use(paint)
            c.stack(
                self.body,
                [
                    row(y + 0.06, w - 0.04, 0.071),
                    row(y + 0.128, w - 0.019, 0.042),
                    row(0.536, w - 0.009, 0.016),
                    row(h - 0.07, w, 0.023),
                    row(h + 0.014, w - 0.007, 0.035),
                ],
            )
            c.use(trim).pipe(
                0x16161A,
                [
                    (-w + 0.079, y + 0.12, sign * (l - 0.084)),
                    (0, y + 0.115, sign * (l - 0.035)),
                    (w - 0.079, y + 0.12, sign * (l - 0.084)),
                ],
                0.011,
                6,
            )
            for s in (-1, 1):
                c.use(trim)
                c.rod(
                    BLACK,
                    (s * 0.522, 0.485, sign * (l - 0.021)),
                    (s * 0.522, 0.485, sign * (l + 0.002)),
                    0.014,
                    8,
                )
                c.rod(
                    STEEL,
                    (s * 0.522, 0.485, sign * (l + 0.002)),
                    (s * 0.522, 0.485, sign * (l + 0.005)),
                    0.009,
                    8,
                )
                if sign == 1:
                    c.use(indicator).panel(
                        RED, (s * (w - 0.252), y + 0.173, l - 0.009), 0.177, 0.041, 0.016, 0.018
                    )
        c.use(metal).rod(STEEL, (0.542, y + 0.029, l - 0.28), (0.542, y, l - 0.013), 0.053, 16, 0.049)
        c.rod(BLACK, (0.542, y, l - 0.016), (0.542, y, l - 0.005), 0.04, 14)
        c.finish()

    def tag(self, front, y, z):
        sign = -1 if front else 1
        c = Part("Front number" if front else "Rear number", self.root, trim)
        c.panel(BLACK, (0, y, z), 0.403, 0.177, 0.034, 0.023)
        c.panel(
            LEMON if self.taxi or self.bus else WHITE, (0, y, z + 0.018 * sign), 0.377, 0.157, 0.01, 0.014
        )
        c.image(plate, (0, y, z + 0.024 * sign), 0.367, 0.149, sign * X, Y)
        for dx in (-0.148, 0.148):
            c.use(metal).rod(
                STEEL, (dx, y + 0.055, z + 0.02 * sign), (dx, y + 0.055, z + 0.029 * sign), 0.006, 7
            )
        if not front:
            c.use(metal).panel(CHROME, (0, y + 0.111, z - 0.005), 0.446, 0.021, 0.063, 0.01)
            c.use(reflective).box(0xE6ECF1, (0, y + 0.093, z + 0.005), (0.197, 0.009, 0.017))
        c.finish()

    def nose(self):
        c = Part("Radiator, fog lamps and projectors", self.root, trim)
        w, l = self.w, self.l
        height = 0.806 if self.truck or self.bus else 0.673
        c.panel(BLACK, (0, height, -l + 0.026), 0.934, 0.336, 0.066, 0.072)
        c.use(metal).bezel(ALLOY, (0, height, -l - 0.008), 0.926, 0.314, 0.067, 0.017, -X, Y, 4, 0.008)
        for i in range(5):
            c.use(metal).panel(
                STEEL if i % 2 else 0x383C45,
                (0, height - 0.107 + 0.054 * i, -l - 0.014),
                0.867 - abs(2 - i) * 0.024,
                0.018,
                0.019,
                0.008,
            )
        c.use(metal).rod(CHROME, (0, height, -l + 0.004), (0, height, -l - 0.038), 0.072, 18, 0.065)
        c.use(trim).rod(INK, (0, height, -l - 0.038), (0, height, -l - 0.046), 0.054, 18)
        c.use(metal).text(CHROME, "W", (0, height, -l - 0.049), 0.055, -X, Y)
        for s in (-1, 1):
            x = s * (w - 0.234)
            u = Vector((0.996, 0, 0.089 * s))
            c.use(trim).panel(
                INK, (x, height + 0.041, -l + 0.065), 0.389, 0.189, 0.146, 0.063, u, Y, 4, 0.027
            )
            c.use(metal).bezel(CHROME, (x, height + 0.04, -l - 0.014), 0.363, 0.171, 0.051, 0.011, u, Y, 4)
            for j in (-1, 1):
                dx = x + j * 0.076
                c.rod(
                    ALLOY,
                    (dx, height + 0.047, -l + 0.011),
                    (dx, height + 0.047, -l - 0.027),
                    0.072,
                    18,
                    0.066,
                )
                c.use(glass).rod(
                    GLASS, (dx, height + 0.047, -l - 0.027), (dx, height + 0.047, -l - 0.031), 0.055, 14
                )
                c.use(dipped).rod(
                    0xEDFAFF,
                    (dx, height + 0.047, -l - 0.031),
                    (dx, height + 0.047, -l - 0.039),
                    0.044,
                    14,
                    0.034,
                )
            c.use(dipped).panel(0xBCE7FD, (x, height - 0.023, -l - 0.031), 0.282, 0.015, 0.013, 0.006)
            c.use(indicator).panel(
                AMBER, (s * (w - 0.081), height + 0.046, -l + 0.001), 0.041, 0.124, 0.021, 0.018
            )
            c.use(trim).panel(INK, (s * (w - 0.257), 0.426, -l + 0.006), 0.26, 0.105, 0.036, 0.048)
            c.use(metal).rod(
                STEEL, (s * (w - 0.266), 0.426, -l), (s * (w - 0.266), 0.426, -l - 0.02), 0.043, 12
            )
            c.use(glass).rod(
                0x4C5566, (s * (w - 0.266), 0.426, -l - 0.02), (s * (w - 0.266), 0.426, -l - 0.027), 0.032, 12
            )
        c.finish()
        self.tag(True, 0.476 if self.truck or self.bus else 0.413, -l + 0.004)

    def cabin(self):
        w, l, h, y = self.w, self.l, self.h, self.belt
        lo = -l + (0.293 if self.bus else 0.876 if self.truck else 0.936 if self.taxi else 0.734)
        hi = 0.426 if self.truck else l - (0.457 if self.taxi else 0.105)
        front = lo + (0.499 if self.bus else 0.681)
        back = hi - (0.084 if self.truck or self.bus else 0.343 if self.hatch else 0.686)
        glassTop = w - (0.091 if self.bus else 0.155 if self.truck else 0.185)
        x = w - 0.034
        c = Part("Pressed bonnet and shoulder line", self.root, paint)
        aft = 0.611 if self.truck else l
        c.pressed(
            self.body,
            [
                (self.sill - 0.031, w - 0.009, -l + 0.057, aft - 0.044, 0.243),
                (self.sill + 0.071, w, -l + 0.013, aft - 0.047, 0.209),
                (y - 0.12, w - 0.008, -l + 0.052, aft - 0.062, 0.234),
                (y - 0.076, w - 0.014, -l + 0.103, aft - 0.078, 0.247),
                (y - 0.024, w - 0.033, -l + 0.332, aft - 0.129, 0.294),
                (y + 0.023, w - 0.067, lo - 0.071, aft - 0.18, 0.34),
                (y + 0.034, w - 0.133, lo - 0.017, aft - 0.227, 0.323),
            ],
            5,
        )
        for s in (-1, 1):
            c.use(trim)
            c.pipe(
                INK,
                [
                    (s * (w - 0.224), y - 0.086, -l + 0.083),
                    (s * (w - 0.197), y - 0.013, -l + 0.39),
                    (s * (w - 0.149), y + 0.031, lo),
                ],
                0.006,
                5,
            )
            c.pipe(
                INK,
                [
                    (s * (w - 0.187), y - 0.087, aft - 0.074),
                    (s * (w - 0.153), y + 0.016, aft - 0.203),
                    (s * (w - 0.132), y + 0.034, hi - 0.026),
                ],
                0.006,
                5,
            )
        c.finish(0.61)
        c = Part("Glazing, roof and door posts", self.root, glass)
        c.pressed(
            GLASS,
            [
                (y - 0.018, x, lo, hi, 0.129),
                (y + 0.068, x - 0.014, lo + 0.048, hi - 0.036, 0.128),
                (h - 0.172, glassTop + 0.031, front - 0.122, back + 0.128, 0.136),
                (h - 0.086, glassTop, front, back, 0.127),
            ],
            4,
        )
        finish = roof if self.taxi else paint
        c.use(finish).pressed(
            self.top,
            [
                (h - 0.121, glassTop + 0.04, front - 0.064, back + 0.068, 0.164),
                (h - 0.092, glassTop + 0.037, front - 0.047, back + 0.055, 0.149),
                (h - 0.047, glassTop - 0.001, front + 0.011, back + 0.013, 0.157),
                (h - 0.014, glassTop - 0.079, front + 0.09, back - 0.089, 0.173),
                (h, glassTop - 0.226, front + 0.226, back - 0.221, 0.17),
            ],
            4,
        )
        for s in (-1, 1):
            p = s * x
            c.use(finish)
            c.pipe(
                self.top,
                [
                    (p, y - 0.014, lo + 0.094),
                    (s * (x - 0.006), y + 0.071, lo + 0.141),
                    (s * (glassTop + 0.03), h - 0.162, front - 0.043),
                    (s * (glassTop - 0.006), h - 0.087, front + 0.074),
                ],
                0.043,
                9,
            )
            pillar = []
            for level, radius, end in [
                (y - 0.046, w - 0.011, hi + 0.032),
                (y + 0.029, x + 0.006, hi + 0.006),
                (y + 0.068, x - 0.014, hi - 0.036),
                (h - 0.172, glassTop + 0.031, back + 0.128),
                (h - 0.109, glassTop + 0.009, back + 0.042),
                (h - 0.075, glassTop + 0.01, back + 0.008),
            ]:
                extent = 0.326 if self.taxi else 0.229
                cross = [(s * (radius + 0.012), level, end - extent)]
                for i in range(8):
                    a = i * pi / 14
                    cross.append((s * (radius - 0.125 + 0.143 * cos(a)), level, end - 0.125 + 0.143 * sin(a)))
                cross.append((s * (radius - 0.162), level, end + 0.018))
                pillar.append(cross)
            c.shell_patch(self.top, pillar, 0.014, s * X + Z)
            c.use(trim)
            posts = [-0.416] if self.truck else [-0.624, 0.663, 1.329] if self.bus else [0.197]
            for z in posts:
                c.rod(
                    INK,
                    (s * (x + 0.004), y + 0.01, z),
                    (s * (glassTop + 0.016), h - 0.09, z + 0.039),
                    0.054,
                    6,
                    0.046,
                )
            c.pipe(
                INK,
                [(s * (x + 0.017), y + 0.02, lo + 0.07), (s * (x + 0.017), y + 0.023, hi - 0.104)],
                0.027,
                6,
            )
            c.use(metal)
            c.pipe(
                ALLOY,
                [(s * (x + 0.037), y + 0.002, lo + 0.089), (s * (x + 0.037), y + 0.003, hi - 0.145)],
                0.009,
                6,
            )
            c.pipe(
                STEEL,
                [
                    (s * (x + 0.009), y + 0.04, lo + 0.137),
                    (s * (glassTop + 0.048), h - 0.109, front + 0.042),
                    (s * glassTop, h - 0.109, back - 0.124),
                ],
                0.01,
                6,
            )
            c.use(trim)
            c.rod(
                BLACK,
                (s * (w - 0.099), y + 0.04, lo + 0.264),
                (s * (w + 0.067), y + 0.094, lo + 0.264),
                0.036,
                7,
            )
            c.use(finish).panel(
                self.top, (s * (w + 0.079), y + 0.141, lo + 0.251), 0.201, 0.117, 0.164, 0.048, X, Y, 4, 0.025
            )
            c.use(trim).panel(INK, (s * (w + 0.084), y + 0.141, lo + 0.321), 0.197, 0.115, 0.049, 0.043)
            c.use(glass).panel(0x687785, (s * (w + 0.084), y + 0.14, lo + 0.348), 0.169, 0.091, 0.009, 0.038)
            c.use(indicator).box(0xE2CC93, (s * (w + 0.18), y + 0.141, lo + 0.239), (0.012, 0.017, 0.106))
            if self.bus or self.hatch:
                c.use(trim).pipe(
                    SLATE,
                    [
                        (s * (glassTop - 0.071), h - 0.052, front + 0.107),
                        (s * (glassTop - 0.073), h + 0.043, front + 0.196),
                        (s * (glassTop - 0.073), h + 0.043, back - 0.268),
                        (s * (glassTop - 0.071), h - 0.052, back - 0.123),
                    ],
                    0.023,
                    8,
                )
        # Heater traces sit on the sloping rear screen.
        if not self.bus:
            for i in range(7):
                t = (i + 1) / 9
                station = hi - 0.036 + (back + 0.128 - hi + 0.036) * t + 0.016
                c.use(trim).rod(
                    0x303137,
                    (-0.571, y + 0.068 + (h - 0.24 - y) * t, station),
                    (0.571, y + 0.068 + (h - 0.24 - y) * t, station),
                    0.0029,
                    5,
                )
        c.use(trim)
        for dx in (-0.259, 0.386):
            c.pipe(
                BLACK,
                [
                    (dx, y + 0.061, lo + 0.011),
                    (dx - 0.159, y + 0.112, lo + 0.028),
                    (dx - 0.354, y + 0.116, lo + 0.041),
                ],
                0.009,
                6,
            )
            c.rod(INK, (dx - 0.493, y + 0.11, lo + 0.025), (dx + 0.029, y + 0.142, lo + 0.072), 0.012, 6)
        c.panel(BLACK, (0, h - 0.107, back + 0.069), 0.447, 0.05, 0.058, 0.022)
        c.use(tail).panel(RED, (0, h - 0.106, back + 0.103), 0.389, 0.021, 0.015, 0.008)
        c.finish(0.54)
        return lo, hi

    def doors(self, lo, hi):
        w, y = self.w, self.belt
        c = Part("Door shuts, handles and brightwork", self.root, trim)
        for s in (-1, 1):
            u = -s * Z
            x = s * (w + 0.011)
            a = lo + 0.257
            b = hi - 0.226
            mid = -0.415 if self.truck else -0.621 if self.bus else 0.193
            for z in (a, mid, b):
                c.use(trim).pipe(
                    BLACK,
                    [
                        (x, y - 0.044, z),
                        (x, y - 0.176, z - 0.035),
                        (s * (w + 0.003), 0.482, z - 0.022),
                        (s * (w + 0.003), 0.267 if not self.truck else 0.369, z - 0.068),
                    ],
                    0.006,
                    5,
                )
            for z in [mid - 0.262, b - 0.214]:
                c.panel(INK, (s * (w - 0.004), y - 0.112, z), 0.197, 0.054, 0.037, 0.026, u, Y)
                c.use(metal).panel(
                    CHROME, (s * (w + 0.024), y - 0.106, z), 0.176, 0.031, 0.047, 0.014, u, Y, 2, 0.006
                )
                c.use(trim).box(BLACK, (s * (w + 0.05), y - 0.111, z + 0.049), (0.007, 0.03, 0.008))
            if self.taxi:
                c.use(roof).panel(LEMON, (s * (w + 0.015), y - 0.206, 0.04), 2.741, 0.054, 0.009, 0.017, u, Y)
                c.use(trim).panel(INK, (s * (w + 0.014), y - 0.245, 0.04), 2.732, 0.012, 0.008, 0.004, u, Y)
                c.image(livery, (s * (w + 0.016), 0.568, -0.339), 0.664, 0.231, u, Y)
            if self.bus:
                c.use(paint).panel(WHITE, (s * (w + 0.024), 0.885, 0.13), 3.913, 0.091, 0.008, 0.026, u, Y)
                c.use(trim).panel(0x253C5A, (s * (w + 0.034), 0.861, 0.156), 3.93, 0.041, 0.016, 0.02, u, Y)
                c.use(reflective).panel(
                    0xF5AF49, (s * (w + 0.034), 0.791, 0.142), 3.96, 0.028, 0.015, 0.012, u, Y
                )
                c.image(haulier, (s * (w + 0.029), 0.576, 0.267), 1.27, 0.342, u, Y)
        c.finish()

    def rear_lights(self):
        w, l = self.w, self.l
        c = Part("Tailgate, number recess and LED lenses", self.root, trim)
        for s in (-1, 1):
            x = s * (w - 0.28)
            u = Vector((0.996, 0, -0.093 * s))
            if self.truck or self.bus:
                x = s * (w - 0.129)
                y = 0.876 if self.truck else 1.219
                height = 0.51 if self.truck else 0.989
                c.use(trim).panel(BLACK, (x, y, l - 0.061), 0.206, height, 0.087, 0.054)
                c.use(indicator).panel(RED, (x, y, l - 0.011), 0.181, height - 0.033, 0.029, 0.048)
                c.use(tail)
                for side in (-1, 1):
                    c.panel(0xE60B12, (x + side * 0.053, y, l + 0.011), 0.034, height - 0.11, 0.015, 0.015)
                for k in range(4):
                    c.panel(
                        0xED1A13, (x, y + height * (0.13 + 0.057 * k), l + 0.013), 0.116, 0.016, 0.011, 0.007
                    )
                c.use(reflective).panel(0xDED5C1, (x, y, l + 0.013), 0.133, 0.06, 0.021, 0.021)
                c.use(indicator).panel(AMBER, (x, y - 0.081, l + 0.016), 0.136, 0.055, 0.021, 0.017)
            else:
                y = 0.749
                c.use(trim).panel(BLACK, (x, y, l - 0.044), 0.451, 0.193, 0.075, 0.061, u, Y, 4, 0.008)
                c.use(indicator).panel(RED, (x, y, l + 0.001), 0.427, 0.161, 0.029, 0.057, u, Y, 4)
                c.use(tail)
                c.bezel(0xFD2117, (x, y, l + 0.019), 0.391, 0.12, 0.048, 0.021, u, Y, 5)
                for j in range(8):
                    dx = (j - 3.5) * 0.032
                    c.rod(0xDE080D, (x + dx, y + 0.02, l + 0.011), (x + dx, y + 0.02, l + 0.027), 0.009, 7)
                c.use(reflective).panel(
                    0xCEBAA8, (x - s * 0.077, y - 0.018, l + 0.024), 0.132, 0.033, 0.014, 0.011
                )
                c.use(indicator).panel(
                    AMBER, (x + s * 0.094, y - 0.017, l + 0.025), 0.113, 0.036, 0.012, 0.014
                )
                c.use(indicator)
                for k in range(3):
                    c.pipe(
                        0xA61217,
                        [
                            (s * (w - 0.071), y + 0.025 * (k - 1), l - 0.023),
                            (s * (w - 0.044), y + 0.03 * (k - 1), l - 0.081),
                            (s * (w - 0.023), y + 0.028 * (k - 1), l - 0.144),
                            (s * (w - 0.009), y + 0.023 * (k - 1), l - 0.247),
                            (s * (w + 0.003), y + 0.015 * (k - 1), l - 0.337),
                        ],
                        0.017,
                        7,
                    )
                c.use(trim).pipe(
                    BLACK,
                    [
                        (s * (w - 0.24), 0.83, l - 0.069),
                        (s * 0.42, 0.69, l - 0.041),
                        (s * 0.389, 0.575, l - 0.013),
                        (s * 0.326, 0.551, l - 0.012),
                        (0, 0.534, l - 0.011),
                    ],
                    0.006,
                    6,
                )
        height = 0.523 if self.truck else 0.611 if self.bus else 0.584
        c.use(trim).panel(0x353B42, (0, height, l - 0.032), 0.542, 0.228, 0.062, 0.047)
        c.use(metal).panel(CHROME, (0, height + 0.113, l + 0.012), 0.816, 0.034, 0.037, 0.015)
        c.rod(CHROME, (0, height + 0.204, l - 0.069), (0, height + 0.204, l - 0.013), 0.056, 16)
        c.use(trim).rod(INK, (0, height + 0.204, l - 0.013), (0, height + 0.204, l - 0.008), 0.047, 16)
        c.use(metal).text(WHITE, "W", (0, height + 0.204, l - 0.003), 0.042)
        c.text(ALLOY, "R  1  6" if self.taxi else "S  8", (w * 0.61, height + 0.003, l - 0.003), 0.036)
        c.finish()
        self.tag(False, height, l + 0.006)

    def taximeter(self):
        c = Part("Roof meter", self.root, trim)
        h = self.h
        c.panel(BLACK, (0, h + 0.016, 0.059), 0.741, 0.342, 0.074, 0.071, X, -Z)
        c.use(lamp)
        c.pressed(
            0xDAEAAC,
            [
                (h + 0.036, 0.343, -0.092, 0.217, 0.067),
                (h + 0.16, 0.287, -0.061, 0.188, 0.046),
                (h + 0.171, 0.246, -0.038, 0.171, 0.035),
            ],
            3,
        )
        for s in (-1, 1):
            c.image(
                lightbox,
                (0, h + 0.104, 0.062 + s * 0.164),
                0.479,
                0.097,
                s * X,
                Vector((0, 0.973, -0.23 * s)),
            )
        c.use(trim).rod(BLACK, (0.51, h - 0.026, 0.628), (0.56, h + 0.219, 0.771), 0.011, 7, 0.003)
        c.finish()

    def bed(self):
        c = Part("Bed liner, rear gate and steps", self.root, trim)
        w, l = self.w, self.l
        c.box(INK, (0, 0.884, 1.431), (1.686, 0.093, 1.846), 0.031)
        for j in range(13):
            c.box(SLATE, ((j - 6) * 0.118, 0.938, 1.416), (0.065, 0.03, 1.816), 0.011)
        c.use(paint)
        c.panel(self.body, (0, 1.062, 0.518), 1.713, 0.411, 0.077, 0.032)
        c.panel(self.body, (0, 1.042, l - 0.104), 1.69, 0.537, 0.106, 0.037)
        for s in (-1, 1):
            c.use(paint).panel(
                self.body, (s * (w - 0.061), 1.033, 1.443), 1.927, 0.496, 0.118, 0.053, -s * Z, Y, 3, 0.019
            )
            c.use(trim).panel(INK, (s * (w - 0.057), 1.29, 1.442), 1.939, 0.052, 0.134, 0.021, -s * Z, Y)
            c.box(0x2B3038, (s * 0.746, 1.014, 1.532), (0.178, 0.156, 0.728), 0.067)
            for z in (0.711, 2.127):
                c.use(metal).pipe(
                    ALLOY,
                    [
                        (s * 0.807, 1.251, z - 0.04),
                        (s * 0.781, 1.28, z - 0.032),
                        (s * 0.781, 1.28, z + 0.034),
                        (s * 0.807, 1.251, z + 0.044),
                    ],
                    0.007,
                    5,
                )
            c.use(trim).box(INK, (s * 0.657, 1.029, l - 0.04), (0.018, 0.511, 0.03))
            c.use(metal).panel(STEEL, (s * 0.511, 0.392, l - 0.045), 0.52, 0.118, 0.122, 0.043)
        c.use(trim).panel(INK, (0, 1.197, l - 0.026), 0.313, 0.098, 0.067, 0.028)
        c.use(metal).panel(ALLOY, (0, 1.211, l + 0.004), 0.242, 0.035, 0.015, 0.013)
        c.text(ALLOY, "R I V E R", (0, 0.93, l - 0.048), 0.102, width=0.836)
        c.finish()

    def rear_doors(self):
        c = Part("Split rear doors", self.root, paint)
        for s in (-1, 1):
            x = s * 0.367
            c.panel(self.body, (x, 1.392, 2.392), 0.724, 1.294, 0.096, 0.073)
            c.use(trim).panel(INK, (x, 1.577, 2.443), 0.648, 0.699, 0.027, 0.063)
            c.use(glass).panel(GLASS, (x, 1.577, 2.461), 0.601, 0.632, 0.021, 0.054)
            c.use(trim).rod(BLACK, (x + 0.219, 1.222, 2.472), (x - 0.107, 1.453, 2.49), 0.013, 7)
            c.rod(SLATE, (x + 0.111, 1.482, 2.49), (x - 0.213, 1.411, 2.49), 0.009, 6)
            c.use(metal)
            for y in (1.189, 1.893):
                c.box(STEEL, (s * 0.731, y, 2.438), (0.062, 0.074, 0.065), 0.012)
            c.use(paint)
        c.use(trim).panel(INK, (0, 1.09, 2.457), 0.218, 0.059, 0.044, 0.017)
        c.use(metal).box(ALLOY, (-0.03, 1.092, 2.491), (0.136, 0.028, 0.016))
        c.finish()


def car(root, kind):
    c = Body(root, kind)
    c.wheels()
    c.arches()
    c.ends()
    c.nose()
    lo, hi = c.cabin()
    c.doors(lo, hi)
    c.rear_lights()
    if c.taxi:
        c.taximeter()
    elif c.truck:
        c.bed()
    elif c.bus:
        c.rear_doors()
