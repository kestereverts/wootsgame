"""Pressed body panels, tyre profiles, service fittings and the grain tank."""

from math import cos, sin, tau, pi
from mathutils import Vector
from geometry import Part, rotation, STEEL, IRON, GOLD, EDGE, BLACK, YELLOW, trim, coating, cereal

SHADOW, BRASS = 0x141819, 0xB28740


def agricultural_tyre(part, x, radius, z, width):
    s = 1 if x > 0 else -1
    centre = Vector((x, radius, z))

    def point(u, r, a):
        return centre + Vector((s * width * u, radius * r * cos(a), radius * r * s * sin(a)))

    def profile(col, sections, n=36):
        part.stack(col, [[point(u, r, tau * j / n) for j in range(n)] for u, r in sections])

    profile(
        0x282728,
        [
            (-0.48, 0.5),
            (-0.513, 0.639),
            (-0.481, 0.827),
            (-0.397, 0.906),
            (-0.32, 0.923),
            (0.31, 0.923),
            (0.405, 0.904),
            (0.469, 0.829),
            (0.513, 0.692),
            (0.509, 0.543),
            (0.495, 0.472),
        ],
    )
    for i in range(19):
        for h in (-1, 1):
            rows = []
            for u, base, peak in [
                (-0.028, 0.913, 0.989),
                (0.053, 0.91, 1),
                (0.34, 0.901, 0.993),
                (0.46, 0.812, 0.902),
            ]:
                angle = tau * (i + 0.22 * h) / 19 + 0.649 * u - 0.47 * u * u
                rows.append(
                    [
                        point(u * h, r, angle + offset * h)
                        for r, offset in [(base, -0.069), (base, 0.069), (peak, 0.041), (peak, -0.041)]
                    ]
                )
            part.stack(0x393631, [r[::-1] for r in rows])

    for r in (0.565, 0.618, 0.769):
        profile(0x33302E, [(0.492, r + 0.007), (0.519, r + 0.005), (0.52, r - 0.004), (0.494, r - 0.006)])
    profile(
        0xBD791F,
        [(0.482, 0.51), (0.529, 0.518), (0.548, 0.513), (0.548, 0.487), (0.516, 0.473), (0.511, 0.37)],
    )
    profile(0xE2B863, [(0.511, 0.385), (0.514, 0.446), (0.526, 0.442), (0.551, 0.364), (0.583, 0.251)])
    profile(0x5C4E3D, [(0.584, 0.23), (0.588, 0.217)], 20)
    profile(0xB57216, [(0.582, 0.146), (0.618, 0.143), (0.643, 0.114)], 18)
    profile(0xD4A153, [(0.643, 0.099), (0.649, 0.092)], 16)
    for i in range(10):
        a = tau * i / 10
        part.rod(0x3E362E, point(0.584, 0.187, a), point(0.608, 0.187, a), 0.022, 6)
        part.rod(0x493620, point(0.523, 0.409, a), point(0.53, 0.409, a), 0.027, 8)
    for i in range(8):
        a = tau * (i / 8 + 0.007)
        part.box(0x393531, point(0.515, 0.682, a), (0.01, 0.033, 0.107), rot=rotation(a * s, "X"))


