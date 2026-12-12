"""Driver's station, instrument needles and split rear-view mirrors."""

from math import cos, sin, tau
from mathutils import Vector
from parts import (
    Piece,
    Group,
    X,
    Y,
    Z,
    drive,
    trim,
    metal,
    paint,
    rubber,
    led,
    seat,
    silver,
    lens,
    SEAL,
    DARK,
    IRON,
    PETROL,
    GOLD,
    CREAM,
    RIM,
    GREY,
    AMBER,
)


def mirror(p, center, eye, aim, width, height, radius):
    c = Vector(center)
    normal = ((Vector(eye) - c).normalized() + (Vector(aim) - c).normalized()).normalized()
    u = Y.cross(normal).normalized()
    v = normal.cross(u)
    p.use(rubber).panel(SEAL, c - normal * 0.052, width, height, 0.086, radius, u, v, 4, 0.02)
    p.use(trim).bezel(
        0x535553, c - normal * 0.007, width - 0.009, height - 0.009, radius - 0.003, 0.014, u, v, 4, 0.008
    )
    if height > 0.23 or width > 0.32:
        p.use(silver).panel(
            0xE2E9EC, c - normal * 0.004, width - 0.025, height - 0.026, 0.006, radius - 0.014, u, v, 5
        )
    else:

        def point(i, j):
            x = i * (width - 0.022) / 14
            y = j * (height - 0.023) / 12
            if abs(i) == 7 and abs(j) == 6:
                x, y = x * 0.93, y * 0.92
            return c + u * x + v * y + normal * (0.009 - (x * x + y * y) * 0.49)

        p.use(silver).sheet(0xE2E9EC, [[point(i, j) for i in range(-7, 8)] for j in range(-6, 7)], normal)


def mirrors(body, where):
    p = Piece("Split mirrors", body, trim, where=where)
    eye = (-0.70, 1.92, 1.45)
    for sign in (-1, 1):
        reach = -0.20 if sign == 1 else 0.173
        p.use(rubber).pipe(
            SEAL,
            [
                (sign * 1.215, 2.638, 0.361),
                (sign * 1.313, 2.681, 0.215),
                (sign * 1.365, 2.686, reach + 0.081),
                (sign * 1.417, 2.685, reach),
                (sign * 1.53, 2.677, reach),
                (sign * 1.592, 2.611, reach),
                (sign * 1.592, 2.015, reach),
            ],
            0.026,
            9,
        )
        p.pipe(
            SEAL,
            [
                (sign * 1.242, 2.505, 0.369),
                (sign * 1.31, 2.552, 0.216),
                (sign * 1.363, 2.598, reach + 0.106),
                (sign * 1.427, 2.617, reach),
            ],
            0.018,
            8,
        )
        p.panel(IRON, (sign * 1.272, 2.568, 0.357), 0.125, 0.245, 0.034, 0.036, Z, Y)
        p.rod(SEAL, (sign * 1.589, 2.0, reach), (sign * 1.589, 1.963, reach), 0.034)
        mirror(p, (sign * 1.533, 2.246, reach + 0.054), eye, (sign * 1.369, 1.04, 11.50), 0.266, 0.437, 0.052)
        mirror(p, (sign * 1.533, 1.913, reach + 0.054), eye, (sign * 1.40, 0.22, 2.3), 0.265, 0.221, 0.044)
    p.use(trim).pipe(SEAL, [(0.18, 2.807, 0.528), (0.18, 2.351, 0.54), (0.161, 2.15, 0.512)], 0.018)
    mirror(p, (0.087, 2.122, 0.456), eye, (0, 1.27, 8.48), 0.413, 0.136, 0.054)
    p.finish()


