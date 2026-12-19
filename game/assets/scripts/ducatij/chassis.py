"""Crowned tyres, forged wheels, suspension, power unit, rearsets and dual exhaust."""

from math import sin, cos, tau, pi
from drive import EYE, PIVOT, final_drive, rollers
from fabrication import (
    Panel,
    REAR,
    FRONT,
    NECK,
    rubber,
    leather,
    titanium,
    metal,
    carbon,
    lacquer,
    RED,
    INK,
    SLATE,
    RUBBER,
    ALLOY,
    CHROME,
    TITANIUM,
    MILK,
    BRONZE,
    TI_LIGHT,
    TI_DARK,
    GOLD_RIM,
    GOLD_SHOCK,
    CARBON_DEEP,
    ANOD_BLUE,
    Vector,
    X,
    Y,
    Z,
    rotation,
)


def rain_tyre(tread, hub, half_width, front):
    _, radius, z = hub
    profile = [
        (0.13, radius, 0), (0.31, radius - 0.001, 0.76), (0.52, radius - 0.005, 1),
        (0.84, radius - 0.017, 1), (1, radius - 0.037, 0), (1, 0.243, 0), (0.74, 0.22, 0),
    ]
    rows = []
    cuts = 16 if front else 18
    step = tau / cuts
    for side in (-1, 1):
        for f, r, depth in (reversed(profile) if side < 0 else profile):
            sweep = (0.33 * f ** 1.53 + 0.065 * side) * (-1 if front else 1)
            row = []
            for i in range(cuts):
                for phase, cut in [(-0.5, 0), (-0.25, 0), (-0.043, 0), (-0.021, 1),
                                   (0.021, 1), (0.043, 0), (0.25, 0)]:
                    a = (i + phase + sweep) * step
                    inset = depth * cut
                    h = r - 0.0043 * inset
                    p = (half_width * f * side, radius + h * cos(a), z + h * sin(a))
                    row.extend(tread.ring(0x0B0E16 if inset else RUBBER, [p]))
            rows.append(row)
    for a, b in zip(rows, rows[1:] + rows[:1]):
        tread.join(a, b)


def wheel(parent, front):
    name = "Front" if front else "Rear"
    hub = FRONT if front else REAR
    _, radius, z = hub
    width = 0.061 if front else 0.098
    wheel = Panel(name + " wheel", parent, metal, hub)
    tread = Panel(name + " tyre", wheel, rubber, hub)
    rain_tyre(tread, hub, width, front)
    lip = width * 0.84
    wheel.lathe(
        GOLD_RIM,
        hub,
        [
            (-lip, 0.232),
            (-lip * 0.88, 0.232),
            (-lip * 0.84, 0.222),
            (-lip * 0.45, 0.205),
            (0, 0.199),
            (lip * 0.45, 0.205),
            (lip * 0.84, 0.222),
            (lip * 0.88, 0.232),
            (lip, 0.232),
            (lip, 0.217),
            (0, 0.204),
            (-lip, 0.217),
        ],
        52,
    )
    wheel.rod(SLATE, (-0.072, radius, z), (0.072, radius, z), 0.039, 20)
    wheel.rod(ALLOY, (0.008, radius + 0.202, z), (0.022, radius + 0.184, z), 0.004, 8)
    wheel.rod(INK, (0.022, radius + 0.184, z), (0.026, radius + 0.179, z), 0.0048, 8)

    for s in (-1, 1):
        x = lip * s
        for color, outer, inner, depth in [(MILK, 0.226, 0.222, 0.0022), (INK, 0.222, 0.217, 0.0016)]:
            edge = [(x + s * depth, outer), (x + s * (depth - 0.0007), inner)]
            wheel.lathe(color, hub, edge if s > 0 else edge[::-1], 52, False)

    for i in range(5):
        a = i * tau / 5
        for sign in (-1, 1):

            def spoke(r, b, d, w):
                k = a + sign * b
                return [
                    (sx * d, radius + r * cos(k) - sy * w * sin(k), z + r * sin(k) + sy * w * cos(k))
                    for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))
                ]

            wheel.stack(
                GOLD_RIM,
                [
                    spoke(0.030, 0.0, 0.025, 0.014),
                    spoke(0.088, 0.068, 0.016, 0.0078),
                    spoke(0.168, 0.265, 0.012, 0.0058),
                    spoke(0.210, 0.325, 0.018, 0.0085),
                ],
            )

    for s in (-1, 1) if front else (-1,):
        x = s * (0.068 if front else 0.065)
        r = 0.160 if front else 0.1225
        wheel.lathe(
            ALLOY, (x, radius, z), [(-0.0028, r), (0.0028, r), (0.0028, r - 0.032), (-0.0028, r - 0.032)], 44
        )
        n_holes = 24 if front else 18
        for i in range(n_holes):
            a = i * tau / n_holes
            hole = r - 0.009 - (i % 2) * 0.012
            cy, cz = radius + hole * cos(a), z + hole * sin(a)
            for side in (-1, 1):
                wheel.faces.append(wheel.ring(INK, [
                    (x + side * 0.0032, cy + 0.0036 * cos(tau * j / 6), cz + side * 0.0036 * sin(tau * j / 6))
                    for j in range(6)
                ]))
        n_arms = 6 if front else 5
        for i in range(n_arms):
            a = i * tau / n_arms
            cy, cz = radius + (r - 0.031) * cos(a), z + (r - 0.031) * sin(a)
            wheel.rod(SLATE, (x, radius, z), (x, cy, cz), 0.011, 6)
            wheel.ring_band(GOLD_SHOCK, (x - 0.0055, cy, cz), (x + 0.0055, cy, cz), 0.0082, 0.0036, 10)
            wheel.rod(INK, (x - 0.006, cy, cz), (x + 0.006, cy, cz), 0.0034, 6)

    if not front:
        final_drive(wheel)
    wheel.finish()
    tread.finish()
    return wheel