def rear_shell():
    hood = Part("Engine panels", surface=coating)

    def ring(z, w, bottom, top, r, lean):
        for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for j in range(5):
                a = (i + j / 4) * pi / 2
                y = (top - r if sy > 0 else bottom + r) + r * sin(a)
                t = (y - bottom) / (top - bottom)
                yield ((sx * (w - r) + r * cos(a)) * (1 - 0.072 * t), y, z - t * lean)

    def shell(paint, *rows):
        hood.stack(paint, [list(ring(*row)) for row in rows])

    shell(
        YELLOW,
        (0.7, 1.51, 1.72, 3.54, 0.21, 0.03),
        (0.79, 1.617, 1.7, 3.61, 0.24, 0.05),
        (2.13, 1.646, 1.727, 3.665, 0.264, 0.04),
        (2.6, 1.663, 1.76, 3.65, 0.276, 0.066),
        (3.99, 1.692, 1.862, 3.6, 0.245, 0.09),
        (4.66, 1.706, 1.779, 3.548, 0.236, 0.13),
    )
    shell(SHADOW, (4.655, 1.69, 1.81, 3.53, 0.237, 0.129), (4.705, 1.69, 1.808, 3.525, 0.237, 0.13))
    shell(
        YELLOW,
        (4.696, 1.706, 1.773, 3.54, 0.227, 0.138),
        (4.838, 1.728, 1.654, 3.542, 0.204, 0.171),
        (5.394, 1.685, 1.631, 3.52, 0.185, 0.294),
        (5.515, 1.623, 1.636, 3.50, 0.132, 0.304),
        (5.579, 1.565, 1.653, 3.442, 0.105, 0.311),
        (5.598, 1.511, 1.689, 3.407, 0.09, 0.307),
    )
    shell(
        0xD89212,
        (2.43, 1.29, 3.51, 3.804, 0.127, 0.032),
        (3.105, 1.337, 3.52, 3.892, 0.178, 0.099),
        (4.303, 1.226, 3.499, 3.767, 0.118, 0.185),
        (4.356, 1.18, 3.462, 3.713, 0.094, 0.18),
    )
    hood.finish()

    grille = Part("Cooling pack", surface=trim)
    lean = rotation(-0.177, "X")

    def plate(col, x, y, w, h, depth, lift, bevel=0):
        grille.box(col, (x, y, 5.599 - (y - 1.689) * 0.178 + lift), (w, h, depth), bevel, lean)

    plate(0x875207, 0, 2.656, 2.034, 1.155, 0.081, 0.013, 0.039)
    plate(SHADOW, 0, 2.648, 1.963, 1.102, 0.074, 0.026, 0.032)
    for i in range(18):
        x = (i - 8.5) * 0.10
        plate(0x343633, x, 2.65, 0.013, 1.069, 0.018, 0.076)
    for i in range(6):
        y = 2.136 + i * 0.197
        plate(0x99600B, 0, y, 2.023, 0.099, 0.098, 0.091, 0.022)
        plate(0xEB9F13, 0, y + 0.024, 2.018, 0.059, 0.044, 0.137, 0.015)
        plate(EDGE, 0, y + 0.056, 1.99, 0.012, 0.05, 0.103)
    for s in (-1, 1):
        for y in (2.029, 3.269):
            z = 5.61 - 0.178 * (y - 1.69)
            grille.rod(0x9C721F, (s * 1.092, y, z - 0.025), (s * 1.092, y, z + 0.006), 0.022, 6)
        plate(BLACK, s * 1.288, 1.872, 0.438, 0.226, 0.069, 0.025, 0.031)
        plate(0x601711, s * 1.288, 1.876, 0.398, 0.176, 0.04, 0.063, 0.017)
        for i, col in enumerate((0xDD1709, 0xF41F0B, 0xFF870A)):
            plate(col, s * (1.16 + i * 0.129), 1.876, 0.118, 0.14, 0.026, 0.089, 0.009)
            for k in (-1, 0, 1):
                plate(
                    0xFF6550 if i < 2 else 0xFFAD2C,
                    s * (1.16 + i * 0.129),
                    1.889 + k * 0.034,
                    0.107,
                    0.005,
                    0.01,
                    0.101,
                )
        plate(BRASS, s * 1.258, 2.611, 0.025, 1.139, 0.014, 0.006)
        for y in (2.061, 3.149):
            plate(IRON, s * 1.262, y, 0.158, 0.079, 0.059, 0.019, 0.018)
            plate(STEEL, s * 1.264, y + 0.009, 0.067, 0.028, 0.034, 0.054)
        for i in range(10):
            plate(0xD18A16, s * 1.4, 2.199 + i * 0.082, 0.096, 0.018, 0.02, 0.012)
    grille.finish()


def hopper():
    tank = Part("Tank frame", surface=trim)
    for s in (-1, 1):
        tilt = rotation(0.331 * s, "X")
        tank.box(0x272727, (0, 3.904, 1.47 + s * 1.122), (3.17, 0.816, 0.087), 0.038, tilt)
        tank.box(0x121414, (0, 4.283, 1.467 + s * 1.261), (3.426, 0.078, 0.115), 0.029)
        tank.box(0x393733, (s * 1.549, 3.922, 1.47), (0.085, 0.781, 2.488), 0.032, rotation(-s * 0.294, "Z"))
        tank.box(BLACK, (s * 1.672, 4.283, 1.47), (0.097, 0.081, 2.55), 0.024)
        for j in range(5):
            x = (j - 2) * 0.7
            tank.box(0x454239, (x, 3.899, 1.47 + s * 1.178), (0.052, 0.79, 0.038), rot=tilt)
            tank.box(0x918676, (x, 3.714, 1.47 + s * 1.143), (0.149, 0.067, 0.092))
        for end in (-1, 1):
            tank.rod(
                STEEL, (s * 1.572, 4.244, 1.47 + end * 1.172), (s * 0.748, 3.693, 1.42 + end * 0.36), 0.033
            )
    tank.box(0x483825, (0, 3.574, 1.47), (2.981, 0.18, 2.219))
    tank.finish()
    fill = Part("Grain bin", (0, 3.67, 1.47), cereal)
    fill.box(0xC89947, (0, 3.82, 1.47), (2.92, 0.309, 2.047))
    for j in range(3):
        fill.ball(0xDDA849, ((j - 1) * 0.84, 3.929, 1.47), (0.61, 0.237, 1.04), 12)
    fill.finish()


