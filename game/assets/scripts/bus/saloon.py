"""Floors, passenger equipment and inward swinging doors."""

from math import pi
from parts import (
    Piece,
    X,
    Y,
    Z,
    AXLES,
    DOORS,
    FLOOR,
    SEAL,
    DARK,
    IRON,
    RIM,
    PETROL,
    GOLD,
    RED,
    LEMON,
    trim,
    metal,
    paint,
    rubber,
    light,
    pane,
    seat,
    lens,
    drive,
)


def vestibule(body, ctrl, front):
    s = DOORS[0 if front else 1]
    name = "Front" if front else "Rear"
    p = Piece(name + " · threshold", body, trim, (1.275, 0.32, s))
    p.box(DARK, (1.168, 2.553, s), (0.112, 0.360, 1.350))
    p.box(0xE2D8BF, (1.086, 2.566, s), (0.082, 0.356, 1.35))
    p.use(light).box(LEMON, (1.138, 2.37, s), (0.044, 0.014, 0.525))
    p.use(metal).box(IRON, (1.183, 0.264, s), (0.166, 0.108, 1.348))
    p.use(paint).box(GOLD, (1.251, 0.295, s), (0.048, 0.05, 1.339))
    p.use(metal).box(RIM, (1.032, 0.321, s), (0.032, 0.003, 1.26))
    p.use(rubber)
    for i in range(5):
        p.box(SEAL, (1.135 - i * 0.024, 0.321, s), (0.013, 0.0025, 1.25))
    for sign in (-1, 1):
        p.use(rubber).box(DARK, (1.236, 1.354, s + sign * 0.668), (0.088, 2.068, 0.017))
        p.use(trim).box(0x525250, (1.182, 1.35, s + sign * 0.69), (0.103, 2.06, 0.04))
        p.use(metal).rod(IRON, (1.24, 0.317, s + sign * 0.63), (1.24, 0.34, s + sign * 0.63), 0.023)
        p.rod(IRON, (1.24, 2.34, s + sign * 0.63), (1.24, 2.398, s + sign * 0.63), 0.023)
        p.use(paint).pipe(
            GOLD,
            [
                (1.119, 0.32, s + 0.751 * sign),
                (1.119, 1.16, s + 0.751 * sign),
                (1.1, 1.26, s + 0.751 * sign),
                (0.992, 1.32, s + 0.751 * sign),
                (0.758, 1.32, s + 0.751 * sign),
                (0.706, 1.293, s + 0.751 * sign),
                (0.68, 1.219, s + 0.751 * sign),
                (0.68, 0.32, s + 0.751 * sign),
            ],
            0.018,
            8,
        )
    p.finish()


def leaf(parent, ctrl, front, sign, template):
    s = DOORS[0 if front else 1]
    label = ("Front" if front else "Rear") + " door"
    name = label + (" A" if sign < 0 else " B")
    pivot = (1.244, 0.32, s + 0.63 * sign)
    if template:
        obj = template.copy(name, parent, pivot)
    else:
        p = Piece(name, parent, rubber, pivot)
        for z in (0.032, 0.601):
            p.box(SEAL, (1.244, 1.347, s + sign * z), (0.044, 2.023, 0.056))
        for y in (0.378, 2.313):
            p.box(SEAL, (1.244, y, s + sign * 0.316), (0.046, 0.089, 0.605))
        p.box(DARK, (1.244, 1.304, s + sign * 0.316), (0.044, 0.041, 0.604))
        p.use(pane)
        for y in (0.844, 1.799):
            p.quad(
                0x628596,
                (1.248, y - 0.45, s + sign * 0.316 - 0.259),
                (1.248, y + 0.45, s + sign * 0.316 - 0.259),
                (1.248, y + 0.45, s + sign * 0.316 + 0.259),
                (1.248, y - 0.45, s + sign * 0.316 + 0.259),
            )
        p.use(metal)
        p.box(IRON, (1.244, 0.348, s + sign * 0.316), (0.048, 0.019, 0.607))
        p.box(IRON, (1.244, 2.326, s + sign * 0.317), (0.05, 0.031, 0.607))
        p.box(0x6D7072, (1.224, 0.402, s + sign * 0.316), (0.006, 0.045, 0.520))
        p.use(rubber).box(DARK, (1.258, 1.347, s + sign * 0.0055), (0.016, 2.018, 0.003))
        p.use(paint).pipe(
            GOLD,
            [
                (1.232, 1.222, s + 0.052 * sign),
                (1.186, 1.222, s + 0.112 * sign),
                (1.181, 1.464, s + 0.411 * sign),
                (1.222, 1.498, s + 0.468 * sign),
            ],
            0.014,
            7,
        )
        p.use(trim).rod(DARK, (1.225, 1.299, s + 0.109 * sign), (1.266, 1.299, s + 0.109 * sign), 0.057, 14)
        p.use(lens).rod(GOLD, (1.266, 1.299, s + 0.109 * sign), (1.27, 1.299, s + 0.109 * sign), 0.043, 14)
        p.use(rubber).rod(SEAL, (1.27, 1.299, s + 0.109 * sign), (1.272, 1.299, s + 0.109 * sign), 0.027, 12)
        template = p.finish()
        obj = p.obj
    drive(obj, "rotation_euler", f"v*{sign * pi / 2}", {"v": (ctrl, label)}, 2)
    return template