def ignition(steering):
    post = Vector((-0.011, 0.952, -1.220))
    steering.rod(TI_DARK, (-0.011, 0.918, -1.183), post - Y * 0.019, 0.021, 12)
    steering.rod(INK, post - Y * 0.027, post, 0.024, 16, tip=0.021)
    steering.ring_band(ALLOY, post, post + Y * 0.003, 0.020, 0.012, 16)
    steering.rod(CHROME, post, post + Y * 0.017, 0.005, 8)
    steering.use(rubber)
    steering.panel(INK, post + Y * 0.035, 0.035, 0.043, 0.011, 0.008, steps=2, lip=0.002)
    steering.use(metal)
    pin = post + Vector((-0.009, 0.046, 0.006))
    steering.ring_band(ALLOY, pin - Z * 0.012, pin + Z * 0.001, 0.006, 0.003, 10)
    steering.box(RED, post + Vector((0, 0.027, 0.006)), (0.023, 0.005, 0.0015))
    tag = Panel("Keychain", steering, metal, pin)
    centre = pin - X * 0.012
    ring = [centre + X * (0.013 * cos(tau * i / 18)) + Z * (0.013 * sin(tau * i / 18))
            + Y * (0.0014 * i / 18) for i in range(20)]
    tag.pipe(CHROME, ring, 0.00135, 5)
    along = Vector((-0.92, -0.37, 0.13)).normalized()
    across = Vector((0.05, 0.21, 0.98)).normalized()
    normal = along.cross(across).normalized()
    across = normal.cross(along)
    tab = centre + along * 0.041
    tag.use(leather)
    tag.panel(0xB6162D, tab, 0.066, 0.023, 0.005, 0.005, along, across, 2, 0.001)
    for s in (-1, 1):
        p = tab + normal * 0.0027 + across * (s * 0.008)
        tag.sheet(MILK, [[p + along * x + across * y for x in (-0.020, 0.028)]
                         for y in (-0.0007, 0.0007)], normal)
    tag.text(MILK, "404", tab + normal * 0.0031 + along * 0.007, 0.0105, -along, -across, width=0.027)
    tag.use(metal)
    tag.fastener(tab - along * 0.025 + normal * 0.0027, normal, 0.0045, 0.0013)
    tag.finish()