def registration(parts):
    parts.box(0x292524, (0, 1.46, 5.35), (0.724, 0.208, 0.11), 0.016)
    parts.box(0xFFD351, (0, 1.46, 5.41), (0.686, 0.176, 0.02))

    # Stamped outlines in millimetres. Keep both feet of the W distinct in the chase view.
    def stamp(x, outline):
        parts.stack(BLACK, [
            [((x + u) / 1000, 1.46 + v / 1000, z) for u, v in outline]
            for z in (5.42, 5.425)
        ])

    stamp(-207, [
        (-88, 65), (-59, -65), (-25, -65), (0, 14), (25, -65), (59, -65),
        (88, 65), (56, 65), (40, -20), (15, 65), (-15, 65), (-40, -20), (-56, 65),
    ])

    def rim(x, w, h, cut, z):
        return parts.ring(BLACK, [
            ((x + u) / 1000, 1.46 + v / 1000, z) for u, v in (
                (w, h - cut), (w - cut, h), (cut - w, h), (-w, h - cut),
                (-w, cut - h), (cut - w, -h), (w - cut, -h), (w, cut - h),
            )
        ])

    for x in (-37, 94):
        edge = rim(x, 52, 65, 20, 5.425)
        inside = rim(x, 24, 38, 9, 5.425)
        parts.join(rim(x, 52, 65, 20, 5.42), edge)
        parts.join(edge, inside)
        parts.join(inside, rim(x, 24, 38, 9, 5.42))
    stamp(226, [(-56, 65), (-56, 37), (-15, 37), (-15, -65),
                (15, -65), (15, 37), (56, 37), (56, 65)])


