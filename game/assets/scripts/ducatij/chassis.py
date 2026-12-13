"""Crowned tyres, forged wheels, suspension, power unit, rearsets and dual exhaust."""

from math import sin, cos, tau, pi
from fabrication import (
    Panel,
    REAR,
    FRONT,
    NECK,
    rubber,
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
    rotation,
)


def wheel(parent, front):
    name = "Front" if front else "Rear"
    hub = FRONT if front else REAR
    _, radius, z = hub
    width = 0.061 if front else 0.098
    wheel = Panel(name + " wheel", parent, metal, hub)
    tread = Panel(name + " tyre", wheel, rubber, hub)
    profile = [
        (-0.74, 0.22),
        (-1, 0.243),
        (-1, radius - 0.037),
        (-0.84, radius - 0.017),
        (-0.52, radius - 0.005),
        (-0.19, radius),
        (0.19, radius),
        (0.52, radius - 0.005),
        (0.84, radius - 0.017),
        (1, radius - 0.037),
        (1, 0.243),
        (0.74, 0.22),
    ]
    tread.lathe(RUBBER, hub, [(width * x, r) for x, r in profile], 64)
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
        for i in range(24):
            a = tau * (i + 0.22 * s) / 24
            paths = [[], []]
            for f, r, da in (
                (0.14, radius, 0),
                (0.52, radius - 0.005, 0.026),
                (0.84, radius - 0.017, 0.094),
                (1, radius - 0.037, 0.125),
            ):
                for j, path in enumerate(paths):
                    b = a + da + j * 0.013
                    path.append(
                        (
                            s * f * (width + 0.0006),
                            radius + (r + 0.0006) * cos(b),
                            z + (r + 0.0006) * sin(b),
                        )
                    )
            tread.sheet(0x090D16, paths, Y)
        x = lip * s
        wheel.lathe(MILK, hub, [(x, 0.226), (x + s * 0.0022, 0.226), (x + s * 0.0022, 0.222), (x, 0.222)], 48)
        wheel.lathe(INK, hub, [(x, 0.221), (x + s * 0.0012, 0.221), (x + s * 0.0012, 0.216), (x, 0.216)], 48)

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

    for s in (-1, 1) if front else (1,):
        x = s * (0.068 if front else 0.044)
        r = 0.157 if front else 0.114
        wheel.lathe(
            ALLOY, (x, radius, z), [(-0.0028, r), (0.0028, r), (0.0028, r - 0.032), (-0.0028, r - 0.032)], 44
        )
        n_holes = 24 if front else 18
        for i in range(n_holes):
            a = i * tau / n_holes
            hole = r - 0.009 - (i % 2) * 0.012
            cy, cz = radius + hole * cos(a), z + hole * sin(a)
            wheel.rod(INK, (x - s * 0.0033, cy, cz), (x + s * 0.0033, cy, cz), 0.0036, 6)
        n_arms = 6 if front else 5
        for i in range(n_arms):
            a = i * tau / n_arms
            cy, cz = radius + (r - 0.031) * cos(a), z + (r - 0.031) * sin(a)
            wheel.rod(SLATE, (x, radius, z), (x, cy, cz), 0.011, 6)
            wheel.ring_band(GOLD_SHOCK, (x - 0.0055, cy, cz), (x + 0.0055, cy, cz), 0.0082, 0.0036, 10)
            wheel.rod(INK, (x - 0.006, cy, cz), (x + 0.006, cy, cz), 0.0034, 6)

    wheel.finish()
    tread.finish()
    return wheel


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
    steering.ring_band(TI_DARK, (0, 0.926, -1.118), (0, 0.942, -1.111), 0.023, 0.014, 16)
    steering.rod(INK, (0, 0.928, -1.118), (0, 0.943, -1.11), 0.014, 14)
    steering.rod(ALLOY, (0, 0.943, -1.11), (0, 0.955, -1.105), 0.006, 9)
    steering.box(INK, (0, 0.966, -1.101), (0.036, 0.026, 0.008), 0.003, rotation(0.39, "X"))
    steering.rod(CHROME, (0, 0.967, -1.098), (0, 0.969, -1.093), 0.006, 10)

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
    arm = Panel("Single-sided swingarm", parent, metal, (0, 0.443, -0.551))

    arm.blade(
        0x3E414F,
        -1,
        [
            (0.156, 0.282, 0.032),
            (0.156, 0.256, -0.048),
            (0.118, 0.314, -0.382),
            (0.108, 0.362, -0.566),
            (0.105, 0.492, -0.588),
            (0.152, 0.392, -0.118),
            (0.156, 0.372, 0.046),
        ],
        0.040,
    )
    arm.blade(
        0x272A35,
        -1,
        [
            (0.160, 0.296, -0.055),
            (0.130, 0.332, -0.355),
            (0.122, 0.378, -0.498),
            (0.120, 0.442, -0.492),
            (0.148, 0.374, -0.145),
            (0.158, 0.352, -0.048),
        ],
        0.006,
    )
    arm.pipe(
        ALLOY,
        [
            (-0.162, 0.318, 0.005),
            (-0.156, 0.354, -0.178),
            (-0.122, 0.414, -0.405),
            (-0.106, 0.448, -0.560),
        ],
        0.011,
        10,
    )
    arm.rod(SLATE, (-0.172, 0.318, 0), (0.064, 0.318, 0), 0.049, 20)
    arm.ring_band(TI_DARK, (-0.174, 0.318, 0), (-0.138, 0.318, 0), 0.058, 0.046, 20)
    arm.fastener((-0.158, 0.366, 0.034), (0, 0.6, 0.8), 0.005)
    arm.fastener((-0.158, 0.272, 0.034), (0, -0.6, 0.8), 0.005)
    arm.ring_band(GOLD_SHOCK, (0.056, 0.318, 0), (0.072, 0.318, 0), 0.032, 0.015, 16)
    arm.rod(INK, (0.048, 0.318, 0), (0.066, 0.318, 0), 0.014, 12)

    arm.box(RED, (0.044, 0.246, -0.074), (0.034, 0.046, 0.066), 0.009, rotation(-0.56, "X"))
    arm.box(INK, (0.044, 0.246, -0.074), (0.014, 0.050, 0.042), 0.003, rotation(-0.56, "X"))
    arm.bolt((0.060, 0.242, -0.064), 1, 0.0048)
    arm.bolt((0.060, 0.251, -0.086), 1, 0.0048)

    sx = -0.116
    arm.lathe(
        TI_LIGHT, (sx, 0.318, 0), [(-0.005, 0.112), (0.005, 0.112), (0.005, 0.086), (-0.005, 0.086)], 40
    )
    arm.lathe(SLATE, (sx, 0.318, 0), [(-0.007, 0.088), (0.007, 0.088), (0.007, 0.050), (-0.007, 0.050)], 28)
    for i in range(6):
        a = i * tau / 6
        cy, cz = 0.318 + 0.068 * cos(a), 0.068 * sin(a)
        arm.bolt((sx - 0.006, cy, cz), -1, 0.007)
    for i in range(28):
        a = i * tau / 28
        arm.rod(
            GOLD_RIM,
            (sx - 0.005, 0.318 + 0.111 * cos(a), 0.111 * sin(a)),
            (sx + 0.005, 0.318 + 0.111 * cos(a), 0.111 * sin(a)),
            0.0048,
            6,
        )

    top_a = (-0.116, 0.484, -0.548)
    top_b = (-0.116, 0.428, -0.005)
    bot_a = (-0.116, 0.402, -0.548)
    bot_b = (-0.116, 0.208, -0.005)
    for p0, p1 in ((top_a, top_b), (bot_a, bot_b)):
        arm.oval_tube(INK, [p0, p1], [(0.0065, 0.0055), (0.0065, 0.0055)], 8, guide=X)
        for dx in (-0.0072, 0.0072):
            arm.oval_tube(
                GOLD_RIM,
                [(p0[0] + dx, p0[1], p0[2]), (p1[0] + dx, p1[1], p1[2])],
                [(0.0022, 0.0068), (0.0022, 0.0068)],
                6,
                guide=X,
            )
    wrap_pts = [(-0.116, 0.318 + 0.111 * cos(a), 0.111 * sin(a)) for a in [i * pi / 10 for i in range(11)]]
    arm.oval_tube(GOLD_RIM, wrap_pts, [(0.0095, 0.0062)] * len(wrap_pts), 8, guide=X, close=False)

    arm.use(carbon)
    arm.blade(
        CARBON_DEEP,
        -1,
        [
            (0.130, 0.448, -0.030),
            (0.130, 0.456, -0.360),
            (0.124, 0.514, -0.358),
            (0.126, 0.492, -0.088),
        ],
        0.008,
    )
    arm.blade(
        CARBON_DEEP,
        -1,
        [
            (0.124, 0.194, -0.068),
            (0.122, 0.208, -0.188),
            (0.122, 0.252, -0.172),
            (0.124, 0.236, -0.088),
        ],
        0.007,
    )
    arm.rod(CARBON_DEEP, (-0.134, 0.401, -0.215), (0, 0.548, -0.278), 0.013, 10)
    hugger = []
    for i in range(15):
        t = i / 14
        b = -0.10 + t * 1.42
        w_scale = 1.0 - 0.18 * (t**2)
        row = []
        for j in range(11):
            phi = (j / 10 - 0.5) * pi
            r = 0.334 + 0.018 * (cos(phi) ** 0.7) + 0.004 * (cos(phi) ** 4)
            row.append((0.112 * w_scale * sin(phi), 0.318 + r * cos(b), -r * sin(b)))
        hugger.append(row)
    arm.shell_patch(CARBON_DEEP, hugger, thickness=0.0065, out=(0, 1, -0.4))
    arm.use(metal)
    arm.fastener((-0.114, 0.464, -0.228), (-1, 0.2, 0), 0.0045)
    arm.fastener((-0.114, 0.432, -0.122), (-1, 0.2, 0), 0.0045)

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
            ((0.618, -0.546), (0.838, -0.012)),
            ((0.742, -0.412), (0.836, -0.004)),
            ((0.708, -0.328), (0.790, -0.204)),
            ((0.708, -0.328), (0.742, -0.412)),
        ]:
            frame.rod(RED, (x, *a), (x, *b), 0.0175, 10)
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

    shock_bot = Vector((0, 0.424, -0.376))
    shock_top = Vector((0, 0.752, -0.474))
    s_axis = (shock_top - shock_bot).normalized()
    cases.box(ALLOY, shock_bot, (0.044, 0.034, 0.046), 0.007)
    cases.box(SLATE, shock_top, (0.046, 0.036, 0.042), 0.007)
    cases.rod(CHROME, shock_bot, shock_top, 0.015, 14)
    cases.rod(INK, shock_bot + s_axis * 0.025, shock_bot + s_axis * 0.068, 0.024, 14)
    cases.rod(ALLOY, shock_bot + s_axis * 0.215, shock_top - s_axis * 0.015, 0.030, 16)
    cases.ring_band(ALLOY, shock_bot + s_axis * 0.056, shock_bot + s_axis * 0.074, 0.052, 0.025, 18)
    cases.ring_band(RED, shock_bot + s_axis * 0.276, shock_bot + s_axis * 0.290, 0.053, 0.030, 18)
    cases.ring_band(GOLD_SHOCK, shock_bot + s_axis * 0.291, shock_bot + s_axis * 0.303, 0.051, 0.030, 18)
    s_u = s_axis.cross(X).normalized()
    s_v = s_axis.cross(s_u).normalized()
    coil_pts = []
    n_coil = 104
    for i in range(n_coil):
        t = i / (n_coil - 1)
        ang = t * tau * 7.5
        c = shock_bot + s_axis * (0.072 + t * 0.208)
        coil_pts.append(c + (s_u * cos(ang) + s_v * sin(ang)) * 0.046)
    cases.pipe(GOLD_SHOCK, coil_pts, 0.0086, 7)

    res_a = (0.074, 0.618, -0.452)
    res_b = (0.074, 0.728, -0.484)
    cases.rod(GOLD_SHOCK, res_a, res_b, 0.022, 16)
    cases.rod(INK, (0.074, 0.728, -0.484), (0.074, 0.742, -0.488), 0.023, 14)
    cases.rod(ANOD_BLUE, (0.074, 0.742, -0.488), (0.074, 0.750, -0.491), 0.011, 10)
    cases.rod(SLATE, (0.022, 0.708, -0.466), (0.072, 0.708, -0.478), 0.012, 8)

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

    mid_path = [
        (0, 0.208, -0.78),
        (0, 0.232, -0.47),
        (0.125, 0.246, -0.352),
        (0.170, 0.296, -0.276),
        (0.182, 0.342, -0.230),
    ]
    cases.tube(TITANIUM, mid_path, [0.052, 0.060, 0.044, 0.036, 0.033], 14)
    cases.ring_band(BRONZE, (0.130, 0.252, -0.342), (0.145, 0.264, -0.324), 0.047, 0.039, 14)

    for i in range(2):
        cx = 0.176 + i * 0.020
        cy = 0.308 + i * 0.078
        p_in = Vector((cx - 0.008, cy - 0.008, -0.262))
        p_mid1 = Vector((cx, cy + 0.018, -0.202))
        p_mid2 = Vector((cx + 0.004, cy + 0.098, -0.010))
        p_end = Vector((cx + 0.005, cy + 0.112, 0.024))
        cases.oval_tube(
            TI_LIGHT,
            [p_in, p_mid1, p_mid2, p_end],
            [(0.028, 0.029), (0.041, 0.044), (0.039, 0.042), (0.034, 0.037)],
            18,
            guide=X,
        )
        c_dir = (p_end - p_mid1).normalized()
        c_band_a = p_mid1 + c_dir * 0.105
        c_band_b = p_mid1 + c_dir * 0.128
        cases.ring_band(SLATE, c_band_a, c_band_b, 0.044, 0.039, 18)
        cases.ring_band(BRONZE, p_mid1 - c_dir * 0.008, p_mid1 + c_dir * 0.006, 0.042, 0.036, 18)
        cases.use(carbon)
        cap_a = p_end - c_dir * 0.032
        cap_b = p_end + c_dir * 0.014
        cases.ring_band(CARBON_DEEP, cap_a, cap_b, 0.040, 0.027, 18, tip_out=0.034, tip_in=0.025)
        cases.use(metal)
        cases.ring_band(CHROME, cap_b - c_dir * 0.008, cap_b + c_dir * 0.008, 0.0265, 0.0225, 18)
        cases.ring_band(SLATE, cap_a, cap_b - c_dir * 0.004, 0.0225, 0.0195, 16)
        cases.rod(INK, cap_a - c_dir * 0.020, cap_b - c_dir * 0.010, 0.0215, 16)

    cases.pipe(
        SLATE,
        [
            (0.132, 0.754, -0.215),
            (0.172, 0.592, -0.155),
            (0.196, 0.456, -0.106),
        ],
        0.0085,
        8,
    )
    cases.pipe(
        SLATE,
        [
            (0.132, 0.717, -0.306),
            (0.174, 0.568, -0.192),
            (0.196, 0.456, -0.106),
        ],
        0.0075,
        8,
    )
    cases.bolt((0.146, 0.754, -0.215), 1, 0.0055)
    cases.bolt((0.146, 0.717, -0.306), 1, 0.0055)
    cases.bolt((0.202, 0.456, -0.106), 1, 0.0062)
    cases.bolt((0.184, 0.378, -0.106), 1, 0.0055)
    cases.rod(SLATE, (0.196, 0.456, -0.106), (0.178, 0.378, -0.106), 0.0075, 8)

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


LEMON_COIL = GOLD_SHOCK