def wheel(body, ctrl, where):
    pivot = Vector((-0.70, 1.414, 1.001))
    stand = Group("Column rake", body, pivot, where)
    stand.obj.rotation_euler.x = -0.56
    p = Piece("Steering wheel", stand, rubber, pivot)
    p.pipe(
        SEAL,
        [pivot + X * (cos(i * tau / 56) * 0.246) + Y * (sin(i * tau / 56) * 0.246) for i in range(57)],
        0.019,
        9,
    )
    for sign in (-1, 1):
        for tilt in (0.22, -0.88):
            c = X * sign * cos(tilt) + Y * sin(tilt)
            up = X * -sign * sin(tilt) + Y * cos(tilt)
            p.stack(
                0x292D30,
                [
                    [
                        pivot + c * d + up * (x * w) + Z * (a * t + z)
                        for x, a in ((-1, -1), (1, -1), (1, 1), (-1, 1))
                    ]
                    for d, w, t, z in (
                        (0.043, 0.037, 0.021, -0.036),
                        (0.111, 0.025, 0.02, -0.029),
                        (0.197, 0.019, 0.016, -0.009),
                        (0.242, 0.022, 0.015, 0.001),
                    )
                ],
            )
    p.rod(DARK, pivot - Z * 0.092, pivot - Z * 0.012, 0.086, 32, 0.094)
    p.rod(0x363738, pivot - Z * 0.014, pivot + Z * 0.009, 0.091, 32, 0.076)
    p.rod(0x252A2D, pivot + Z * 0.009, pivot + Z * 0.013, 0.072, 32, 0.069)
    p.bezel(IRON, pivot + Z * 0.013, 0.118, 0.118, 0.058, 0.002, steps=6)
    p.finish()
    drive(p.obj, "rotation_euler", "18*s", {"s": (ctrl, "Steer")}, 1)