def fork(parent):
    carrier = Panel("Fork sliders", parent, metal, FRONT)
    steering = Panel("Clip-ons", parent, metal, NECK)

    for s in (-1, 1):
        x = s * 0.092
        carrier.rod(CHROME, (x, 0.301, -1.45), (x, 0.625, -1.314), 0.0205, 16)
        carrier.rod(SLATE, (x, 0.278, -1.459), (x, 0.388, -1.414), 0.029, 14)
        carrier.box(SLATE, (x, 0.338, -1.394), (0.034, 0.088, 0.054), 0.008, rotation(0.39, "X"))
        carrier.rod(ALLOY, (0, 0.302, -1.45), (x * 1.24, 0.302, -1.45), 0.020, 14)
        carrier.ring_band(ALLOY, (x * 1.15, 0.302, -1.45), (x * 1.32, 0.302, -1.45), 0.019, 0.010, 12)
        carrier.fastener((x + s * 0.018, 0.292, -1.474), (s * 0.5, 0, -0.86), 0.005)
        carrier.fastener((x + s * 0.018, 0.312, -1.466), (s * 0.5, 0, -0.86), 0.005)

        cal_x = s * 0.072
        carrier.box(RED, (cal_x, 0.354, -1.324), (0.048, 0.102, 0.050), 0.011, rotation(0.39, "X"))
        carrier.box(INK, (cal_x, 0.354, -1.324), (0.018, 0.068, 0.054), 0.004, rotation(0.39, "X"))
        carrier.rod(SLATE, (x, 0.320, -1.412), (cal_x, 0.332, -1.345), 0.011, 8)
        carrier.rod(SLATE, (x, 0.376, -1.390), (cal_x, 0.388, -1.322), 0.011, 8)
        carrier.bolt((cal_x + s * 0.022, 0.336, -1.318), s, 0.0065)
        carrier.bolt((cal_x + s * 0.022, 0.374, -1.334), s, 0.0065)
        carrier.rod(CHROME, (cal_x + s * 0.008, 0.402, -1.335), (cal_x + s * 0.008, 0.415, -1.340), 0.004, 6)
        carrier.pipe(
            INK,
            [
                (cal_x + s * 0.012, 0.395, -1.320),
                (x - s * 0.005, 0.455, -1.340),
                (x - s * 0.012, 0.575, -1.300),
                (x - s * 0.015, 0.675, -1.268),
            ],
            0.0042,
            6,
        )

        steering.rod(GOLD_SHOCK, (x, 0.486, -1.372), (x, 0.942, -1.181), 0.027, 18)
        steering.ring_band(INK, (x, 0.476, -1.376), (x, 0.502, -1.365), 0.030, 0.022, 16)
        steering.ring_band(CHROME, (x, 0.472, -1.378), (x, 0.478, -1.375), 0.024, 0.0205, 16)
        steering.rod(ALLOY, (x, 0.940, -1.181), (x, 0.955, -1.175), 0.022, 14)
        steering.rod(ANOD_BLUE, (x, 0.955, -1.175), (x, 0.964, -1.171), 0.0125, 10)
        steering.rod(RED, (x, 0.964, -1.171), (x, 0.968, -1.169), 0.0055, 8)
        steering.box(INK, (s * 0.050, 0.693, -1.279), (0.112, 0.044, 0.056), 0.010, rotation(0.39, "X"))
        steering.rod(ALLOY, (x, 0.914, -1.192), (0, 0.912, -1.148), 0.022, 12)
        steering.ring_band(SLATE, (x, 0.892, -1.201), (x, 0.922, -1.189), 0.033, 0.026, 14)
        steering.pipe(
            SLATE,
            [
                (x, 0.908, -1.194),
                (s * 0.165, 0.918, -1.172),
                (s * 0.355, 0.898, -1.094),
            ],
            0.0135,
            12,
        )
        steering.rod(INK, (s * 0.232, 0.914, -1.147), (s * 0.368, 0.897, -1.088), 0.020, 14)
        steering.rod(TI_DARK, (s * 0.368, 0.897, -1.088), (s * 0.386, 0.894, -1.080), 0.0175, 12)
        steering.rod(RED, (s * 0.365, 0.898, -1.089), (s * 0.371, 0.897, -1.087), 0.0185, 12)
        steering.box(SLATE, (s * 0.212, 0.922, -1.158), (0.042, 0.050, 0.054), 0.007)
        steering.box(RED, (s * 0.210, 0.946, -1.158), (0.020, 0.009, 0.018), 0.003)
        steering.pipe(
            ALLOY,
            [
                (s * 0.222, 0.914, -1.168),
                (s * 0.252, 0.913, -1.204),
                (s * 0.326, 0.905, -1.178),
                (s * 0.362, 0.899, -1.148),
            ],
            0.0055,
            8,
        )
        steering.tube(
            INK,
            [
                (s * 0.218, 0.912, -1.182),
                (s * 0.212, 0.910, -1.258),
                (s * 0.138, 0.886, -1.304),
                (x, 0.728, -1.286),
            ],
            [0.0045] * 4,
            6,
        )

    steering.ring_band(ALLOY, (0, 0.910, -1.148), (0, 0.930, -1.140), 0.024, 0.012, 14)
    steering.rod(ANOD_BLUE, (0, 0.924, -1.142), (0, 0.934, -1.138), 0.011, 10)
    steering.rod(TI_DARK, (-0.072, 0.926, -1.196), (0.072, 0.926, -1.196), 0.010, 10)
    steering.rod(CHROME, (-0.115, 0.926, -1.196), (0.115, 0.926, -1.196), 0.0045, 8)
    steering.rod(GOLD_SHOCK, (0, 0.936, -1.196), (0, 0.944, -1.196), 0.007, 8)
    steering.rod(SLATE, (0.205, 0.938, -1.172), (0.188, 0.966, -1.182), 0.004, 6)
    steering.rod(MILK, (0.188, 0.962, -1.182), (0.188, 0.992, -1.182), 0.016, 12)
    steering.rod(INK, (0.188, 0.991, -1.182), (0.188, 1.001, -1.182), 0.0175, 12)

    # The ridge of the top yoke is right against the bottom of the helmet view.
    steering.use(metal)
    for s in (-1, 1):
        x = s * 0.092
        steering.shell_patch(
            TI_DARK,
            [
                [(s * 0.013, 0.922, -1.174), (s * 0.022, 0.922, -1.145), (s * 0.029, 0.917, -1.119)],
                [(s * 0.052, 0.926, -1.203), (s * 0.058, 0.928, -1.161), (s * 0.061, 0.919, -1.127)],
                [(s * 0.104, 0.93, -1.216), (s * 0.112, 0.934, -1.182), (s * 0.116, 0.924, -1.142)],
            ],
            0.016,
            Y,
    Z,
        )
        steering.ring_band(CHROME, (x, 0.941, -1.181), (x, 0.948, -1.178), 0.0285, 0.0222, 16)
        steering.ring_band(SLATE, (x, 0.953, -1.177), (x, 0.957, -1.175), 0.0217, 0.014, 14)
        for i in range(12):
            u, v = 0.018 * cos(tau * i / 12), 0.018 * sin(tau * i / 12)
            steering.rod(ALLOY, (x + u, 0.957, -1.175 + v), (x + u, 0.959, -1.175 + v), 0.0014, 5)
        steering.box(INK, (x, 0.969, -1.169), (0.009, 0.0015, 0.0017))
        steering.fastener((s * 0.049, 0.927, -1.141), (0, 0.93, 0.35), 0.0058)
        steering.fastener((s * 0.063, 0.929, -1.188), (0, 0.93, 0.35), 0.0058)
        steering.use(rubber)
        for j in (0, 1):
            steering.pipe(
                INK if not j else 0x393845,
                [
                    (s * 0.212, 0.934, -1.167 + j * 0.012),
                    (s * 0.182, 0.949, -1.154 + j * 0.012),
                    (s * 0.148, 0.963, -1.206 + j * 0.016),
                    (s * 0.109, 0.932, -1.254 + j * 0.012),
                    (s * 0.055, 0.907, -1.258 + j * 0.012),
                    (s * 0.018, 0.878, -1.232 + j * 0.016),
                ],
                0.0048 if not j else 0.0033,
                7,
            )
        steering.use(metal)
        steering.rod(CHROME, (s * 0.208, 0.937, -1.167), (s * 0.194, 0.944, -1.161), 0.0064, 7)
        steering.box(0x191B23, (s * 0.213, 0.927, -1.121), (0.036, 0.038, 0.023), 0.004)
        steering.rod(
            RED if s > 0 else ANOD_BLUE, (s * 0.214, 0.931, -1.111), (s * 0.214, 0.934, -1.104), 0.009, 10
        )
        steering.box(MILK, (s * 0.213, 0.937, -1.104), (0.009, 0.002, 0.003))
    steering.rod(INK, (0.188, 0.964, -1.182), (0.188, 0.968, -1.182), 0.0165, 14)
    steering.rod(0xA67A33, (0.188, 0.968, -1.182), (0.188, 0.983, -1.182), 0.01635, 14)
    steering.rod(ALLOY, (0.188, 1.001, -1.182), (0.188, 1.002, -1.182), 0.014, 14)
    steering.rod(INK, (0.188, 1.002, -1.182), (0.188, 1.003, -1.182), 0.011, 14)
    steering.pipe(
        INK,
        [(0.187, 0.971, -1.178), (0.173, 0.961, -1.172), (0.179, 0.932, -1.144), (0.198, 0.921, -1.166)],
        0.0036,
        6,
    )
    ignition(steering)

    carrier.use(lacquer)
    fender_grid = []
    for i in range(15):
        t = i / 14
        a = -0.96 + t * 2.12
        skirt = 0.018 + 0.022 * sin(t * pi)
        row = []
        for j in range(11):
            u = j / 10
            phi = (u - 0.5) * pi
            w = 0.088 * sin(phi)
            crown = 0.314 + 0.028 * (cos(phi) ** 0.72) - skirt * (abs(sin(phi)) ** 2.4)
            ridge = 0.006 * (cos(phi) ** 4)
            row.append((w, 0.302 + (crown + ridge) * cos(a), -1.45 + (crown + ridge) * sin(a)))
        fender_grid.append(row)
    carrier.shell_patch(RED, fender_grid, thickness=0.007, out=(0, 1, 0))

    carrier.use(carbon)
    for s in (-1, 1):
        guard = []
        for i in range(6):
            t = i / 5
            y_low = 0.365 + t * 0.195
            z_front = -1.472 + t * 0.068
            z_back = -1.392 + t * 0.046
            x_base = 0.086 + 0.014 * (1 - t * 0.65)
            guard.append(
                [
                    (s * (x_base - 0.005), y_low, z_front),
                    (s * (x_base + 0.004), y_low, 0.5 * (z_front + z_back)),
                    (s * (x_base - 0.002), y_low, z_back),
                ]
            )
        carrier.shell_patch(CARBON_DEEP, guard, thickness=0.006, out=(s, 0, 0))
        carrier.use(metal)
        carrier.fastener((s * 0.102, 0.398, -1.425), (s, 0, 0), 0.0045)
        carrier.fastener((s * 0.095, 0.468, -1.398), (s, 0, 0), 0.0045)
        carrier.use(carbon)

    steering.finish()
    carrier.finish()
    return carrier