def floor(body, front):
    lo, hi = (0.302, 9.65) if front else (11.25, 17.705)
    p = Piece(("Front" if front else "Rear") + " · low floor", body, trim)
    if front:
        p.box(FLOOR, (0, 0.27, 0.231), (2.116, 0.1, 0.142))
    p.box(FLOOR, (0, 0.27, (lo + hi) / 2), (1.062, 0.1, hi - lo))
    p.use(rubber).box(DARK, (0, 0.202, (lo + hi) / 2), (0.858, 0.05, hi - lo - 0.1))
    start = lo
    for axle in AXLES[:2] if front else AXLES[2:]:
        for sign in (-1, 1):
            width = 0.54 if axle == AXLES[0] else 0.608
            p.use(trim).box(
                FLOOR, (sign * 0.869, 0.27, (start + axle - 0.65) / 2), (0.68, 0.1, axle - 0.65 - start)
            )
            p.box(FLOOR, (sign * (width + 0.529) / 2, 0.27, axle), (width - 0.529, 0.1, 1.3))
            p.use(rubber).box(SEAL, (sign * width, 0.715, axle), (0.022, 0.884, 1.295))
            p.use(trim).panel(
                0x89877E,
                (sign * (width + 1.235) / 2, 1.17, axle),
                1.31,
                1.238 - width,
                0.059,
                0.068,
                Z,
                sign * X,
                3,
                0.012,
            )
            for d in (-1, 1):
                p.use(trim).box(
                    0x676863,
                    (sign * (width + 1.224) / 2, 0.739, axle + d * 0.642),
                    (1.226 - width, 0.82, 0.018),
                )
                p.use(metal).box(IRON, (sign * 0.94, 0.284, axle + d * 0.645), (0.54, 0.117, 0.012))
            p.use(trim).box(0xB6AB94, (sign * 1.164, 1.219, axle), (0.133, 0.078, 1.34))
        start = axle + 0.65
    for sign in (-1, 1):
        p.use(trim).box(FLOOR, (sign * 0.869, 0.27, (start + hi) / 2), (0.68, 0.1, hi - start))
        p.use(rubber).box(0x43403A, (sign * 0.403, 0.320, (lo + hi) / 2), (0.012, 0.002, hi - lo))
        p.use(trim).box(0xB9AA94, (sign * 0.926, 2.734, (lo + hi) / 2), (0.516, 0.128, hi - lo))
        p.use(metal).box(IRON, (sign * 0.695, 2.659, (lo + hi) / 2), (0.05, 0.022, hi - lo - 0.1))
        for i in range(5 if front else 3):
            s = (1.445 if front else 12.21) + 1.768 * i
            p.use(light).panel(0xFFE0A7, (sign * 0.91, 2.668, s), 0.098, 1.24, 0.012, 0.029, X, Z, 2)
            p.use(trim).box(IRON, (sign * 1.101, 2.665, s), (0.073, 0.017, 0.302))
    if not front:
        p.use(trim).box(0x5D6060, (0, 0.69, 16.842), (2.31, 0.739, 2.04))
        p.box(0x565855, (0, 1.15, 17.437), (2.277, 0.427, 0.76))
        p.box(0x3D4447, (0, 0.90, 17.778), (2.033, 0.8, 0.24))
        for i in range(3):
            p.box(FLOOR, (0, 0.41 + 0.199 * i, 15.87 + i * 0.236), (0.937, 0.19, 0.272))
            p.use(paint).box(GOLD, (0, 0.502 + 0.199 * i, 15.74 + i * 0.236), (0.932, 0.018, 0.02))
    p.finish()