def gauge(p, body, ctrl, center, up, size, rpm=False):
    c = Vector(center)
    n = X.cross(up)
    p.use(trim).rod(0x414446, c - n * 0.006, c + n * 0.014, size + 0.009, 36, size + 0.006)
    p.use(metal).rod(0x64625C, c + n * 0.014, c + n * 0.017, size + 0.006, 36, size + 0.003)
    p.use(trim).rod(0x11161B, c + n * 0.017, c + n * 0.019, size + 0.003, 36, size)
    count = 30 if rpm else 60
    for i in range(count + 1):
        angle = -2.13 + i * 4.26 / count
        r = X * sin(angle) + up * cos(angle)
        d = X * cos(angle) - up * sin(angle)
        pos = c + n * 0.0192 + r * (size - 0.004)
        t = 0.0013 if i % 5 == 0 else 0.00065
        inn = pos - r * (0.008 if i % 5 == 0 else 0.004)
        p.quad(0xD73D20 if rpm and i > 24 else CREAM, pos - d * t, inn - d * t, inn + d * t, pos + d * t)
        if i % 10 == 0:
            p.text(CREAM, str(i // 10 if rpm else i * 2), c + n * 0.0193 + r * (size - 0.026), 0.012, X, up)
    p.text(GREY, "x1000" if rpm else "km/h", c + n * 0.0194 - up * 0.028, 0.007, X, up)
    p.use(trim).rod(0x383B3F, c + n * 0.021, c + n * 0.028, 0.012, 16, 0.009)
    centre = c + n * 0.022
    holder = Group("Rev dial" if rpm else "Speed dial", body, centre, p.where)
    holder.obj.rotation_euler.x = -0.462
    needle = Piece("Rev needle" if rpm else "Speed needle", holder, lens, centre)
    needle.quad(
        0xFF791D,
        centre - X * 0.0026,
        centre + X * 0.0026,
        centre + Y * (size - 0.009) + X * 0.0006,
        centre + Y * (size - 0.009) - X * 0.0006,
    )
    needle.finish()
    drive(
        needle.obj,
        "rotation_euler",
        f"-2.13+4.26*v/{3000 if rpm else 120}",
        {"v": (ctrl, "RPM" if rpm else "Speed")},
        1,
    )


def keys(p, base, u, v, ctrl, body, where):
    n = u.cross(v)
    p.use(trim).panel(0x15191C, base, 0.336, 0.19, 0.022, 0.022, u, v)
    for i, name in enumerate("DNR"):
        c = base - u * 0.11 + v * ((1 - i) * 0.056) + n * 0.018
        p.panel(0x484749, c, 0.072, 0.052, 0.025, 0.009, u, v, 2, 0.005)
        p.use(paint).text(CREAM, name, c + n * 0.013, 0.022, u, v)
        if name != "R":
            bulb = Piece("Selector " + name, body, led, where=where)
            bulb.text(AMBER, name, c + n * 0.0137, 0.022, u, v)
            bulb.finish()
            off = "v > 0" if name == "N" else "v <= 0"
            drive(bulb.obj, "location", f"0.004 if {off} else 0", {"v": (ctrl, "Speed")}, 1)
        p.use(trim)

    for i in range(2):
        c = base + u * (0.012 + i * 0.094) + n * 0.021
        p = Piece("Door switch" if i else "Kneel switch", body, trim, c, where)
        p.panel(0x414144, c, 0.079, 0.153, 0.033, 0.014, u, v, 2, 0.008)
        p.panel(0x24292C, c + n * 0.012, 0.065, 0.132, 0.018, 0.009, u, v, 2, 0.004)
        p.use(lens).panel(AMBER, c + v * 0.046 + n * 0.022, 0.022, 0.005, 0.002, 0, u, v)
        if i:
            for d in (-1, 1):
                p.use(paint).bezel(
                    CREAM, c + u * (d * 0.012) + n * 0.022, 0.021, 0.035, 0.002, 0.0017, u, v, 1
                )
                a = c + n * 0.022 - v * 0.031 + u * (d * 0.02)
                p.pipe(
                    CREAM, [a + v * 0.006 - u * (d * 0.007), a, a - v * 0.006 - u * (d * 0.007)], 0.0013, 4
                )
            p.pipe(CREAM, [c + n * 0.022 - v * 0.031 + u * b for b in (-0.02, 0.02)], 0.0011, 4)
        else:
            p.use(paint).bezel(CREAM, c + n * 0.022, 0.044, 0.024, 0.004, 0.002, u, v, 2)
            for d in (-1, 1):
                a = c + n * 0.022 + v * (d * 0.038)
                p.pipe(
                    CREAM, [a + u * 0.006 - v * (d * 0.006), a, a - u * 0.006 - v * (d * 0.006)], 0.0014, 4
                )
                p.pipe(CREAM, [a, a - v * (d * 0.018)], 0.001, 4)
                p.rod(
                    CREAM,
                    c + u * (d * 0.014) + n * 0.021 - v * 0.012,
                    c + u * (d * 0.014) + n * 0.023 - v * 0.012,
                    0.0041,
                    6,
                )
            for j in range(4):
                p.panel(
                    CREAM, c + n * 0.022 + u * (j - 1.5) * 0.009 + v * 0.005, 0.006, 0.007, 0.001, 0, u, v
                )
        p.finish()
        if i:
            drive(
                p.obj,
                "rotation_axis_angle",
                "-.14*max(a,b)",
                {"a": (ctrl, "Front door"), "b": (ctrl, "Rear door")},
                0,
            )
        else:
            drive(p.obj, "rotation_axis_angle", "-.14*k", {"k": (ctrl, "Kneel")}, 0)
        p.obj.rotation_mode = "AXIS_ANGLE"
        p.obj.rotation_axis_angle = (0, u.x, -u.z, u.y)


def ticket_machine(p):
    u = (X + 0.35 * Z).normalized()
    v = (Y * 0.75 + X * 0.216 - Z * 0.618).normalized()
    n = u.cross(v)
    c = Vector((0.288, 1.315, 0.517))
    p.use(metal).rod(IRON, (0.275, 0.32, 0.49), (0.275, 1.196, 0.49), 0.046)
    p.use(trim).panel(0x343839, c, 0.342, 0.285, 0.178, 0.035, u, v, 3, 0.017)
    p.panel(DARK, c + n * 0.088, 0.315, 0.255, 0.016, 0.023, u, v, 3)
    p.use(lens).panel(0xFF9408, c + v * 0.067 - u * 0.033 + n * 0.099, 0.203, 0.062, 0.007, 0.004, u, v)
    p.use(trim).text(DARK, "SAT   05:00", c + v * 0.067 - u * 0.034 + n * 0.103, 0.024, u, v, 0.17)
    for i in range(5):
        for j in range(3):
            loc = c + u * (i * 0.041 - 0.115) + v * (j * 0.041 - 0.09) + n * 0.101
            p.panel(0x57595A if i < 4 else 0x90734B, loc, 0.037, 0.034, 0.013, 0.003, u, v, 1)
            p.text(
                RIM,
                ["1", "2", "3", "+", "C", "4", "5", "6", "-", "P", "7", "8", "9", "0", "E"][i + (2 - j) * 5],
                loc + n * 0.007,
                0.012,
                u,
                v,
            )
    p.panel(0x474648, c + u * 0.108 + n * 0.102, 0.079, 0.221, 0.044, 0.012, u, v)
    p.panel(SEAL, c + u * 0.108 + v * 0.052 + n * 0.124, 0.069, 0.015, 0.004, 0, u, v)
    p.sheet(
        0xEEE2CC,
        [
            [c + u * x + v * h + n * d for x in (0.078, 0.138)]
            for h, d in ((0.052, 0.124), (0.083, 0.159), (0.11, 0.166), (0.138, 0.151), (0.156, 0.124))
        ],
        n,
    )


def console(body, ctrl, where):
    p = Piece("Cab · switchgear", body, trim, where=where)
    up = Y * cos(0.462) - Z * sin(0.462)
    n = X.cross(up)
    p.box(0x414345, (-0.465, 0.745, 0.422), (1.376, 0.774, 0.532), 0.066)
    p.panel(0x2F3336, (-0.491, 1.115, 0.409), 1.445, 0.443, 0.183, 0.124, X, -Z, 4, 0.044)
    p.panel(0x383B3D, (-0.688, 1.243, 0.411), 0.573, 0.281, 0.312, 0.095, X, up, 5, 0.029)
    c = Vector((-0.70, 1.296, 0.563))
    p.panel(SEAL, c, 0.55, 0.24, 0.046, 0.078, X, up, 6, 0.01)
    p.panel(0x181C20, c + n * 0.026, 0.508, 0.206, 0.014, 0.078, X, up, 5)
    gauge(p, body, ctrl, c + n * 0.036 - X * 0.142, up, 0.085)
    gauge(p, body, ctrl, c + n * 0.036 + X * 0.142, up, 0.073, True)
    p.use(trim).panel(0x313336, c + n * 0.041 + up * 0.061, 0.101, 0.038, 0.011, 0.006, X, up)
    for dy in (-0.006, 0.006):
        p.use(lens).panel(0x97AB8E, c + n * 0.047 + up * (0.061 + dy), 0.088, 0.003, 0.002, 0.001, X, up)
    p.use(trim).panel(0x303437, (-1.081, 1.214, 0.532), 0.23, 0.292, 0.28, 0.036, X, up, 3, 0.017)
    lights = Vector((-1.078, 1.215, 0.532)) + n * 0.143
    p.panel(DARK, lights + up * 0.052, 0.147, 0.088, 0.015, 0.017, X, up)
    for i in range(5):
        p.box(IRON, lights + up * (0.027 + i * 0.013) + n * 0.012, (0.124, 0.006, 0.012))
    p.rod(SEAL, lights - up * 0.064, lights - up * 0.064 + n * 0.038, 0.042, 20)
    p.pipe(CREAM, [lights - up * 0.064 + n * 0.039, lights - up * 0.028 + n * 0.039], 0.002, 4)
    q = (X + 0.33 * Z).normalized()
    v = (Y - 0.50 * Z + 0.165 * X).normalized()
    base = Vector((-0.147, 1.269, 0.741))
    p.panel(0x35383B, base - q.cross(v) * 0.126, 0.434, 0.308, 0.243, 0.033, q, v, 3, 0.019)
    keys(p, base, q, v, ctrl, body, where)
    p.use(metal).panel(0xD4C1A1, base + v * 0.119 - q * 0.105, 0.086, 0.036, 0.009, 0.006, q, v)
    p.use(trim).text(SEAL, "317", base + v * 0.119 - q * 0.105 + q.cross(v) * 0.005, 0.023, q, v)
    ticket_machine(p)
    p.use(rubber).pipe(SEAL, [(-0.70, 0.497, 0.626), (-0.70, 0.861, 0.645), (-0.70, 1.385, 0.951)], 0.074, 12)
    p.pipe(SEAL, [(-0.754, 1.135, 0.792), (-0.899, 1.18, 0.818), (-0.974, 1.162, 0.864)], 0.013, 8)
    p.rod(0x32353B, (-0.908, 1.18, 0.818), (-0.988, 1.162, 0.864), 0.025, 10)
    p.finish()
    wheel(body, ctrl, where)


def seat_and_entry(body, where):
    p = Piece("Driver station", body, trim, where=where)
    p.box(0x313537, (-0.694, 0.428, 1.328), (0.948, 0.216, 1.543))
    p.box(0x494A4C, (-0.695, 0.691, 1.505), (0.39, 0.363, 0.399))
    for j in range(5):
        p.use(rubber).panel(SEAL, (-0.695, 0.619 + j * 0.045, 1.492), 0.431, 0.412, 0.037, 0.049, X, Z, 2)
    p.use(seat).panel(PETROL, (-0.70, 0.896, 1.49), 0.531, 0.536, 0.154, 0.081, X, -Z, 4, 0.043)
    p.panel(
        PETROL, (-0.70, 1.346, 1.719), 0.526, 0.918, 0.148, 0.122, X, (Y + Z * 0.14).normalized(), 4, 0.034
    )
    p.panel(PETROL, (-0.70, 1.886, 1.785), 0.364, 0.217, 0.151, 0.062, X, Y, 4, 0.036)
    for i in (-1, 1):
        p.use(metal).rod(IRON, (-0.70 + i * 0.116, 1.734, 1.772), (-0.70 + i * 0.116, 1.863, 1.78), 0.012)
        p.use(rubber).panel(SEAL, (-0.70 + i * 0.284, 1.136, 1.47), 0.081, 0.389, 0.072, 0.038, X, Z, 3)
        p.panel(
            SEAL,
            (-0.69 + i * 0.107, 0.632, 0.805),
            0.098,
            0.193,
            0.026,
            0.015,
            X,
            (Y - 0.36 * Z).normalized(),
            2,
        )
        for j in range(6):
            p.use(trim).box(
                0x484A4C, (-0.69 + i * 0.107, 0.572 + j * 0.024, 0.846 - j * 0.00864), (0.088, 0.008, 0.008)
            )
    p.use(trim).box(0x434847, (-0.70, 1.041, 2.036), (1.071, 1.448, 0.064))
    p.panel(0x504E48, (-0.208, 0.777, 1.463), 1.116, 0.786, 0.048, 0.077, Z, Y)
    p.use(paint).pipe(
        GOLD,
        [
            (-0.20, 1.125, 0.91),
            (-0.20, 1.219, 0.942),
            (-0.20, 1.26, 1.003),
            (-0.20, 1.26, 1.952),
            (-0.20, 1.296, 2.053),
            (-0.20, 2.816, 2.053),
        ],
        0.017,
    )
    p.pipe(
        GOLD,
        [
            (0.608, 0.32, 0.566),
            (0.608, 1.241, 0.566),
            (0.648, 1.376, 0.566),
            (0.735, 1.402, 0.566),
            (1.05, 1.402, 0.566),
            (1.104, 1.376, 0.566),
            (1.11, 1.296, 0.566),
            (1.11, 0.321, 0.566),
        ],
        0.018,
    )
    p.use(trim).box(0x636260, (0, 0.605, 0.299), (2.203, 0.582, 0.165))
    p.use(metal).panel(IRON, (-0.216, 0.948, 1.35), 0.086, 0.034, 0.048, 0.011, Z, Y)
    p.finish()


def cockpit(body, ctrl, where):
    mirrors(body, where)
    console(body, ctrl, where)
    seat_and_entry(body, where)
