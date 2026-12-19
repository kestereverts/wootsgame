"""Tailored road leathers, structured race boots, hand contacts and aero helmet."""

from math import cos, sin, tau, pi
from mathutils.bvhtree import BVHTree
from fabrication import (
    Panel,
    group,
    HIP,
    rubber,
    lacquer,
    leather,
    shield,
    carbon,
    metal,
    RED,
    HOT,
    MILK,
    SLATE,
    ALLOY,
    INK,
    CARBON_DEEP,
    LEATHER_INK,
    LEATHER_MID,
    TI_LIGHT,
    Vector,
    X,
    Y,
    Z,
    rotation,
)


def legs(body):
    seat = Panel("Riding trousers", body, leather)
    seat.form(
        LEATHER_INK,
        [
            (0, 0.818, -0.398, 0.132, 0.118),
            (0, 0.858, -0.396, 0.154, 0.130),
            (0, 0.902, -0.398, 0.158, 0.126),
            (0, 0.946, -0.406, 0.148, 0.114),
            (0, 0.978, -0.422, 0.134, 0.104),
        ],
        24,
    )

    for s in (-1, 1):
        boot = Panel("Boot " + ("L" if s < 0 else "R"), body, rubber)
        bx = s * 0.224
        boot.form(
            INK,
            [
                (bx, 0.376, -0.448, 0.046, 0.112),
                (bx, 0.390, -0.446, 0.050, 0.116),
            ],
            18,
        )
        boot.box(INK, (bx, 0.378, -0.348), (0.078, 0.022, 0.054), 0.006)

        boot.use(leather)
        boot.oval_tube(
            LEATHER_INK,
            [
                (bx, 0.406, -0.542),
                (bx, 0.418, -0.492),
                (bx, 0.432, -0.422),
                (bx, 0.426, -0.352),
                (bx, 0.414, -0.326),
            ],
            [(0.036, 0.024), (0.048, 0.034), (0.051, 0.044), (0.046, 0.040), (0.036, 0.028)],
            16,
            guide=X,
        )

        p0 = (bx, 0.422, -0.382)
        p1 = (bx, 0.464, -0.420)
        p2 = (bx, 0.494, -0.452)
        p3 = (bx, 0.514, -0.474)
        p4 = (bx, 0.528, -0.490)
        p5 = (bx, 0.546, -0.510)
        boot.oval_tube(
            LEATHER_INK,
            [p0, p1, p2],
            [(0.049, 0.056), (0.055, 0.062), (0.058, 0.065)],
            18,
            guide=X,
        )
        boot.oval_tube(RED, [p2, p3], [(0.0595, 0.066), (0.061, 0.0675)], 18, guide=X)
        boot.oval_tube(MILK, [p3, p4], [(0.0615, 0.068), (0.0625, 0.069)], 18, guide=X)
        boot.oval_tube(LEATHER_INK, [p4, p5], [(0.063, 0.0695), (0.064, 0.070)], 18, guide=X)

        boot.use(carbon)
        for i in range(3):
            boot.strip(0x434855, [
                (bx + dx, 0.411 + 0.013 * i, -0.306 - 0.007 * i - abs(dx) * 0.22)
                for dx in (-0.037, 0, 0.037)
            ], 0.006, (0, 0.36, 0.93), thickness=0.002)
        boot.oval_tube(
            CARBON_DEEP,
            [(bx, 0.398, -0.336), (bx, 0.428, -0.344), (bx, 0.462, -0.372)],
            [(0.047, 0.028), (0.049, 0.032), (0.046, 0.024)],
            14,
            guide=X,
        )
        boot.pipe(
            CARBON_DEEP,
            [
                (s * 0.264, 0.402, -0.352),
                (s * 0.274, 0.444, -0.386),
                (s * 0.280, 0.504, -0.448),
            ],
            0.0085,
            8,
        )
        shin_guard = []
        for i in range(5):
            t = i / 4
            yg = 0.445 + t * 0.098
            zg = -0.465 - t * 0.090
            shin_guard.append(
                [
                    (bx - 0.032, yg, zg + 0.012),
                    (bx, yg, zg - 0.007),
                    (bx + 0.032, yg, zg + 0.012),
                ]
            )
        boot.shell_patch(CARBON_DEEP, shin_guard, thickness=0.006, out=(0, 0.65, -0.76))

        boot.use(metal)
        boot.rod(ALLOY, (s * 0.270, 0.444, -0.386), (s * 0.280, 0.444, -0.386), 0.013, 12)
        boot.bolt((s * 0.279, 0.444, -0.386), s, 0.005)
        boot.box(ALLOY, (s * 0.282, 0.514, -0.474), (0.008, 0.014, 0.028), 0.002)
        boot.box(TI_LIGHT, (s * 0.260, 0.396, -0.506), (0.012, 0.020, 0.042), 0.004)
        boot.finish()

        thigh_pts = [
            (s * 0.072, 0.892, -0.398),
            (s * 0.128, 0.864, -0.468),
            (s * 0.170, 0.816, -0.560),
            (s * 0.198, 0.742, -0.674),
            (s * 0.214, 0.678, -0.774),
        ]
        thigh_rad = [(0.068, 0.076), (0.090, 0.094), (0.094, 0.098), (0.082, 0.086), (0.072, 0.075)]
        seat.oval_tube(LEATHER_INK, thigh_pts, thigh_rad, 20, guide=X)

        calf_pts = [
            (bx, 0.492, -0.452),
            (bx, 0.538, -0.512),
            (s * 0.218, 0.592, -0.596),
            (s * 0.220, 0.642, -0.706),
            (s * 0.215, 0.676, -0.778),
        ]
        seat.oval_tube(
            LEATHER_MID,
            calf_pts,
            [(0.052, 0.055), (0.058, 0.062), (0.071, 0.077), (0.068, 0.072), (0.066, 0.068)],
            18,
            guide=X,
        )

        for k in range(3):
            f = 0.65 + k * 0.075
            p_rib = Vector(thigh_pts[2]).lerp(Vector(thigh_pts[4]), f)
            seat.rod(
                INK,
                p_rib + Vector((s * 0.032, 0.034, -0.026)),
                p_rib + Vector((-s * 0.020, 0.048, -0.036)),
                0.011,
                10,
            )

        seat.ball(LEATHER_INK, (s * 0.216, 0.676, -0.778), (0.072, 0.075, 0.080), 18)
        seat.ball(RED, (s * 0.244, 0.674, -0.786), (0.050, 0.060, 0.068), 16)
        seat.use(carbon)
        seat.ball(SLATE, (s * 0.278, 0.668, -0.790), (0.024, 0.044, 0.056), 14)
        seat.use(leather)

        red_path = []
        milk_path = []
        for idx in range(1, 5):
            px, py, pz = thigh_pts[idx]
            rx, _ = thigh_rad[idx]
            red_path.append((px + s * (rx + 0.002), py + 0.012, pz))
            milk_path.append((px + s * (rx + 0.003), py - 0.002, pz - 0.004))
        seat.strip(RED, red_path, 0.016, (s * 0.96, 0.22, -0.14), offset=0.001, thickness=0.002)
        seat.strip(MILK, milk_path, 0.0065, (s * 0.96, 0.18, -0.14), offset=0.0018, thickness=0.0014)

    seat.finish()