def swingarm(parent):
    arm = Panel("Single-sided swingarm", parent, metal, PIVOT)
    beam = []
    for z, low, high, inside, outside in [
        (-0.586, 0.398, 0.479, 0.064, 0.119),
        (-0.493, 0.361, 0.476, 0.073, 0.124),
        (-0.354, 0.299, 0.435, 0.081, 0.135),
        (-0.220, 0.266, 0.391, 0.103, 0.143),
        (-0.077, 0.251, 0.377, 0.108, 0.145),
        (0.020, 0.261, 0.375, 0.102, 0.145),
        (0.046, 0.283, 0.354, 0.105, 0.134),
    ]:
        beam.append([
            (-inside, low + 0.012, z), (-inside, high - 0.014, z), (-inside - 0.009, high, z),
            (-outside + 0.009, high, z), (-outside, high - 0.011, z), (-outside, low + 0.009, z),
            (-outside + 0.009, low, z), (-inside - 0.008, low, z),
        ])
    arm.stack(0x596071, beam)
    arm.blade(0x242936, -1, [
        (0.147, 0.287, -0.084), (0.139, 0.333, -0.35), (0.128, 0.419, -0.498),
        (0.127, 0.456, -0.488), (0.141, 0.386, -0.314), (0.148, 0.349, -0.068),
    ], 0.006)
    arm.pipe(TI_LIGHT, [(-0.141, 0.341, -0.061), (-0.150, 0.363, -0.193),
                        (-0.138, 0.402, -0.348), (-0.122, 0.454, -0.538)], 0.006, 7)
    arm.rod(SLATE, (-0.149, 0.318, 0), (0.052, 0.318, 0), 0.041, 20)
    arm.lathe(TI_LIGHT, REAR, [(-0.148, 0.045), (-0.148, 0.057), (-0.141, 0.065),
                               (-0.095, 0.065), (-0.090, 0.055), (-0.090, 0.042)], 24)
    for h in (0.299, 0.337):
        arm.box(TI_DARK, (-0.12, h, 0.054), (0.042, 0.031, 0.023), 0.004)
        arm.fastener((-0.12, h, 0.065), (0, 0, 1), 0.009, 0.005)

    # Caliper and brake line live on the carrier side of the wheel.
    arm.blade(TI_DARK, -1, [(0.088, 0.331, 0.025), (0.088, 0.227, -0.034),
                            (0.088, 0.228, -0.092), (0.088, 0.322, -0.052)], 0.012)
    arm.box(RED, (-0.065, 0.236, -0.074), (0.045, 0.052, 0.079), 0.009, rotation(-0.66, "X"))
    arm.box(INK, (-0.064, 0.236, -0.074), (0.013, 0.057, 0.042), 0.003, rotation(-0.66, "X"))
    arm.bolt((-0.087, 0.228, -0.064), -1, 0.0055)
    arm.bolt((-0.087, 0.245, -0.086), -1, 0.0055)
    arm.pipe(INK, [(-0.08, 0.214, -0.066), (-0.10, 0.199, -0.116), (-0.11, 0.236, -0.177),
                   (-0.118, 0.268, -0.207), (-0.1, 0.335, -0.4), (-0.086, 0.442, -0.532)], 0.0046, 6)
    arm.rod(TI_LIGHT, EYE - X * 0.034, EYE + X * 0.026, 0.016, 10)
    arm.fastener(EYE - X * 0.034, -X, 0.0095)
    rollers(arm)
    arm.use(carbon)
    arm.pipe(CARBON_DEEP, [(-0.127, 0.382, -0.185), (-0.126, 0.474, -0.191),
                           (-0.109, 0.57, -0.188), (-0.086, 0.625, -0.134)], 0.011, 7)
    hugger = []
    for i in range(13):
        t = i / 12
        row = []
        for j in range(11):
            phi = (j / 10 - 0.5) * pi
            a = -0.22 + 1.53 * t + 0.179 * (1 - t) ** 2 * abs(sin(phi))
            r = 0.338 + 0.016 * cos(phi) ** 0.7 + 0.009 * cos(phi) ** 10
            row.append((0.113 * (1 - 0.23 * t * t) * sin(phi), 0.318 + r * cos(a), -r * sin(a)))
        hugger.append(row)
    arm.shell_patch(CARBON_DEEP, hugger, thickness=0.0055, out=(0, 1, -0.4))
    arm.strip(SLATE, hugger[0], 0.009, (0, 0.78, 0.63))
    arm.use(metal)
    arm.fastener((-0.127, 0.474, -0.181), (-1, 0.2, 0.1), 0.006)
    arm.fastener((-0.092, 0.629, -0.136), (-0.6, 0.8, 0), 0.005)
    arm.finish()
    return arm


