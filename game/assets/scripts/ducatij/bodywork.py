"""Sculpted fuel cell, layered aero fairing, twin gull tail lamps and ram-air nose."""

from math import cos, sin, pi, tau
from badge import wordmark
from fabrication import (
    Panel,
    lacquer,
    carbon,
    glass,
    metal,
    led,
    stop,
    rubber,
    shield,
    RED,
    HOT,
    DARK_RED,
    MILK,
    INK,
    SLATE,
    ALLOY,
    CHROME,
    TITANIUM,
    AQUA,
    CARBON_DEEP,
    AMBER,
    Vector,
    X,
    Y,
    rotation,
)


def tail(body):
    sub = Panel("Monoposto", body, carbon)
    skin = Panel("Tail fairing", body, lacquer)
    light = Panel("Afterburners", body, led, (0, 0.884, 0.227))

    sub.shell(CARBON_DEEP, [
        (-0.68, 0.692, 0.072, 0.036),
        (-0.46, 0.712, 0.134, 0.064),
        (-0.29, 0.775, 0.126, 0.052),
        (-0.04, 0.848, 0.124, 0.056),
        (0.105, 0.883, 0.144, 0.065),
        (0.179, 0.912, 0.152, 0.055),
    ], 16, 0.67)
    sub.use(rubber)
    sub.shell(0x282733, [
        (-0.645, 0.804, 0.074, 0.022),
        (-0.565, 0.794, 0.106, 0.030),
        (-0.425, 0.795, 0.140, 0.030),
        (-0.305, 0.816, 0.142, 0.031),
        (-0.205, 0.870, 0.126, 0.034),
        (-0.155, 0.900, 0.106, 0.020),
    ], 22, 0.8)
    sub.use(carbon)
    skin.shell(RED, [
        (-0.34, 0.808, 0.120, 0.026),
        (-0.21, 0.848, 0.132, 0.042),
        (-0.145, 0.915, 0.116, 0.034),
        (-0.06, 0.952, 0.097, 0.058),
        (0.043, 0.971, 0.084, 0.061),
        (0.128, 0.966, 0.110, 0.052),
        (0.181, 0.964, 0.164, 0.040),
        (0.199, 0.971, 0.148, 0.026),
    ], 20, 0.58)

    # The reveal leans back towards the saddle so the lettering faces a chase camera.
    up = Vector((0, cos(0.35), -sin(0.35)))
    normal = X.cross(up)
    centre = Vector((0, 0.954, 0.218))
    mould = [
        (0.123, 0.047), (0.153, 0.045), (0.171, 0.022), (0.177, -0.003),
        (0.168, -0.043), (0.116, -0.080), (0.054, -0.093), (0.009, -0.095),
    ]
    outline = [(-x, y) for x, y in mould] + list(reversed(mould))
    sub.stack(INK, [
        [centre + X * (x * w) + up * (y * h) + normal * d for x, y in outline]
        for w, h, d in ((0.89, 0.86, -0.074), (1, 1, -0.016), (0.98, 0.96, -0.005), (0.948, 0.91, 0))
    ])
    wordmark(body, centre + up * 0.001 - X * 0.002, up)

    for s in (-1, 1):
        sub.use(metal)
        sub.fastener(centre + X * (0.149 * s) + up * 0.007, normal, 0.0048)
        sub.use(carbon)
        wing = []
        for z, low, high, inner, outer in [
            (-0.372, 0.774, 0.823, 0.117, 0.146),
            (-0.238, 0.790, 0.875, 0.114, 0.154),
            (-0.116, 0.826, 0.928, 0.106, 0.174),
            (0.007, 0.857, 0.969, 0.105, 0.181),
            (0.115, 0.885, 1.000, 0.114, 0.191),
            (0.164, 0.913, 1.004, 0.131, 0.189),
            (0.204, 0.943, 0.991, 0.151, 0.178),
        ]:
            height = high - low
            wing.append([
                (s * inner, low, z), (s * (outer - 0.013), low + height * 0.21, z),
                (s * outer, high - height * 0.27, z), (s * (outer - 0.002), high - 0.009, z),
                (s * (outer - 0.014), high, z), (s * inner, high - 0.007, z),
            ])
        skin.shell_patch(RED, wing, thickness=0.008, out=(s, 0.35, 0))
        skin.strip(MILK, [row[3] for row in wing[1:]], 0.0085, (s * 0.79, 0.60, 0.12), offset=0.0016)
        sub.sheet(INK, [
            [(s * 0.072, 0.931, -0.12), (s * 0.136, 0.899, -0.12)],
            [(s * 0.066, 0.959, 0.012), (s * 0.152, 0.938, 0.012)],
            [(s * 0.090, 0.980, 0.145), (s * 0.153, 0.971, 0.145)],
        ], Y)
        for i in range(3):
            z = -0.031 + i * 0.041
            y = 0.943 + i * 0.008
            sub.sheet(SLATE, [
                [(s * 0.078, y, z), (s * 0.118, y - 0.005, z + 0.026)],
                [(s * 0.078, y + 0.015, z + 0.006), (s * 0.118, y + 0.014, z + 0.032)],
            ], (0, 1, 1))
        skin.use(metal)
        skin.fastener((s * 0.153, 0.846, -0.247), (s, 0.16, 0), 0.0054)
        skin.fastener((s * 0.181, 0.941, 0.003), (s, 0.18, 0), 0.0045)
        skin.use(lacquer)
        u = Vector((-s * 0.105, -0.281, -0.955)).normalized() * s
        skin.text(MILK, "404 R", (s * 0.180, 0.887, -0.120), 0.019, u, Y, width=0.080)

        def lens(x, y, depth):
            return centre + X * (s * x) + up * y + normal * depth

        path = [
            (0.013, -0.059, 0.004), (0.066, -0.055, 0.006), (0.115, -0.054, 0.005),
            (0.148, -0.038, 0.005), (0.164, -0.009, 0.003),
            (0.180, 0.008, -0.025), (0.187, -0.006, -0.079), (0.185, -0.026, -0.128),
        ]
        rail = [lens(*p) for p in path]
        faces = [normal] * 4 + [(normal + s * X).normalized()] + [s * X] * 3
        sub.oval_tube(INK, [p - n * 0.006 for p, n in zip(rail, faces)], [(0.017, 0.016)] * len(rail),
                      8, guide=up)
        sub.use(lacquer)
        sub.oval_tube(0x7B001E, rail, [(0.013, 0.012)] * len(rail), 8, guide=up)
        sub.use(carbon)
        light.use(led)
        light.oval_tube(
            0xFF2533,
            [p + n * 0.011 for p, n in zip(rail, faces)],
            [0.0045, 0.0074, 0.0074, 0.0074, 0.0074, 0.006, 0.005, 0.002], 7, guide=up,
        )
        light.use(stop)
        for i in range(6):
            a = 0.017 + i * 0.018
            b = a + 0.015
            y = -0.083 + 0.017 * (i / 5) ** 2
            light.sheet(0xFF1923, [
                [lens(a, y, 0.003), lens(b, y + 0.003, 0.003)],
                [lens(a + 0.004, y + 0.011, 0.005), lens(b + 0.003, y + 0.013, 0.005)],
            ], normal)
        light.use(led)
        sub.pipe(CARBON_DEEP, [(s * 0.025, 0.832, 0.158), (s * 0.118, 0.816, 0.166),
                               (s * 0.169, 0.822, 0.17)], 0.006, 6)
        sub.panel(INK, (s * 0.177, 0.822, 0.172), 0.06, 0.019, 0.025, 0.008, steps=2)
        light.panel(AMBER, (s * 0.178, 0.822, 0.185), 0.043, 0.007, 0.003, 0.003, steps=1)

    sub.use(metal)
    for s in (-1, 1):
        sub.blade(TITANIUM, s, [
            (0.043, 0.866, 0.05), (0.045, 0.853, 0.135), (0.044, 0.811, 0.199),
            (0.045, 0.758, 0.189), (0.044, 0.784, 0.157),
        ], 0.005)
        sub.bolt((s * 0.044, 0.824, 0.157), s, 0.006)
    sub.use(carbon)
    sub.panel(INK, (0, 0.819, 0.201), 0.076, 0.017, 0.030, 0.006, steps=1)
    light.box(MILK, (0, 0.811, 0.207), (0.043, 0.003, 0.010))
    tilt = 0.24
    v_pl = Vector((0, cos(tilt), -sin(tilt)))
    n_pl = X.cross(v_pl)
    p_pl = Vector((0, 0.760, 0.204))
    sub.panel(INK, p_pl, 0.182, 0.104, 0.011, 0.008, X, v_pl, steps=2, lip=0.002)
    sub.bezel(SLATE, p_pl + n_pl * 0.0056, 0.177, 0.099, 0.007, 0.005, X, v_pl, 2, 0.002)
    sub.use(lacquer)
    sub.panel(0xE2E4DE, p_pl + n_pl * 0.0065, 0.168, 0.092, 0.0025, 0.005, X, v_pl, steps=2)
    sub.text(INK, "B K K", p_pl + n_pl * 0.0111 + v_pl * 0.026, 0.017, X, v_pl)
    sub.text(INK, "404", p_pl + n_pl * 0.0111 - v_pl * 0.012, 0.036, X, v_pl, width=0.102)
    sub.use(metal)
    for sx in (-0.066, 0.066):
        sub.fastener(p_pl + n_pl * 0.0082 + X * sx + v_pl * 0.034, n_pl, 0.0045)
    sub.finish()
    skin.finish()
    light.finish()