def waistband(suit):
    # The upper row is sewn to the kidney panel. Leave the bound lower edge and tabs free.
    rows = []
    for y, z, w, d in [
        (0.984, -0.456, 0.156, 0.132), (0.969, -0.445, 0.161, 0.139),
        (0.945, -0.429, 0.161, 0.139), (0.925, -0.412, 0.165, 0.138),
        (0.911, -0.402, 0.161, 0.131),
    ]:
        rows.append([(w * sin(a), y - 0.009 * cos(a), z + d * cos(a))
                     for a in ((i - 8) * 0.203 for i in range(17))])
    suit.shell_patch(0x2F3342, rows, 0.006, Z)
    suit.pipe(INK, rows[-1], 0.0045, 6)
    for s in (-1, 1):
        path = [
            (s * 0.164, 0.947, -0.408), (s * 0.159, 0.946, -0.365),
            (s * 0.139, 0.942, -0.331), (s * 0.107, 0.940, -0.305),
            (s * 0.090, 0.937, -0.287),
        ]
        suit.strip(0x471323, path, 0.034, (s * 0.56, 0.14, 0.8), thickness=0.004)
        suit.strip(RED, path, 0.022, (s * 0.56, 0.14, 0.8), offset=0.003)
        suit.use(metal)
        suit.fastener(path[3], (s * 0.65, 0.12, 0.75), 0.006, 0.005)
        suit.use(leather)
        suit.pipe(0x707786, [(s * 0.068, 1.091, -0.422), (s * 0.101, 1.154, -0.459),
                             (s * 0.114, 1.244, -0.532), (s * 0.099, 1.313, -0.597),
                             (s * 0.056, 1.359, -0.689)], 0.0034, 6)