def fittings():
    parts = Part("Service fittings", surface=trim)
    for s in (-1, 1):
        for x in (0.37, 0.86):
            parts.box(IRON, (s * x, 1.31, 4.016), (0.148, 0.37, 2.489), 0.053)
            parts.rod(BLACK, (s * x, 1.29, 4.478), (s * x, 1.018, 5.206), 0.076, 10)
            parts.rod(STEEL, (s * x, 1.018, 5.206), (s * x, 1.281, 5.355), 0.048, 10)
        parts.box(0x30291D, (s * 1.117, 1.37, 5.166), (0.209, 0.419, 0.158), 0.039)
        parts.box(0x383528, (s * 1.125, 1.29, 5.244), (0.12, 0.134, 0.059))
        for i in range(4):
            path = [
                (s * (0.325 + i * 0.065), 1.49, 4.8),
                (s * (0.461 + i * 0.059), 1.223, 4.87),
                (s * (0.77 + i * 0.066), 1.069, 4.358),
                (s * 1.146, 1.235, 3.54 + i * 0.056),
            ]
            parts.tube(0x2F2920, path, [0.024] * 4, 6)
        for z in (2.18, 3.36, 4.54):
            parts.box(0x7A4A0C, (s * 1.657, 2.762, z), (0.031, 1.329, 0.017), rot=rotation(0.061 * s, "Z"))
            parts.box(BLACK, (s * 1.674, 2.05, z - 0.064), (0.031, 0.063, 0.151))
        parts.box(0x191E1F, (s * 1.629, 2.739, 3.456), (0.076, 0.572, 2.158), 0.032, rotation(0.065 * s, "Z"))
        for j in range(18):
            parts.box(
                0x505150,
                (s * 1.688, 2.739, 2.562 + j * 0.103),
                (0.041, 0.47, 0.026),
                rot=rotation(0.154, "X"),
            )
        parts.box(EDGE, (s * 1.667, 2.371, 3.503), (0.056, 0.067, 2.279))
        parts.box(0x66542E, (s * 1.642, 2.306, 3.49), (0.104, 0.021, 2.227))
        parts.rod(0x4C4032, (s * 0.54, 0.843, 3.57), (s * 1.31, 0.843, 3.57), 0.138, 14)
        parts.rod(0x262528, (s * 0.46, 1.04, 0), (s * 1.43, 1.04, 0), 0.228)
        parts.box(GOLD, (s * 1.49, 1.945, 3.53), (0.872, 0.112, 1.61), 0.051)
        parts.box(0x3A3128, (s * 1.5, 1.873, 3.56), (0.855, 0.061, 1.66))
        parts.box(YELLOW, (s * 1.506, 2.333, 0), (1.064, 0.118, 2.22), 0.056)
        parts.box(0x29251D, (s * 1.483, 2.25, -0.02), (1.047, 0.082, 2.244), 0.036)
        parts.rod(0x907952, (s * 0.634, 1.237, 4.035), (s * 0.672, 0.947, 4.436), 0.033, 6)
        for i in range(7):
            parts.rod(
                0x665642,
                (s * 1.439, 3.282, 2.988 + i * 0.178),
                (s * 1.489, 3.289, 3.07 + i * 0.178),
                0.034,
                6,
            )
        for i in range(4):
            parts.box(
                0xE2B633, (s * 1.626, 2.79, 1.337 + i * 0.164), (0.059, 0.36, 0.069), rot=rotation(0.39, "X")
            )
        parts.box(0x7D4A15, (s * 0.762, 1.417, 5.335), (0.184, 0.156, 0.116), 0.015)
        parts.rod(0x413C31, (s * 0.762, 1.417, 5.376), (s * 0.762, 1.417, 5.43), 0.036, 6)
        parts.rod(0x4A4945, (s * 0.4, 0.858, 3.57), (s * 1.038, 1.567, 3.08), 0.068, 9)
        parts.rod(0x9E9B91, (s * 0.739, 1.22, 3.31), (s * 1.071, 1.584, 3.058), 0.044, 10)
    parts.box(0x90490C, (0, 1.41, 4.261), (2.369, 0.478, 2.088), 0.099)
    parts.box(IRON, (0, 1.154, 4.52), (2.122, 0.259, 1.139), 0.049)
    parts.box(0x433925, (0, 1.045, 5.031), (2.162, 0.223, 0.126), 0.051)
    for i in range(-5, 6):
        parts.box(0x302E2A, (i * 0.181, 1.076, 5.17), (0.17, 0.18, 0.052), rot=rotation(-0.327, "X"))
    registration(parts)
    parts.rod(STEEL, (1.243, 3.694, 2.931), (1.243, 3.754, 2.931), 0.143, 16)
    stack = Part("Exhaust stack", (1.243, 3.724, 2.931), trim)
    stack.rod(IRON, (1.243, 2.94, 2.931), (1.243, 4.139, 2.931), 0.132, 18)
    stack.tube(
        BLACK,
        [(1.243, 4.123, 2.931), (1.243, 4.235, 2.96), (1.243, 4.309, 3.05), (1.243, 4.358, 3.224)],
        [0.114] * 4,
        16,
    )
    stack.finish()
    for i in range(7):
        y = 0.39 + i * 0.307
        parts.box(STEEL, (-1.823, y, 1.516), (0.519, 0.048, 0.555))
        for j in range(6):
            parts.box(IRON, (-1.887, y + 0.025, 1.308 + j * 0.084), (0.331, 0.018, 0.026))
    for z in (1.23, 1.81):
        parts.rod(0xBD791F, (-2.044, 0.24, z), (-2.044, 2.341, z), 0.041)
        parts.tube(
            YELLOW,
            [(-2.044, 2.14, z), (-2.044, 2.912, z), (-2.028, 3.006, z), (-1.98, 3.067, z), (-1.48, 3.067, z)],
            [0.034] * 5,
        )
    parts.finish()


def auger():
    pipe = Part("Pipe", (-1.39, 3.414, 0.33))
    pipe.rod(GOLD, (-1.39, 2.94, 0.33), (-1.39, 3.61, 0.33), 0.306, 18)
    pipe.rod(YELLOW, (-1.39, 3.481, 0.33), (-1.39, 4.17, 5.74), 0.217, 32)
    for t in (1.12, 3.68, 5.255):
        y = 3.481 + 0.12736 * (t - 0.33)
        pipe.rod(BLACK, (-1.39, y, t), (-1.39, y + 0.013, t + 0.104), 0.228, 24)
        pipe.rod(0xD4A237, (-1.39, y + 0.002, t + 0.016), (-1.39, y + 0.011, t + 0.088), 0.237, 24)
        pipe.box(IRON, (-1.621, y, t + 0.05), (0.047, 0.094, 0.084))
    pipe.tube(
        YELLOW,
        [(-1.39, 4.141, 5.537), (-1.39, 4.134, 5.653), (-1.39, 4.093, 5.711), (-1.39, 3.965, 5.742)],
        [0.221, 0.225, 0.229, 0.231],
        24,
    )
    pipe.rod(0x332D23, (-1.39, 3.985, 5.74), (-1.39, 3.747, 5.74), 0.231, 24, 0.248)
    for j in range(5):
        h = 3.787 + j * 0.04
        pipe.rod(0x181A17, (-1.39, h, 5.74), (-1.39, h + 0.019, 5.74), 0.254 - j * 0.002, 18)
    pipe.rod(BLACK, (-1.39, 3.738, 5.74), (-1.39, 3.746, 5.74), 0.217, 18)
    pipe.finish()