def tank(body):
    skin = Panel("Fuel cell", body, lacquer)

    stations = [
        (-1.148, 0.888, 0.088, 0.044, 0.000, 0.002),
        (-1.072, 0.916, 0.166, 0.086, 0.004, 0.006),
        (-0.985, 0.928, 0.206, 0.108, 0.012, 0.010),
        (-0.885, 0.928, 0.212, 0.112, 0.022, 0.012),
        (-0.785, 0.914, 0.194, 0.104, 0.024, 0.010),
        (-0.688, 0.888, 0.152, 0.082, 0.018, 0.007),
        (-0.592, 0.834, 0.102, 0.048, 0.008, 0.003),
        (-0.528, 0.808, 0.078, 0.028, 0.000, 0.000),
    ]
    n_ring = 28
    rings = []
    for z, yc, w, h, indent, spine in stations:
        ring = []
        for i in range(n_ring):
            a = tau * i / n_ring
            ca, sa = cos(a), sin(a)
            sx = abs(ca) ** 0.84 * (1 if ca >= 0 else -1)
            sy = abs(sa) ** 0.86 * (1 if sa >= 0 else -1)
            knee_scoop = indent * max(0.0, -sa * 0.65 + 0.55) * (abs(ca) ** 1.6) if sa < 0.25 else 0.0
            crest = spine * (max(0.0, sa) ** 5)
            x = sx * max(0.02, w - knee_scoop)
            y = yc + sy * h + crest
            ring.append((x, y, z))
        rings.append(ring)
    skin.stack(RED, rings)

    skin.shell(
        0x9E1428,
        [
            (-1.135, 0.838, 0.124, 0.036),
            (-1.015, 0.858, 0.172, 0.086),
            (-0.835, 0.848, 0.156, 0.098),
            (-0.642, 0.786, 0.106, 0.064),
            (-0.520, 0.778, 0.072, 0.030),
        ],
        22,
    )

    skin.use(metal)
    skin.ring_band(INK, (0, 1.032, -0.948), (0, 1.047, -0.948), 0.068, 0.056, 26)
    skin.ring_band(ALLOY, (0, 1.036, -0.948), (0, 1.050, -0.948), 0.058, 0.039, 26)
    skin.rod(INK, (0, 1.038, -0.948), (0, 1.047, -0.948), 0.041, 24)
    skin.rod(CHROME, (0, 1.044, -0.948), (0, 1.051, -0.948), 0.036, 24)
    skin.box(SLATE, (0, 1.053, -0.950), (0.036, 0.005, 0.011), 0.002)
    for i in range(6):
        a = i * tau / 6 + pi / 6
        skin.fastener((0.049 * cos(a), 1.050, -0.948 + 0.049 * sin(a)), Y, 0.0036)

    skin.use(carbon)
    for s in (-1, 1):
        pad = []
        for i in range(5):
            t = i / 4
            z_p = -0.92 + t * 0.30
            x_base = 0.188 - t * 0.054
            y_lo = 0.798 - t * 0.022
            y_hi = 0.892 - t * 0.036
            pad.append(
                [
                    (s * (x_base - 0.008), y_lo, z_p),
                    (s * (x_base + 0.004), 0.5 * (y_lo + y_hi), z_p),
                    (s * (x_base - 0.006), y_hi, z_p),
                ]
            )
        skin.shell_patch(CARBON_DEEP, pad, thickness=0.005, out=(s, 0.1, 0))

    spine_pts = [
        (0, 1.045, -0.86),
        (0, 1.032, -0.78),
        (0, 1.002, -0.71),
        (0, 0.952, -0.64),
        (0, 0.888, -0.58),
    ]
    skin.strip(CARBON_DEEP, spine_pts, 0.034, (0, 0.85, 0.52), offset=0.002, thickness=0.003)

    skin.finish()