def chevron(suit, back, side, color, route):
    # Project both edges onto the stitched jacket and hump, including the step at the armour.
    grid = []
    for x, y in route:
        row = []
        for dy in (-0.007, 0.007):
            hit = back.ray_cast((side * x, y + dy, 0), -Z)[0]
            if hit is None:
                raise ValueError("Chevron extends past the shoulder")
            row.append(hit + Z * 0.003)
        grid.append(row)
    suit.shell_patch(color, grid, thickness=0.002, out=Z)


def jacket(person):
    suit = Panel("Storm jacket", person, leather)

    suit.form(
        LEATHER_MID,
        [
            (0, 0.908, -0.402, 0.142, 0.112),
            (0, 0.968, -0.452, 0.152, 0.124),
            (0, 1.032, -0.502, 0.154, 0.132),
            (0, 1.102, -0.562, 0.166, 0.142),
            (0, 1.178, -0.632, 0.188, 0.150),
            (0, 1.248, -0.694, 0.198, 0.154),
            (0, 1.306, -0.736, 0.182, 0.136),
            (0, 1.356, -0.786, 0.126, 0.094),
            (0, 1.384, -0.822, 0.078, 0.066),
        ],
        26,
    )

    suit.form(
        LEATHER_INK,
        [
            (0, 0.912, -0.404, 0.152, 0.120),
            (0, 0.946, -0.428, 0.156, 0.128),
            (0, 0.996, -0.470, 0.156, 0.134),
        ],
        24,
    )

    waistband(suit)
    for k in range(6):
        yf = 0.970 + k * 0.018
        zf = -0.302 - k * 0.018
        suit.oval_tube(
            INK,
            [
                (-0.108, yf, zf - 0.04),
                (-0.057, yf, zf - 0.007),
                (0, yf, zf),
                (0.057, yf, zf - 0.007),
                (0.108, yf, zf - 0.04),
            ],
            [(0.006, 0.005), (0.007, 0.005), (0.008, 0.006), (0.007, 0.005), (0.006, 0.005)],
            7,
            guide=Y,
        )

    suit.form(
        RED,
        [
            (0, 1.228, -0.668, 0.188, 0.150),
            (0, 1.292, -0.718, 0.204, 0.154),
            (0, 1.338, -0.752, 0.166, 0.132),
            (0, 1.366, -0.784, 0.120, 0.096),
        ],
        28,
    )

    suit.tube(
        INK,
        [
            (0, 1.348, -0.794),
            (0, 1.404, -0.858),
            (0, 1.462, -0.888),
        ],
        [0.084, 0.076, 0.068],
        18,
    )

    hump_rows = [
        (1.078, -0.448, 0.072, 0.036),
        (1.148, -0.494, 0.104, 0.064),
        (1.242, -0.556, 0.114, 0.084),
        (1.318, -0.642, 0.100, 0.090),
        (1.364, -0.730, 0.068, 0.048),
    ]
    hump_rings = []
    for yh, zh, wh, dh in hump_rows:
        ring = []
        for i in range(24):
            a = tau * i / 24
            ca, sa = cos(a), sin(a)
            sx = abs(ca) ** 0.64 * (1 if ca >= 0 else -1)
            sz = abs(sa) ** 0.64 * (1 if sa >= 0 else -1)
            ring.append((wh * sx, yh, zh - dh * sz))
        hump_rings.append(ring)
    suit.stack(CARBON_DEEP, hump_rings)
    back = BVHTree.FromPolygons(
        [Vector((x, z, -y)) + suit.pivot for x, y, z in suit.points], suit.faces
    )

    p_bot = Vector((0, 1.148, -0.430))
    p_top = Vector((0, 1.318, -0.552))
    v_back = (p_top - p_bot).normalized()
    n_back = X.cross(v_back).normalized()
    p_woot = Vector((0, 1.244, -0.470)) + n_back * 0.008
    suit.text(MILK, "woot", p_woot, 0.037, X, v_back, width=0.124)

    for s in (-1, 1):
        inside = [
            (s * 0.112, 0.953, -0.341),
            (s * 0.119, 1.036, -0.411),
            (s * 0.116, 1.105, -0.453),
            (s * 0.138, 1.168, -0.516),
            (s * 0.166, 1.249, -0.59),
            (s * 0.159, 1.31, -0.643),
        ]
        suit.pipe(0x444450, inside, 0.0031, 6)
        suit.use(carbon)
        suit.shell_patch(
            0x222C38,
            [
                [(s * 0.151, 0.968, -0.414), (s * 0.121, 0.963, -0.35)],
                [(s * 0.155, 1.036, -0.466), (s * 0.124, 1.035, -0.412)],
                [(s * 0.17, 1.12, -0.537), (s * 0.125, 1.109, -0.453)],
                [(s * 0.19, 1.222, -0.612), (s * 0.158, 1.207, -0.556)],
            ],
            0.003,
            (s, 0, 0.52),
        )
        suit.use(leather)
        suit.pipe(
            0x504750,
            [
                (s * 0.148, 0.929, -0.39),
                (s * 0.122, 0.925, -0.339),
                (s * 0.076, 0.922, -0.305),
                (0, 0.922, -0.286),
            ],
            0.003,
            5,
        )
        for k in range(3):
            p = Vector(inside[k])
            q = Vector(inside[k + 1])
            for i in range(7):
                a = p.lerp(q, (i + 0.17) / 7)
                b = p.lerp(q, (i + 0.65) / 7)
                suit.rod(
                    0xC89E89,
                    a + Vector((s * 0.002, 0.002, 0.001)),
                    b + Vector((s * 0.002, 0.002, 0.001)),
                    0.0011,
                    4,
                )
        chevron(suit, back, s, MILK, [
            (0.014, 1.132), (0.049, 1.168), (0.068, 1.188), (0.084, 1.197),
            (0.097, 1.204), (0.103, 1.207), (0.108, 1.210), (0.112, 1.212),
            (0.124, 1.218), (0.134, 1.224), (0.160, 1.230), (0.177, 1.235), (0.187, 1.238),
        ])
        chevron(suit, back, s, HOT, [
            (0.018, 1.103), (0.061, 1.142), (0.078, 1.158), (0.088, 1.164),
            (0.099, 1.171), (0.104, 1.174), (0.109, 1.177), (0.117, 1.182), (0.151, 1.202),
        ])

        seam_side = [
            (s * 0.128, 1.018, -0.412),
            (s * 0.142, 1.092, -0.478),
            (s * 0.162, 1.158, -0.548),
        ]
        suit.strip(SLATE, seam_side, 0.006, (s * 0.75, 0.22, 0.62), offset=0.002, thickness=0.0014)

        sleeve = Panel("Sleeve " + ("L" if s < 0 else "R"), person, leather)
        sh0 = (s * 0.162, 1.280, -0.728)
        sh1 = (s * 0.214, 1.246, -0.746)
        sh2 = (s * 0.244, 1.192, -0.768)
        sh3 = (s * 0.276, 1.106, -0.806)
        sh4 = (s * 0.298, 1.016, -0.864)
        sleeve.oval_tube(RED, [sh0, sh1, sh2], [(0.072, 0.076), (0.070, 0.074), (0.066, 0.070)], 18, guide=X)
        sleeve.oval_tube(
            LEATHER_MID,
            [sh2, sh3, sh4],
            [(0.065, 0.069), (0.060, 0.064), (0.055, 0.058)],
            18,
            guide=X,
        )

        sleeve.use(carbon)
        sh_slider = []
        for i in range(6):
            u = i / 5 - 0.5
            az = u * 1.18
            row = []
            for j in range(6):
                v = j / 5 - 0.5
                ay = v * 1.10
                rx = 0.079 * cos(az) * cos(ay)
                ry = 0.056 * sin(ay)
                rz = 0.060 * sin(az) * cos(ay)
                row.append((s * (0.216 + rx), 1.244 + ry, -0.746 + rz))
            sh_slider.append(row)
        sleeve.shell_patch(CARBON_DEEP, sh_slider, thickness=0.006, out=(s, 0.18, 0))
        sleeve.use(metal)
        sleeve.fastener((s * 0.296, 1.244, -0.746), (s, 0.15, 0), 0.0046)
        sleeve.use(carbon)
        sleeve.ball(CARBON_DEEP, (s * 0.304, 1.008, -0.858), (0.052, 0.054, 0.060), 14)
        sleeve.use(leather)

        for i in range(4):
            y = 1.170 - i * 0.021
            x = 0.251 + i * 0.008
            z = -0.710 - i * 0.010
            sleeve.oval_tube(
                0x34394B, [(s * (x + dx), y + dy, z + dz)
                           for dx, dy, dz in [(-0.049, 0.013, -0.019), (-0.021, 0, -0.004),
                                               (0.014, -0.007, -0.003), (0.05, 0, -0.031)]],
                [0.002, 0.0065, 0.005, 0.002], 5, guide=Y,
            )
        sleeve.strip(RED, [
            (s * 0.260, 1.214, -0.69), (s * 0.292, 1.174, -0.726),
            (s * 0.330, 1.108, -0.776), (s * 0.345, 1.055, -0.816),
        ], 0.012, (s * 0.84, 0.05, 0.54), thickness=0.002)
        sleeve.strip(
            MILK,
            [
                (s * 0.240, 1.224, -0.710),
                (s * 0.278, 1.212, -0.738),
                (s * 0.272, 1.202, -0.780),
            ],
            0.009,
            (s * 0.90, 0.10, 0.20),
            offset=0.005,
            thickness=0.0018,
        )

        fore_a = (s * 0.298, 1.014, -0.864)
        fore_b = (s * 0.298, 0.992, -0.922)
        fore_c = (s * 0.296, 0.972, -0.972)
        fore_d = (s * 0.295, 0.950, -1.032)
        fore_e = (s * 0.296, 0.934, -1.084)
        sleeve.oval_tube(RED, [fore_a, fore_b], [(0.057, 0.059), (0.058, 0.060)], 16, guide=X)
        sleeve.oval_tube(MILK, [fore_b, fore_c], [(0.0585, 0.0605), (0.055, 0.056)], 16, guide=X)
        sleeve.oval_tube(
            LEATHER_INK,
            [fore_c, fore_d, fore_e],
            [(0.054, 0.055), (0.047, 0.048), (0.041, 0.041)],
            16,
            guide=X,
        )

        for j in range(3):
            y = 1.054 + j * 0.012
            z = -0.844 + j * 0.007
            sleeve.pipe(
                0x161C29,
                [
                    (s * 0.246, y + 0.009, z),
                    (s * 0.273, y + 0.002, z + 0.043),
                    (s * 0.307, y, z + 0.046),
                    (s * 0.334, y, z + 0.028),
                ],
                0.004,
                5,
            )
        sleeve.finish()
        glove = Panel("Glove " + ("L" if s < 0 else "R"), person, leather)
        glove.oval_tube(
            LEATHER_INK,
            [(s * 0.296, 0.946, -1.044), (s * 0.298, 0.934, -1.086), (s * 0.299, 0.928, -1.124)],
            [(0.046, 0.044), (0.043, 0.036), (0.046, 0.028)],
            14,
            guide=X,
        )
        glove.use(carbon)
        glove.box(CARBON_DEEP, (s * 0.299, 0.948, -1.124), (0.076, 0.018, 0.026), 0.007)
        glove.use(leather)
        glove.box(RED, (s * 0.299, 0.950, -1.102), (0.068, 0.012, 0.018), 0.005)
        glove.pipe(
            LEATHER_INK,
            [
                (s * 0.258, 0.930, -1.106),
                (s * 0.242, 0.908, -1.120),
                (s * 0.252, 0.892, -1.132),
            ],
            0.010,
            8,
        )
        for i in range(4):
            fx = s * (0.264 + i * 0.022)
            fz = -1.142 + i * 0.009
            if i < 2:
                glove.pipe(
                    LEATHER_INK,
                    [
                        (fx, 0.942, fz + 0.012),
                        (fx, 0.932, fz - 0.022),
                        (fx, 0.916, fz - 0.046),
                        (fx, 0.902, fz - 0.042),
                    ],
                    0.0095,
                    8,
                )
            else:
                glove.pipe(
                    LEATHER_INK,
                    [
                        (fx, 0.940, fz + 0.012),
                        (fx, 0.928, fz - 0.018),
                        (fx, 0.900, fz - 0.022),
                        (fx, 0.888, fz - 0.004),
                    ],
                    0.0095,
                    8,
                )
        glove.finish()

    suit.finish()