def engine(body):
    frame = Panel("Trellis", body, lacquer)
    cases = Panel("Desmo twin", body, metal)

    for s in (-1, 1):
        x = s * 0.132
        nodes = [
            (0.438, -0.562),
            (0.728, -0.778),
            (0.718, -0.484),
            (0.858, -1.168),
            (0.598, -0.978),
            (0.618, -0.546),
        ]
        for a, b in [
            ((0.438, -0.562), (0.728, -0.778)),
            ((0.438, -0.562), (0.718, -0.484)),
            ((0.718, -0.484), (0.858, -1.168)),
            ((0.482, -0.638), (0.598, -0.978)),
            ((0.728, -0.778), (0.598, -0.978)),
            ((0.598, -0.978), (0.858, -1.168)),
            ((0.618, -0.546), (0.728, -0.778)),

            ((0.742, -0.412), (0.836, -0.004)),
            ((0.708, -0.328), (0.790, -0.204)),
            ((0.708, -0.328), (0.742, -0.412)),
        ]:
            frame.rod(RED, (x, *a), (x, *b), 0.0175, 10)
        frame.pipe(RED, [(x, 0.618, -0.546), (s * 0.153, 0.660, -0.45),
                         (s * 0.151, 0.716, -0.316), (x, 0.838, -0.012)], 0.0175, 10)
        for ny, nz in nodes + [(0.708, -0.328), (0.790, -0.204)]:
            frame.ball(RED, (x, ny, nz), (0.020, 0.020, 0.020), 8)

        cases.rod(ALLOY, (x, 0.445, -0.558), (0, 0.445, -0.558), 0.036, 14)
        cases.ring_band(SLATE, (x, 0.445, -0.558), (x + s * 0.012, 0.445, -0.558), 0.028, 0.014, 12)
        cases.bolt((x + s * 0.008, 0.445, -0.558), s, 0.013)

        cases.rod(TI_DARK, (0, 0.413, -0.786), (s * 0.168, 0.413, -0.786), 0.148, 28)
        if s > 0:
            cases.ring_band(
                0x8D7254, (0.162, 0.413, -0.786), (0.194, 0.413, -0.786), 0.114, 0.078, 28, tip_out=0.106
            )
            cases.rod(INK, (0.158, 0.413, -0.786), (0.172, 0.413, -0.786), 0.080, 24)
            cases.rod(TI_LIGHT, (0.172, 0.413, -0.786), (0.181, 0.413, -0.786), 0.068, 24)
            cases.ring_band(SLATE, (0.180, 0.413, -0.786), (0.186, 0.413, -0.786), 0.032, 0.016, 16)
            cases.bolt((0.183, 0.413, -0.786), 1, 0.011)
            for i in range(6):
                a = i * tau / 6 + 0.26
                cy, cz = 0.413 + 0.048 * sin(a), -0.786 + 0.048 * cos(a)
                cases.ring_band(RED, (0.179, cy, cz), (0.189, cy, cz), 0.0135, 0.007, 10)
                cases.bolt((0.187, cy, cz), 1, 0.0062)
            for i in range(8):
                a = i * tau / 8
                cases.bolt((0.191, 0.413 + 0.095 * sin(a), -0.786 + 0.095 * cos(a)), 1, 0.0048)
        else:
            cases.rod(0x5A5662, (-0.168, 0.413, -0.786), (-0.188, 0.413, -0.786), 0.110, 24, tip=0.100)
            cases.ring_band(SLATE, (-0.185, 0.413, -0.786), (-0.194, 0.413, -0.786), 0.042, 0.024, 16)
            cases.bolt((-0.192, 0.413, -0.786), -1, 0.016)
            for i in range(8):
                a = i * tau / 8
                cases.bolt((-0.186, 0.413 + 0.092 * sin(a), -0.786 + 0.092 * cos(a)), -1, 0.0048)

        cases.blade(
            ALLOY,
            s,
            [
                (0.148, 0.468, -0.574),
                (0.150, 0.422, -0.578),
                (0.172, 0.354, -0.402),
                (0.175, 0.376, -0.362),
                (0.162, 0.412, -0.422),
                (0.150, 0.464, -0.526),
            ],
            0.013,
        )
        cases.bolt((s * 0.149, 0.456, -0.556), s, 0.0055)
        cases.bolt((s * 0.149, 0.432, -0.562), s, 0.0055)
        cases.rod(ALLOY, (s * 0.168, 0.368, -0.388), (s * 0.252, 0.368, -0.388), 0.012, 12)
        cases.rod(INK, (s * 0.250, 0.368, -0.388), (s * 0.262, 0.368, -0.388), 0.0125, 10)
        cases.use(carbon)
        cases.blade(
            CARBON_DEEP,
            s,
            [
                (0.172, 0.372, -0.415),
                (0.176, 0.378, -0.356),
                (0.170, 0.448, -0.372),
                (0.160, 0.456, -0.434),
            ],
            0.006,
        )
        cases.use(metal)
        cases.fastener((s * 0.174, 0.392, -0.388), (s, 0, 0), 0.004)
        cases.fastener((s * 0.168, 0.434, -0.412), (s, 0, 0), 0.004)

        cases.pipe(
            ALLOY,
            [
                (s * 0.180, 0.368, -0.392),
                (s * 0.196, 0.356, -0.455),
                (s * 0.205, 0.352, -0.506),
            ],
            0.0065,
            8,
        )
        cases.rod(INK if s < 0 else ALLOY, (s * 0.200, 0.352, -0.506), (s * 0.236, 0.352, -0.506), 0.0085, 10)
        if s < 0:
            cases.rod(CHROME, (-0.184, 0.372, -0.448), (-0.168, 0.398, -0.648), 0.0042, 6)
        else:
            cases.rod(SLATE, (0.158, 0.388, -0.438), (0.158, 0.446, -0.464), 0.012, 10)
            cases.rod(CHROME, (0.160, 0.366, -0.422), (0.158, 0.392, -0.440), 0.004, 6)

        cases.box(INK, (x, 0.585, -1.132), (0.022, 0.285, 0.052), 0.007, rotation(0.24, "X"))

    frame.rod(RED, (-0.132, 0.718, -0.484), (0.132, 0.718, -0.484), 0.015, 8)
    frame.rod(RED, (-0.132, 0.836, -0.010), (0.132, 0.836, -0.010), 0.013, 8)

    cases.box(SLATE, (0, 0.492, -0.878), (0.272, 0.348, 0.456), 0.038)
    cases.box(INK, (0, 0.585, -1.134), (0.252, 0.262, 0.038), 0.006, rotation(0.24, "X"))
    cases.box(SLATE, (0, 0.324, -1.120), (0.208, 0.088, 0.036), 0.006, rotation(0.18, "X"))
    for j in range(2):
        rot = rotation(0.27 if j == 0 else -1.14, "X")
        for i in range(8):
            cases.box(
                0x52505A,
                Vector((0, 0.443, -0.787)) + rot @ Vector((0, 0.133 + i * 0.019, 0)),
                (0.264, 0.013, 0.162),
                0,
                rot,
            )

    for s in (-1, 1):
        hx = 0.066 * s
        cases.pipe(
            BRONZE,
            [
                (hx, 0.421, -1.018),
                (hx, 0.418, -1.126),
                (hx, 0.338, -1.184),
                (hx, 0.232, -1.174),
                (hx, 0.180, -1.112),
                (hx, 0.172, -0.985),
                (hx, 0.194, -0.592),
                (hx, 0.228, -0.475),
            ],
            0.030,
            12,
        )

    silencers(cases)

    cases.use(carbon)
    shield_grid = []
    for i in range(7):
        t = i / 6
        z_s = -0.356 + t * 0.166
        y_c = 0.284 + t * 0.078
        x_c = 0.156 + t * 0.044
        r_s = 0.058 - t * 0.003
        row = []
        for j in range(6):
            ang = -0.25 + (j / 5) * 1.85
            row.append((x_c + r_s * cos(ang), y_c + r_s * sin(ang), z_s))
        shield_grid.append(row)
    cases.shell_patch(CARBON_DEEP, shield_grid, thickness=0.0055, out=(0.75, 0.65, 0))
    cases.use(metal)
    cases.fastener((0.208, 0.336, -0.316), (0.78, 0.62, 0), 0.0048)
    cases.fastener((0.232, 0.378, -0.234), (0.78, 0.62, 0), 0.0048)

    frame.finish()
    cases.finish()