def chair(parent, centre, where):
    x, h, z = centre
    p = Piece("Seat 01", parent, seat, centre, where)
    p.panel(PETROL, (x, h, z), 0.398, 0.439, 0.104, 0.067, X, -Z, 3, 0.026)
    p.use(trim).panel(0x26373C, (x, h - 0.058, z), 0.404, 0.445, 0.062, 0.047, X, -Z, 2)
    p.use(seat)
    up = (Y + 0.094 * Z).normalized()
    p.panel(PETROL, (x, h + 0.332, z + 0.184), 0.404, 0.673, 0.084, 0.093, X, up, 3, 0.02)
    p.use(trim).panel(0x344348, (x, h + 0.338, z + 0.234), 0.404, 0.675, 0.048, 0.095, X, up, 3)
    p.pipe(
        0x647071,
        [
            (x - 0.125, h + 0.658, z + 0.264),
            (x - 0.123, h + 0.726, z + 0.265),
            (x - 0.084, h + 0.749, z + 0.266),
            (x + 0.084, h + 0.749, z + 0.266),
            (x + 0.123, h + 0.726, z + 0.265),
            (x + 0.125, h + 0.658, z + 0.264),
        ],
        0.016,
        7,
    )
    for row in range(5):
        for i in range(3):
            u, v = (i - 1) * 0.112 + 0.018 * (row % 2), 0.128 + row * 0.108
            a = X * (x + u) + Y * (h + v) + Z * (z + 0.139 + (v - 0.332) * 0.094)
            p.quad(
                0xC78D44 if (row + i) % 3 else 0xE5D4B3,
                a,
                a + X * 0.028 + up * 0.012,
                a + X * 0.028 + up * 0.022,
                a + up * 0.01,
            )
    for row in range(2):
        for i in range(3):
            ux = (i - 1) * 0.115 + 0.02 * row
            vz = z - 0.08 + row * 0.14
            a = X * (x + ux) + Y * (h + 0.054) + Z * vz
            p.quad(
                0xC78D44 if (row + i) % 2 else 0xE5D4B3,
                a,
                a + X * 0.028 - Z * 0.012,
                a + X * 0.028 - Z * 0.024,
                a - Z * 0.012,
            )
    for j in range(3):
        q = X * (x - 0.06) + Y * (h + 0.469 - 0.047 * j) + Z * (z + 0.272 - 0.00445 * j)
        p.use(trim).quad(0x141E25, q, q + X * 0.12, q + X * 0.12 + up * 0.013, q + up * 0.013)
    p.use(metal).box(IRON, (x, h - 0.121, z), (0.124, 0.091, 0.205))
    p.box(IRON, (x, h - 0.257, z), (0.054, 0.307, 0.083))
    return p.finish()


def tip_seat(parent, ctrl, where, z, index):
    p = Piece(f"Tip bracket {index}", parent, trim, (-1.04, 0.726, z), where)
    p.panel(0x33404A, (-1.135, 1.068, z), 0.427, 0.659, 0.073, 0.065, Z, Y, 3)
    p.use(seat).panel(PETROL, (-1.092, 1.081, z), 0.409, 0.61, 0.056, 0.061, Z, Y, 3, 0.019)
    p.use(metal).rod(IRON, (-1.024, 0.726, z - 0.216), (-1.024, 0.726, z + 0.216), 0.042, 12)
    for side in (-1, 1):
        p.box(IRON, (-1.113, 0.725, z + side * 0.206), (0.189, 0.094, 0.035))
    p.finish()
    q = Piece(f"Seat {index}", parent, trim, (-1.024, 0.726, z), where)
    q.panel(0x344348, (-0.82, 0.702, z), 0.40, 0.402, 0.055, 0.05, X, Z, 3)
    q.use(seat).panel(PETROL, (-0.817, 0.758, z), 0.396, 0.389, 0.072, 0.062, X, Z, 3, 0.021)
    q.finish()
    drive(q.obj, "rotation_euler", "-1.42*v", {"v": (ctrl, "Tip seats")}, 1)