def nose(body):
    face = Panel("Ram air", body, lacquer)
    lip = Panel("Winglets", body, carbon)
    brow = Panel("Daylight blades", body, led)

    face.shell(
        RED,
        [
            (-1.728, 0.879, 0.040, 0.011),
            (-1.694, 0.886, 0.122, 0.034),
            (-1.616, 0.916, 0.192, 0.058),
            (-1.500, 0.964, 0.218, 0.070),
            (-1.398, 0.986, 0.212, 0.060),
            (-1.298, 0.990, 0.194, 0.022),
        ],
        28,
        0.68,
    )

    lip.shell(
        CARBON_DEEP,
        [
            (-1.734, 0.864, 0.038, 0.012),
            (-1.652, 0.853, 0.166, 0.044),
            (-1.554, 0.870, 0.200, 0.066),
            (-1.362, 0.910, 0.190, 0.060),
        ],
        24,
        0.66,
    )
    lip.box(INK, (0, 0.854, -1.706), (0.094, 0.030, 0.046), 0.008)
    lip.box(SLATE, (0, 0.854, -1.724), (0.007, 0.024, 0.018), 0.001)

    for s in (-1, 1):
        brow.pipe(
            0xC6F6FF,
            [
                (s * 0.038, 0.877, -1.724),
                (s * 0.086, 0.880, -1.714),
                (s * 0.172, 0.890, -1.652),
                (s * 0.214, 0.922, -1.580),
                (s * 0.226, 0.954, -1.500),
            ],
            0.0075,
            10,
        )
        lip.ball(0x182534, (s * 0.112, 0.848, -1.682), (0.042, 0.022, 0.024), 12)
        lip.ring_band(SLATE, (s * 0.112, 0.848, -1.694), (s * 0.112, 0.848, -1.707), 0.018, 0.014, 14)
        brow.rod(0xF0FAFF, (s * 0.112, 0.848, -1.698), (s * 0.112, 0.848, -1.706), 0.0135, 14)

        upper_spec = [
            (-1.585, 0.806, 0.872, 0.172, 0.196, 0.008),
            (-1.465, 0.782, 0.946, 0.208, 0.220, 0.014),
            (-1.335, 0.706, 0.952, 0.244, 0.242, 0.016),
            (-1.225, 0.688, 0.884, 0.256, 0.254, 0.011),
            (-1.095, 0.696, 0.854, 0.244, 0.243, 0.010),
            (-0.965, 0.716, 0.830, 0.232, 0.232, 0.009),
            (-0.845, 0.766, 0.816, 0.202, 0.206, 0.005),
            (-0.765, 0.794, 0.812, 0.178, 0.180, 0.002),
        ]
        upper_grid = []
        for z_u, y_lo, y_hi, x_lo, x_hi, swell in upper_spec:
            row = []
            for j in range(6):
                v_t = j / 5
                y_p = y_lo + (y_hi - y_lo) * v_t
                x_p = x_lo + (x_hi - x_lo) * v_t + swell * sin(v_t * pi)
                row.append((s * x_p, y_p, z_u))
            upper_grid.append(row)
        face.shell_patch(RED, upper_grid, thickness=0.011, out=(s, 0.12, 0))

        # Keep DUCATIJ reading left-to-right on both flanks (u x v points outward).
        p_rear = Vector((s * 0.241, 0.758, -0.965))
        p_front = Vector((s * 0.266, 0.758, -1.225))
        u_txt = (p_front - p_rear).normalized() if s > 0 else (p_rear - p_front).normalized()
        n_txt = u_txt.cross(Y).normalized()
        p_txt = 0.5 * (p_rear + p_front) + n_txt * 0.0038
        face.text(MILK, "DUCATIJ", p_txt, 0.031, u_txt, Y, width=0.200)

        accent_pts = [
            (s * 0.194, 0.798, -0.800),
            (s * 0.238, 0.802, -0.965),
            (s * 0.252, 0.810, -1.095),
            (s * 0.264, 0.818, -1.225),
            (s * 0.252, 0.824, -1.325),
        ]
        face.strip(MILK, accent_pts, 0.0085, (s * 0.96, 0.26, 0.06), offset=0.0024, thickness=0.0014)

        shroud_grid = []
        for z_g, y_lo, y_hi, x_g in [
            (-1.268, 0.480, 0.695, 0.222),
            (-1.145, 0.455, 0.696, 0.228),
            (-1.020, 0.492, 0.706, 0.214),
            (-0.915, 0.558, 0.728, 0.192),
        ]:
            shroud_grid.append(
                [
                    (s * (x_g - 0.010), y_lo, z_g),
                    (s * x_g, 0.5 * (y_lo + y_hi), z_g),
                    (s * (x_g - 0.005), y_hi, z_g),
                ]
            )
        lip.shell_patch(CARBON_DEEP, shroud_grid, thickness=0.008, out=(s, 0, 0))

        for k in range(3):
            y0 = 0.556 + k * 0.042
            gill_grid = [
                [(s * 0.230, y0, -1.205), (s * 0.242, y0 + 0.015, -1.200)],
                [(s * 0.222, y0 - 0.016, -1.090), (s * 0.234, y0 - 0.002, -1.085)],
                [(s * 0.206, y0 - 0.028, -0.985), (s * 0.216, y0 - 0.016, -0.980)],
            ]
            lip.shell_patch(SLATE, gill_grid, thickness=0.0045, out=(s, 0.2, 0))

        mid_spec = [
            (-1.288, 0.460, 0.718, 0.196, 0.242),
            (-1.225, 0.310, 0.696, 0.212, 0.248),
            (-1.148, 0.248, 0.565, 0.218, 0.236),
            (-1.055, 0.242, 0.480, 0.212, 0.220),
            (-0.962, 0.245, 0.405, 0.198, 0.204),
            (-0.885, 0.250, 0.338, 0.184, 0.188),
        ]
        mid_grid = []
        for z_m, y_lo, y_hi, x_lo, x_hi in mid_spec:
            row = []
            for j in range(5):
                u = j / 4
                y_p = y_lo + (y_hi - y_lo) * u
                x_p = x_lo + (x_hi - x_lo) * u + 0.008 * sin(u * pi)
                row.append((s * x_p, y_p, z_m))
            mid_grid.append(row)
        face.shell_patch(RED, mid_grid, thickness=0.010, out=(s, 0.05, 0))

        belly_spec = [
            (-1.168, 0.165, 0.285, 0.148, 0.212),
            (-1.025, 0.136, 0.270, 0.166, 0.212),
            (-0.845, 0.136, 0.252, 0.164, 0.198),
            (-0.665, 0.142, 0.238, 0.150, 0.178),
            (-0.500, 0.150, 0.212, 0.134, 0.154),
        ]
        belly_grid = []
        for z_b, y_lo, y_hi, x_lo, x_hi in belly_spec:
            row = []
            for j in range(5):
                u = j / 4
                y_p = y_lo + (y_hi - y_lo) * u
                x_p = x_lo + (x_hi - x_lo) * (u**0.85) + 0.006 * sin(u * pi)
                row.append((s * x_p, y_p, z_b))
            belly_grid.append(row)
        face.shell_patch(DARK_RED, belly_grid, thickness=0.009, out=(s, -0.15, 0))

        belly_stripe = [
            (s * 0.214, 0.234, -1.140),
            (s * 0.212, 0.214, -1.000),
            (s * 0.198, 0.198, -0.835),
            (s * 0.178, 0.186, -0.665),
            (s * 0.156, 0.176, -0.520),
        ]
        face.strip(MILK, belly_stripe, 0.010, (s * 0.96, -0.22, 0), offset=0.0024, thickness=0.0014)

        face.use(metal)
        for fx, fy, fz in [
            (0.242, 0.832, -1.320),
            (0.256, 0.704, -1.220),
            (0.234, 0.722, -0.970),
            (0.214, 0.278, -1.120),
            (0.194, 0.244, -0.810),
            (0.158, 0.214, -0.540),
        ]:
            face.fastener((s * fx, fy, fz), (s, 0.08, 0), 0.0042)
        face.use(lacquer)

        winglet = [
            [
                (s * 0.196, 0.816, -1.528),
                (s * 0.238, 0.822, -1.486),
                (s * 0.278, 0.818, -1.434),
                (s * 0.284, 0.798, -1.428),
            ],
            [
                (s * 0.218, 0.842, -1.442),
                (s * 0.256, 0.844, -1.414),
                (s * 0.282, 0.832, -1.380),
                (s * 0.284, 0.812, -1.378),
            ],
            [
                (s * 0.228, 0.852, -1.388),
                (s * 0.260, 0.852, -1.372),
                (s * 0.280, 0.838, -1.350),
                (s * 0.280, 0.820, -1.350),
            ],
        ]
        lip.shell_patch(CARBON_DEEP, winglet, thickness=0.0055, out=(0, 1, 0))

        lip.oval_tube(
            CARBON_DEEP,
            [
                (s * 0.172, 1.004, -1.396),
                (s * 0.245, 1.058, -1.345),
                (s * 0.312, 1.102, -1.298),
            ],
            [(0.007, 0.014), (0.006, 0.011), (0.007, 0.010)],
            10,
            guide=X,
        )
        lip.panel(CARBON_DEEP, (s * 0.348, 1.112, -1.280), 0.136, 0.064, 0.038, 0.026, lip=0.007)
        brow.box(AMBER, (s * 0.348, 1.112, -1.299), (0.074, 0.006, 0.005), 0.001)
        lip.use(shield)
        lip.panel(0x465872, (s * 0.348, 1.112, -1.260), 0.122, 0.052, 0.003, 0.021)
        lip.use(carbon)

    pan_floor = [
        [(-0.155, 0.142, -1.135), (0, 0.134, -1.135), (0.155, 0.142, -1.135)],
        [(-0.168, 0.136, -0.860), (0, 0.128, -0.860), (0.168, 0.136, -0.860)],
        [(-0.134, 0.148, -0.510), (0, 0.142, -0.510), (0.134, 0.148, -0.510)],
    ]
    face.shell_patch(DARK_RED, pan_floor, thickness=0.008, out=(0, -1, 0))

    dash_v = Vector((0, 0.866, -0.500)).normalized()
    lip.box(CARBON_DEEP, (0, 0.996, -1.336), (0.212, 0.108, 0.042), 0.016, rotation(-0.52, "X"))
    lip.use(carbon)
    for s in (-1, 1):
        lip.rod(SLATE, (s * 0.079, 0.945, -1.333), (s * 0.11, 0.792, -1.214), 0.009)
        lip.pipe(
            INK, [(s * 0.065, 0.976, -1.312), (s * 0.113, 0.905, -1.283), (s * 0.14, 0.852, -1.29)], 0.006
        )
        lip.shell_patch(
            CARBON_DEEP,
            [
                [(s * 0.233, 0.74, -1.3), (s * 0.145, 0.813, -1.221), (s * 0.096, 0.801, -1.079)],
                [(s * 0.226, 0.966, -1.388), (s * 0.167, 0.939, -1.29), (s * 0.169, 0.916, -1.128)],
            ],
            thickness=0.009,
            out=(-s, 0, 0),
        )
        lip.fastener((s * 0.18, 0.919, -1.311), (-s, 0.7, 0.42), 0.006)
    lip.box(INK, (0, 0.851, -1.292), (0.334, 0.193, 0.026), 0.011)
    lip.box(INK, (0, 1.005, -1.31), (0.218, 0.11, 0.029), 0.011, rotation(-0.52, "X"))
    lip.bezel(TITANIUM, (0, 1.012, -1.294), 0.21, 0.107, 0.014, 0.005, X, dash_v, 4, 0.002)
    lip.panel(0x13202A, (0, 1.003, -1.310), 0.188, 0.088, 0.008, 0.008, X, dash_v)
    for s in (-1, 1):
        for v in (-0.039, 0.039):
            lip.fastener(Vector((s * 0.099, 1.013, -1.293)) + dash_v * v, X.cross(dash_v), 0.0032)
    brow.text(AQUA, "0", (0, 0.997, -1.299), 0.042, X, dash_v)
    brow.box(AQUA, (-0.018, 1.031, -1.319), (0.118, 0.006, 0.003), 0.001, rotation(-0.52, "X"))
    brow.box(HOT, (0.060, 1.031, -1.319), (0.032, 0.006, 0.003), 0.001, rotation(-0.52, "X"))

    screen = Panel("Flyscreen", body, glass)
    rows = []
    for z_s, y_s, w_s, rise in (
        (-1.606, 0.974, 0.068, 0.016),
        (-1.520, 0.996, 0.122, 0.044),
        (-1.425, 1.018, 0.162, 0.078),
        (-1.320, 1.044, 0.166, 0.104),
        (-1.210, 1.076, 0.138, 0.112),
    ):
        rows.append([(w_s * cos(pi * i / 18), y_s + rise * sin(pi * i / 18), z_s) for i in range(19)])
    screen.sheet(0x6D91A6, rows, Y)
    lip.pipe(INK, rows[-1], 0.0032, 6)
    lip.use(metal)
    for s in (-1, 1):
        for bx, by, bz in [(0.082, 0.998, -1.525), (0.144, 1.016, -1.425), (0.160, 1.038, -1.325)]:
            lip.fastener((s * bx, by, bz), (s * 0.45, 0.85, -0.25), 0.0038)
    lip.use(carbon)

    for part in (lip, face, brow, screen):
        part.finish()