def silencers(cases):
    root = Vector((0.162, 0.297, -0.293))
    cases.use(titanium)
    cases.tube(TITANIUM, [(0, 0.208, -0.78), (0, 0.232, -0.47), (0.114, 0.246, -0.362), root],
               [0.052, 0.060, 0.044, 0.041], 14)
    direction = Vector((0.048, 0.409, 1)).normalized()
    vertical = direction.cross(X).normalized()
    across = vertical.cross(direction)
    bolts = []
    for i in range(2):
        mouth = Vector((0.194 + 0.026 * i, 0.444 + 0.108 * i, 0.087 + 0.017 * i))

        def port(distance):
            return mouth + direction * distance

        def section(distance, width, height, bevel=0):
            row = []
            for j in range(12):
                a = (j + 0.5) * tau / 12
                u, v = cos(a), sin(a)
                row.append(port(distance + bevel * v) + across * (width * u)
                           + vertical * (height * v * (1 - 0.12 * u ** 2)))
            return row

        def collar(color, at, width, flare):
            cases.stack(color, [section(at + d, 0.051 + q, 0.047 + q)
                                for d, q in [(-width, 0), (0, flare), (width, 0)]])

        cases.use(titanium)
        cases.tube(BRONZE, [root, (0.17 + i * 0.035, 0.309 + 0.076 * i, -0.265), port(-0.297)],
                   [0.030, 0.029, 0.030], 12)
        cases.stack(0xB8B8BF, [
            section(-0.317, 0.028, 0.029), section(-0.298, 0.033, 0.032),
            section(-0.263, 0.050, 0.046), section(-0.252, 0.051, 0.047),
            section(-0.066, 0.051, 0.047), section(-0.049, 0.047, 0.043),
        ])
        cases.use(metal)
        collar(BRONZE, -0.254, 0.006, 0.0014)
        collar(TI_LIGHT, -0.067, 0.006, 0.0015)
        cases.use(carbon)
        collar(CARBON_DEEP, -0.149, 0.014, 0.004)
        bolts.append(port(-0.149) + across * 0.053)
        # Keep the bore open through the carbon cone, with a rolled lip and a recessed baffle.
        rim = [cases.ring(CARBON_DEEP, section(*row)) for row in [
            (-0.065, 0.050, 0.046, 0), (-0.056, 0.052, 0.048, 0),
            (-0.008, 0.047, 0.044, 0.009), (0, 0.042, 0.039, 0.009),
            (0, 0.032, 0.030, 0.007), (-0.020, 0.030, 0.029, 0.004),
        ]]
        for a, b in zip(rim, rim[1:]):
            cases.join(a, b)
        cases.use(metal)
        for j in range(3):
            a = (j + 0.25) * tau / 3
            p = port(0.009 * sin(a)) + across * (0.037 * cos(a)) + vertical * (0.0345 * sin(a))
            cases.fastener(p, direction, 0.0036, 0.0016)
        loops = []
        for d, r, color in [
            (-0.023, 0.0285, 0x585561), (0.001, 0.0296, 0x8995A9), (0.005, 0.028, CHROME),
            (0.006, 0.0255, CHROME), (0.003, 0.024, BRONZE), (-0.016, 0.023, 0x26202A),
            (-0.032, 0.022, 0x0C0914),
        ]:
            loops.append(cases.ring(color, [
                port(d + 0.006 * sin(j * tau / 24)) + r * (across * cos(j * tau / 24) + vertical * sin(j * tau / 24))
                for j in range(24)
            ]))
        for a, b in zip(loops, loops[1:]):
            cases.join(a, b)
        cases.faces.append(loops[-1])
        cases.use(rubber)
        cases.rod(0x070810, port(-0.032), port(-0.030), 0.0224, 18)
        cases.use(metal)
        for d in (-0.25, -0.067):
            cases.fastener(port(d) + across * 0.051, across, 0.004)
    cases.rod(SLATE, *bolts, 0.008, 8)
    for bolt in bolts:
        cases.fastener(bolt + across * 0.006, across, 0.006)
    for y, z in [(0.749, -0.226), (0.717, -0.306)]:
        cases.blade(TI_LIGHT, 1, [
            (0.15, y + 0.014, z), (0.159, y - 0.014, z - 0.014),
            (0.249, bolts[1].y - 0.01, bolts[1].z - 0.018), (0.262, bolts[1].y, bolts[1].z + 0.009),
        ], 0.007)
        cases.bolt((0.15, y, z), 1, 0.006)