def helmet(person):
    head = group("Head", person, (0, 1.399, -0.858), "06 · Helmet")
    lid = Panel("Helmet", head, lacquer)
    visor = Panel("Iridium visor", head, shield, (0, 1.498, -0.910))

    shell_rows = [
        (1.366, -0.946, 0.104, 0.154),
        (1.394, -0.942, 0.129, 0.174),
        (1.448, -0.926, 0.142, 0.178),
        (1.512, -0.912, 0.145, 0.175),
        (1.572, -0.899, 0.133, 0.156),
        (1.618, -0.890, 0.104, 0.120),
        (1.648, -0.892, 0.062, 0.076),
        (1.658, -0.894, 0.018, 0.024),
    ]
    lid.form(MILK, [(0, y, z, w, d) for y, z, w, d in shell_rows], 36)

    def shell_row_at(y_q):
        for a, b in zip(shell_rows, shell_rows[1:]):
            if a[0] <= y_q <= b[0]:
                t = (y_q - a[0]) / max(1e-6, b[0] - a[0])
                return tuple(a[k] + (b[k] - a[k]) * t for k in range(4))
        return shell_rows[0] if y_q < shell_rows[0][0] else shell_rows[-1]

    def shell_pt(y_q, phi, extra=0.0):
        y, zc, w, d = shell_row_at(y_q)
        return ((w + extra) * sin(phi), y, zc - (d + extra) * cos(phi))

    lid.use(leather)
    lid.form(
        INK,
        [
            (0, 1.352, -0.938, 0.098, 0.138),
            (0, 1.370, -0.942, 0.120, 0.162),
        ],
        26,
    )
    lid.use(lacquer)

    def wrap(p, color, rows, sweep, n_steps=18):
        p.sheet(
            color,
            [
                [
                    (x * sin(a * sweep / n_steps), y, z - d * cos(a * sweep / n_steps))
                    for a in range(-n_steps, n_steps + 1)
                ]
                for y, z, x, d in rows
            ],
            -Z,
        )

    wrap(
        lid,
        INK,
        [
            (1.430, -0.956, 0.143, 0.160),
            (1.440, -0.953, 0.146, 0.167),
        ],
        1.76,
    )
    wrap(
        visor,
        0x225678,
        [
            (1.438, -0.955, 0.146, 0.165),
            (1.466, -0.946, 0.150, 0.178),
            (1.522, -0.927, 0.153, 0.186),
            (1.550, -0.912, 0.150, 0.176),
        ],
        1.72,
    )
    wrap(
        lid,
        INK,
        [
            (1.545, -0.915, 0.153, 0.184),
            (1.562, -0.909, 0.152, 0.176),
        ],
        1.78,
    )

    wrap(
        lid,
        RED,
        [
            (1.372, -0.945, 0.124, 0.174),
            (1.402, -0.938, 0.137, 0.180),
            (1.430, -0.934, 0.143, 0.185),
        ],
        pi,
        22,
    )

    spoiler_grid = []
    for i in range(6):
        t = i / 5
        y_sp = 1.502 + t * 0.088
        flare = 0.022 * sin(t * pi) ** 0.7
        half_ang = 0.52 - t * 0.14
        row = []
        for j in range(9):
            u = j / 8
            phi = pi + (u * 2 - 1) * half_ang
            edge_fade = sin(u * pi) ** 0.65
            x_p, y_p, z_p = shell_pt(y_sp, phi, extra=0.002 + flare * edge_fade)
            row.append((x_p, y_p, z_p + flare * 0.35 * edge_fade))
        spoiler_grid.append(row)
    lid.shell_patch(RED, spoiler_grid, thickness=0.0055, out=(0, 0.35, 0.94))
    lid.use(carbon)
    for s in (-1, 1):
        outlet = [
            (s * 0.011, 1.519, -0.711), (s * 0.043, 1.518, -0.729),
            (s * 0.084, 1.527, -0.758), (s * 0.116, 1.545, -0.803),
        ]
        lid.oval_tube(INK, outlet, [(0.007, 0.005), (0.012, 0.010), (0.010, 0.009), (0.003, 0.002)],
                      7, guide=Y)
        lid.strip(0x4F5360, [(x, y + 0.006, z + 0.007) for x, y, z in outlet],
                  0.0055, (s * 0.42, 0.26, 0.87))
        lid.strip(INK, [shell_pt(y, s * a, 0.0027) for y, a in
                        [(1.438, 1.8), (1.439, 2.24), (1.44, 2.7), (1.44, pi)]],
                  0.008, (s * 0.65, 0.04, 0.76))
    lid.use(lacquer)

    for s in (-1, 1):
        stripe_grid = []
        stripe_spec = [
            (1.564, 0.42, 0.56),
            (1.592, 0.40, 0.55),
            (1.618, 0.38, 0.56),
            (1.638, 0.46, 0.72),
            (1.646, 0.95, 1.32),
            (1.638, 2.28, 2.62),
            (1.616, 2.68, 2.86),
            (1.586, 2.78, 2.94),
            (1.546, 2.82, 2.97),
        ]
        for y_st, phi_a, phi_b in stripe_spec:
            stripe_grid.append(
                [shell_pt(y_st, s * (phi_a + (phi_b - phi_a) * (k / 4)), extra=0.0032) for k in range(5)]
            )
        lid.shell_patch(RED, stripe_grid, thickness=0.0018, out=(s * 0.3, 0.9, 0.1))

        cheek_grid = []
        for y_ck, phi_a, phi_b in [
            (1.434, 1.84, 2.28),
            (1.454, 1.76, 2.34),
            (1.474, 1.74, 2.42),
            (1.496, 1.80, 2.46),
            (1.522, 1.96, 2.44),
        ]:
            cheek_grid.append(
                [shell_pt(y_ck, s * (phi_a + (phi_b - phi_a) * (k / 6)), extra=0.0032) for k in range(7)]
            )
        lid.shell_patch(HOT, cheek_grid, thickness=0.0018, out=(s * 0.85, 0.1, 0.5))

        lid.use(carbon)
        lid.rod(CARBON_DEEP, (s * 0.132, 1.498, -0.910), (s * 0.151, 1.498, -0.910), 0.027, 18)
        lid.use(metal)
        lid.ring_band(ALLOY, (s * 0.149, 1.498, -0.910), (s * 0.155, 1.498, -0.910), 0.020, 0.012, 14)
        lid.rod(INK, (s * 0.151, 1.498, -0.910), (s * 0.156, 1.498, -0.910), 0.011, 10)
        lid.rod(SLATE, (s * 0.112, 1.514, -1.036), (s * 0.118, 1.514, -1.044), 0.0045, 8)
        lid.use(carbon)
        lid.box(CARBON_DEEP, (s * 0.044, 1.622, -0.976), (0.022, 0.009, 0.042), 0.004, rotation(0.32, "X"))
        lid.use(lacquer)

    lid.use(carbon)
    lid.panel(CARBON_DEEP, (0, 1.470, -0.742), 0.132, 0.042, 0.018, 0.011, lip=0.003)
    lid.text(MILK, "404", (0, 1.470, -0.731), 0.025, width=0.070)
    lid.use(metal)
    for s in (-1, 1):
        lid.fastener((s * 0.054, 1.47, -0.733), Z, 0.004)
    lid.use(carbon)
    lid.box(CARBON_DEEP, (0, 1.404, -1.116), (0.070, 0.028, 0.016), 0.005)
    lid.box(SLATE, (0, 1.404, -1.124), (0.048, 0.008, 0.004), 0.001)

    visor.finish()
    lid.finish()
    return head


def rider(body):
    legs(body)
    person = group("Rider", body, HIP, "05 · Riding gear")
    jacket(person)
    return person, helmet(person)