def handgrip(parent, pivot, where):
    x, _, z = pivot
    grip = Piece("Strap 01", parent, rubber, pivot, where)
    grip.box(SEAL, (x, 2.245, z), (0.024, 0.19, 0.029))
    grip.use(trim).pipe(
        0xC2B395,
        [
            (x, 2.162, z),
            (x, 2.067, z - 0.086),
            (x, 2.042, z - 0.071),
            (x, 2.042, z + 0.071),
            (x, 2.067, z + 0.086),
            (x, 2.162, z),
        ],
        0.012,
        6,
    )
    return grip.finish()


def interior(front, rear, ctrl, where):
    seats = []
    for row in range(4):
        for x in (-0.961, -0.549, 0.549, 0.961):
            seats.append((front, (x, 0.726, 4.29 + row * 0.814), 0))
    for z in (7.302, 7.752):
        tip_seat(front, ctrl, where, z, 17 if z < 7.5 else 18)
    for j in range(6):
        seats.append((rear, (-0.879, 0.726, 11.601 + 0.498 * j), -pi / 2))
    for x in (-0.644, -0.214, 0.214, 0.644):
        seats.append((rear, (x, 1.457, 16.766), 0))
    template = chair(front, seats[0][1], where)
    for i, (parent, coord, a) in enumerate(seats[1:]):
        obj = template.copy(f"Seat {i + 2 if i < 15 else i + 4:02}", parent, coord)
        obj.rotation_euler.z = a

    grip = None
    count = 0
    for parent, low, high, stations in (
        (front, 2.36, 9.38, (3.69, 4.693, 6.318, 7.992, 9.423)),
        (rear, 11.40, 15.89, (11.43, 12.582, 14.315, 15.812)),
    ):
        p = Piece(("Forward" if parent == front else "Aft") + " · rails", parent, paint, where=where)
        for sign in (-1, 1):
            x = sign * 0.49
            p.use(paint).pipe(
                GOLD,
                [
                    (x, 2.815, low + 0.02),
                    (x, 2.408, low + 0.02),
                    (x, 2.353, low + 0.061),
                    (x, 2.338, low + 0.152),
                    (x, 2.338, high - 0.152),
                    (x, 2.353, high - 0.061),
                    (x, 2.408, high - 0.02),
                    (x, 2.815, high - 0.02),
                ],
                0.018,
                8,
            )
            for z in stations:
                if parent is rear and sign < 0 and z < 14:
                    continue
                x2 = x if parent is front else sign * 0.568
                p.use(paint).pipe(GOLD, [(x2, 0.32, z), (x2, 2.24, z), (x, 2.34, z), (x, 2.812, z)], 0.017, 8)
                p.use(trim).rod(SEAL, (x2, 0.320, z), (x2, 0.342, z), 0.038, 8, 0.026)
                p.use(trim).rod(SEAL, (x, 2.308, z), (x, 2.368, z), 0.029, 8)
                p.panel(0x282624, (x2, 1.458, z), 0.071, 0.116, 0.061, 0.018, steps=2)
                p.use(paint).rod(GOLD, (x2, 1.46, z - 0.036), (x2, 1.46, z + 0.036), 0.032, 10)
                p.use(lens).rod(RED, (x2, 1.46, z - 0.044), (x2, 1.46, z + 0.044), 0.025, 12)
            for z in (stations[1] + 0.31, stations[1] + 0.72, stations[1] + 1.13):
                pivot = (x, 2.338, z)
                count += 1
                if grip is None:
                    grip = handgrip(parent, pivot, where)
                else:
                    grip.copy(f"Strap {count:02}", parent, pivot)
            if parent == front:
                p.use(paint).pipe(
                    GOLD,
                    [
                        (x, 0.32, 2.281),
                        (x, 1.358, 2.281),
                        (x, 1.406, 2.319),
                        (x, 1.406, 3.54),
                        (x, 1.361, 3.595),
                        (x, 0.32, 3.595),
                    ],
                    0.018,
                    8,
                )
        p.finish()
