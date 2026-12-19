"""Driver's station, sculpted full-width dashboard, instrument needles and split rear-view mirrors."""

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
    CHROME,
    GREY,
    AMBER,
    RED,
)


def mirror(p, center, eye, aim, width, height, radius):
    c = Vector(center)
    normal = ((Vector(eye) - c).normalized() + (Vector(aim) - c).normalized()).normalized()
    u = Y.cross(normal).normalized()
    v = normal.cross(u)
    p.use(rubber).panel(SEAL, c - normal * 0.044, width, height, 0.068, radius, u, v, 3, 0.022)
    p.use(trim).bezel(
        0x3C3F42, c - normal * 0.006, width - 0.008, height - 0.008, radius - 0.003, 0.011, u, v, 3, 0.006
    )
    if height > 0.23 or width > 0.32:
        p.use(silver).panel(
            0xE6EEF2, c - normal * 0.003, width - 0.022, height - 0.022, 0.005, radius - 0.012, u, v, 4
        )
    else:

        def point(i, j):
            x = i * (width - 0.020) / 12
            y = j * (height - 0.020) / 10
            if abs(i) == 6 and abs(j) == 5:
                x, y = x * 0.93, y * 0.92
            return c + u * x + v * y + normal * (0.009 - (x * x + y * y) * 0.49)

        p.use(silver).sheet(0xE6EEF2, [[point(i, j) for i in range(-6, 7)] for j in range(-5, 6)], normal)


def mirrors(body, where):
    brackets = Piece("Split mirrors", body, trim, where=where)
    eye = (-0.70, 1.92, 1.45)
    for sign in (-1, 1):
        pivot = (sign * 1.268, 2.555, 0.355)
        p = Piece("Mirror L" if sign < 0 else "Mirror R", body, trim, pivot, where)
        reach = -0.22 if sign == 1 else -0.015
        top_y = 2.19 if sign == 1 else 2.08
        low_y = 1.86 if sign == 1 else 1.76
        p.use(rubber).pipe(
            SEAL,
            [
                (sign * 1.230, 2.615, 0.355),
                (sign * 1.325, 2.660, 0.195),
                (sign * 1.390, 2.665, reach + 0.075),
                (sign * 1.450, 2.655, reach),
                (sign * 1.545, 2.635, reach),
                (sign * 1.590, 2.555, reach),
                (sign * 1.590, low_y + 0.06, reach),
            ],
            0.022,
            8,
        )
        p.pipe(
            SEAL,
            [
                (sign * 1.248, 2.495, 0.362),
                (sign * 1.320, 2.545, 0.205),
                (sign * 1.385, 2.585, reach + 0.095),
                (sign * 1.455, 2.655, reach),
            ],
            0.015,
            7,
        )
        p.use(trim).rod(0x292D30, (sign * 1.423, 2.658, reach + 0.028), (sign * 1.48, 2.649, reach), 0.031, 9)
        p.use(metal).rod(IRON, (sign * 1.59, 2.471, reach), (sign * 1.59, 2.514, reach), 0.026, 9)
        brackets.use(trim).panel(0x282C30, pivot, 0.112, 0.215, 0.026, 0.028, Z, Y, 2)
        for dy in (-0.078, 0.078):
            for dz in (-0.032, 0.032):
                brackets.use(metal).rod(
                    RIM,
                    (sign * 1.278, 2.555 + dy, 0.355 + dz),
                    (sign * 1.285, 2.555 + dy, 0.355 + dz),
                    0.006,
                    6,
                )
        p.use(rubber).rod(
            SEAL, (sign * 1.588, low_y + 0.055, reach), (sign * 1.588, low_y + 0.020, reach), 0.028, 8
        )
        mirror(p, (sign * 1.535, top_y, reach + 0.052), eye, (sign * 1.369, 1.04, 11.50), 0.252, 0.415, 0.046)
        mirror(p, (sign * 1.535, low_y, reach + 0.052), eye, (sign * 1.40, 0.22, 2.3), 0.250, 0.205, 0.040)
        p.finish()

    mx = -0.36
    brackets.use(trim).rod(DARK, (mx, 2.665, 0.45), (mx, 2.625, 0.45), 0.032, 10)
    brackets.finish()
    p = Piece("Mirror aisle", body, trim, (mx, 2.625, 0.45), where)
    p.use(trim).pipe(SEAL, [(mx, 2.63, 0.45), (mx, 2.31, 0.45), (mx, 2.25, 0.395)], 0.013, 7)
    p.use(rubber).ball(DARK, (mx, 2.25, 0.395), (0.022, 0.022, 0.022), 8)
    mirror(p, (mx, 2.21, 0.451), eye, (0, 1.27, 8.48), 0.395, 0.128, 0.044)
    p.finish()


def wheel(body, ctrl, where):
    pivot = Vector((-0.70, 1.414, 1.001))
    stand = Group("Column rake", body, pivot, where)
    stand.obj.rotation_euler.x = -0.56
    p = Piece("Steering wheel", stand, rubber, pivot)
    p.pipe(
        SEAL,
        [pivot + X * (cos(i * tau / 48) * 0.246) + Y * (sin(i * tau / 48) * 0.246) for i in range(49)],
        0.020,
        9,
    )
    for sign in (-1, 1):
        for tilt in (0.18, -0.86):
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
                        (0.044, 0.038, 0.021, -0.036),
                        (0.112, 0.026, 0.020, -0.029),
                        (0.197, 0.019, 0.016, -0.009),
                        (0.242, 0.022, 0.015, 0.001),
                    )
                ],
            )
    p.rod(DARK, pivot - Z * 0.092, pivot - Z * 0.012, 0.086, 28, 0.094)
    p.rod(0x363738, pivot - Z * 0.014, pivot + Z * 0.009, 0.091, 28, 0.076)
    p.rod(0x252A2D, pivot + Z * 0.009, pivot + Z * 0.014, 0.072, 28, 0.068)
    p.bezel(IRON, pivot + Z * 0.014, 0.118, 0.118, 0.058, 0.003, steps=5)
    p.finish()
    drive(p.obj, "rotation_euler", "18*s", {"s": (ctrl, "Steer")}, 1)


def gauge(p, body, ctrl, center, up, size, rpm=False):
    c = Vector(center)
    n = X.cross(up)
    p.use(trim).rod(0x3D4043, c - n * 0.006, c + n * 0.014, size + 0.009, 32, size + 0.006)
    p.use(metal).rod(0x787670, c + n * 0.014, c + n * 0.017, size + 0.006, 32, size + 0.003)
    p.use(trim).rod(0x101419, c + n * 0.017, c + n * 0.019, size + 0.003, 32, size)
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
    p.use(trim).rod(0x383B3F, c + n * 0.021, c + n * 0.028, 0.012, 14, 0.009)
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
    p.use(trim).panel(0x161A1E, base - u * 0.108, 0.106, 0.194, 0.018, 0.014, u, v, 2)
    p.use(trim).panel(0x2B2F33, base + u * 0.060, 0.212, 0.194, 0.018, 0.014, u, v, 2)
    for sx in (-0.090, 0.090):
        for sy in (-0.082, 0.082):
            sc = base + u * (0.060 + sx) + v * sy + n * 0.009
            p.use(metal).rod(RIM, sc, sc + n * 0.004, 0.0045, 6)

    for i, name in enumerate("DNR"):
        c = base - u * 0.108 + v * ((1 - i) * 0.056) + n * 0.016
        p.use(trim).panel(0x454649, c, 0.072, 0.050, 0.022, 0.008, u, v, 2, 0.004)
        p.use(paint).text(CREAM, name, c + n * 0.0115, 0.022, u, v)
        if name != "R":
            bulb = Piece("Selector " + name, body, led, where=where)
            bulb.text(AMBER, name, c + n * 0.0122, 0.022, u, v)
            bulb.finish()
            off = "v > 0" if name == "N" else "v <= 0"
            drive(bulb.obj, "location", f"0.004 if {off} else 0", {"v": (ctrl, "Speed")}, 1)
        p.use(trim)

    for i in range(2):
        c = base + u * (0.012 + i * 0.094) + n * 0.019
        sw = Piece("Door switch" if i else "Kneel switch", body, trim, c, where)
        sw.panel(0x3D3F42, c, 0.078, 0.150, 0.030, 0.012, u, v, 2, 0.007)
        sw.panel(0x202428, c + n * 0.011, 0.064, 0.130, 0.016, 0.008, u, v, 2, 0.003)
        if i:
            sw.use(trim).panel(0x3A3D40, c + n * 0.020, 0.005, 0.092, 0.004, 0.001, u, v, 1)
        else:
            for d in (-1, 1):
                sw.use(trim).panel(
                    0x34383C, c + v * (d * 0.054) + n * 0.020, 0.056, 0.014, 0.006, 0.002, u, v, 1
                )
        sw.use(lens).panel(AMBER, c + v * 0.048 + n * 0.020, 0.024, 0.005, 0.002, 0, u, v)
        if i:
            for d in (-1, 1):
                sw.use(paint).bezel(
                    CREAM, c + u * (d * 0.013) + n * 0.020, 0.021, 0.035, 0.002, 0.0017, u, v, 1
                )
                a = c + n * 0.020 - v * 0.031 + u * (d * 0.02)
                sw.pipe(
                    CREAM, [a + v * 0.006 - u * (d * 0.007), a, a - v * 0.006 - u * (d * 0.007)], 0.0013, 4
                )
            sw.pipe(CREAM, [c + n * 0.020 - v * 0.031 + u * b for b in (-0.02, 0.02)], 0.0011, 4)
        else:
            sw.use(paint).bezel(CREAM, c + n * 0.020, 0.044, 0.024, 0.004, 0.002, u, v, 2)
            for d in (-1, 1):
                a = c + n * 0.020 + v * (d * 0.036)
                sw.pipe(
                    CREAM, [a + u * 0.006 - v * (d * 0.006), a, a - u * 0.006 - v * (d * 0.006)], 0.0014, 4
                )
                sw.pipe(CREAM, [a, a - v * (d * 0.017)], 0.001, 4)
                sw.rod(
                    CREAM,
                    c + u * (d * 0.014) + n * 0.019 - v * 0.012,
                    c + u * (d * 0.014) + n * 0.021 - v * 0.012,
                    0.0041,
                    6,
                )
            for j in range(4):
                sw.panel(
                    CREAM, c + n * 0.020 + u * (j - 1.5) * 0.009 + v * 0.005, 0.006, 0.007, 0.001, 0, u, v
                )
        sw.finish()
        if i:
            drive(
                sw.obj,
                "rotation_axis_angle",
                "-.14*max(a,b)",
                {"a": (ctrl, "Front door"), "b": (ctrl, "Rear door")},
                0,
            )
        else:
            drive(sw.obj, "rotation_axis_angle", "-.14*k", {"k": (ctrl, "Kneel")}, 0)
        sw.obj.rotation_mode = "AXIS_ANGLE"
        sw.obj.rotation_axis_angle = (0, u.x, -u.z, u.y)


def ticket_machine(p):
    u = (X + 0.35 * Z).normalized()
    v = (Y * 0.75 + X * 0.216 - Z * 0.618).normalized()
    n = u.cross(v)
    c = Vector((0.288, 1.315, 0.517))
    p.use(metal).rod(IRON, (0.275, 0.32, 0.49), (0.275, 1.196, 0.49), 0.044)
    p.use(trim).panel(0x2F3336, c, 0.342, 0.285, 0.176, 0.032, u, v, 3, 0.016)
    p.panel(DARK, c + n * 0.087, 0.314, 0.254, 0.014, 0.020, u, v, 2)
    p.use(lens).panel(0xFF9408, c + v * 0.067 - u * 0.033 + n * 0.097, 0.203, 0.062, 0.007, 0.004, u, v)
    p.use(trim).text(DARK, "SAT   05:00", c + v * 0.067 - u * 0.034 + n * 0.101, 0.024, u, v, 0.17)
    for i in range(5):
        for j in range(3):
            loc = c + u * (i * 0.041 - 0.115) + v * (j * 0.041 - 0.09) + n * 0.099
            p.panel(0x525558 if i < 4 else 0x8F7249, loc, 0.036, 0.033, 0.012, 0.003, u, v, 1)
            p.text(
                RIM,
                ["1", "2", "3", "+", "C", "4", "5", "6", "-", "P", "7", "8", "9", "0", "E"][i + (2 - j) * 5],
                loc + n * 0.0065,
                0.012,
                u,
                v,
            )
    p.use(trim).panel(0x3F4144, c + u * 0.108 + n * 0.100, 0.080, 0.220, 0.044, 0.012, u, v, 2)
    p.use(rubber).panel(SEAL, c + u * 0.108 + v * 0.052 + n * 0.123, 0.069, 0.015, 0.004, 0, u, v)
    p.use(metal).rod(
        RIM, c + u * 0.108 - v * 0.078 + n * 0.120, c + u * 0.108 - v * 0.078 + n * 0.126, 0.012, 10
    )
    p.use(trim).box(DARK, c + u * 0.108 - v * 0.078 + n * 0.127, (0.012, 0.003, 0.003))
    p.use(paint).sheet(
        0xF0E6D2,
        [
            [c + u * x + v * h + n * d for x in (0.078, 0.138)]
            for h, d in ((0.052, 0.123), (0.084, 0.158), (0.112, 0.164), (0.138, 0.148), (0.154, 0.122))
        ],
        n,
    )


def console(body, ctrl, where):
    p = Piece("Cab · switchgear", body, trim, where=where)
    up = Y * cos(0.462) - Z * sin(0.462)
    n = X.cross(up)

    p.box(0x35383B, (-0.39, 0.745, 0.493), (1.52, 0.770, 0.424), 0.062)
    p.panel(0x2A2E31, (-0.385, 1.132, 0.465), 1.57, 0.400, 0.186, 0.110, X, -Z, 4, 0.042)
    for dx in (-0.88, -0.52, -0.14, 0.18):
        p.use(rubber).box(DARK, (dx, 1.228, 0.342), (0.24, 0.008, 0.032))

    p.use(trim).panel(0x303437, (-0.695, 1.248, 0.415), 0.620, 0.295, 0.340, 0.105, X, up, 4, 0.034)
    c = Vector((-0.70, 1.298, 0.568))
    p.panel(SEAL, c, 0.565, 0.244, 0.044, 0.078, X, up, 5, 0.010)
    p.panel(0x161A1E, c + n * 0.025, 0.520, 0.208, 0.014, 0.074, X, up, 4)
    gauge(p, body, ctrl, c + n * 0.035 - X * 0.148, up, 0.085)
    gauge(p, body, ctrl, c + n * 0.035 + X * 0.148, up, 0.073, True)

    p.use(trim).panel(0x282C30, c + n * 0.039 + up * 0.056, 0.122, 0.036, 0.012, 0.005, X, up, 2)
    lamp_cols = (0x3DA64C, AMBER, RED, AMBER, 0x3D7EC4, 0x3DA64C)
    for idx, col in enumerate(lamp_cols):
        lx = (idx - 2.5) * 0.0185
        p.use(lens).panel(col, c + n * 0.046 + up * 0.056 + X * lx, 0.012, 0.012, 0.003, 0.002, X, up, 1)
    p.use(trim).panel(0x1E2226, c + n * 0.039 - up * 0.008, 0.114, 0.052, 0.010, 0.005, X, up, 2)
    for dy, fill_col in ((0.010, 0x8BA882), (-0.010, 0x8BA882)):
        p.use(rubber).panel(DARK, c + n * 0.045 + up * (-0.008 + dy), 0.094, 0.011, 0.002, 0.001, X, up)
        p.use(lens).panel(
            fill_col, c + n * 0.0465 + up * (-0.008 + dy) - X * 0.010, 0.068, 0.007, 0.002, 0.001, X, up
        )

    p.use(trim).panel(0x2E3235, (-1.078, 1.216, 0.532), 0.245, 0.296, 0.285, 0.036, X, up, 3, 0.018)
    lights = Vector((-1.076, 1.216, 0.532)) + n * 0.145
    p.use(rubber).panel(DARK, lights + up * 0.072, 0.148, 0.088, 0.014, 0.014, X, up, 2)
    for i in range(5):
        p.use(trim).box(0x474B4F, lights + up * (0.044 + i * 0.014) + n * 0.010, (0.128, 0.005, 0.011))
    p.use(rubber).panel(DARK, lights - up * 0.002, 0.056, 0.030, 0.010, 0.005, X, up, 1)
    p.use(trim).panel(0x3B3E42, lights - up * 0.002 + n * 0.007, 0.044, 0.022, 0.008, 0.003, X, up, 1)
    dial_c = lights - up * 0.074
    p.use(rubber).rod(DARK, dial_c, dial_c + n * 0.012, 0.042, 18)
    p.use(trim).rod(SEAL, dial_c + n * 0.010, dial_c + n * 0.034, 0.026, 16, 0.022)
    p.use(trim).box(0x3E4246, dial_c + n * 0.034, (0.014, 0.044, 0.012))
    p.use(paint).pipe(CREAM, [dial_c + n * 0.041, dial_c + up * 0.020 + n * 0.041], 0.002, 4)
    for ang in (-0.85, 0.0, 0.85):
        pip = dial_c + n * 0.013 + (X * sin(ang) + up * cos(ang)) * 0.046
        p.use(paint).rod(CREAM, pip, pip + n * 0.002, 0.0035, 6)

    q = (X + 0.33 * Z).normalized()
    v = (Y - 0.50 * Z + 0.165 * X).normalized()
    qn = q.cross(v)
    base = Vector((-0.147, 1.269, 0.741))
    p.use(trim).panel(0x2F3336, base - qn * 0.132, 0.455, 0.312, 0.258, 0.034, q, v, 3, 0.020)
    p.use(trim).box(0x2E3235, (-0.42, 1.155, 0.515), (0.28, 0.21, 0.25), 0.04)
    keys(p, base, q, v, ctrl, body, where)

    plaque_c = base + v * 0.120 - q * 0.105 + qn * 0.004
    p.use(metal).panel(0xD2C3A8, plaque_c, 0.090, 0.038, 0.008, 0.005, q, v, 2)
    p.use(trim).text(SEAL, "317", plaque_c + qn * 0.0045, 0.023, q, v)
    for rx in (-0.036, 0.036):
        p.use(metal).rod(IRON, plaque_c + q * rx + qn * 0.003, plaque_c + q * rx + qn * 0.0055, 0.0028, 6)

    card_c = base + v * 0.126 + q * 0.072 + qn * 0.003
    p.use(paint).panel(0xEFE4CC, card_c, 0.122, 0.072, 0.003, 0.003, q, v, 1)
    p.use(trim).text(DARK, "10   GARE", card_c + v * 0.011 + qn * 0.002, 0.012, q, v, 0.081)
    p.text(DARK, "SAT 05:00", card_c - v * 0.012 + qn * 0.002, 0.011, q, v, 0.080)
    p.use(metal).panel(CHROME, card_c + v * 0.033 + qn * 0.004, 0.044, 0.014, 0.006, 0.002, q, v, 1)

    ticket_machine(p)

    p.use(rubber).pipe(SEAL, [(-0.70, 0.497, 0.626), (-0.70, 0.861, 0.645), (-0.70, 1.385, 0.951)], 0.072, 12)
    for k in range(4):
        frac = 0.25 + k * 0.14
        ry = 0.497 + (0.861 - 0.497) * frac
        rz = 0.626 + (0.645 - 0.626) * frac
        p.use(rubber).rod(DARK, (-0.70, ry - 0.010, rz), (-0.70, ry + 0.010, rz), 0.084, 12)
    p.use(rubber).pipe(
        SEAL, [(-0.754, 1.135, 0.792), (-0.899, 1.180, 0.818), (-0.974, 1.162, 0.864)], 0.012, 8
    )
    p.use(trim).rod(0x32353B, (-0.908, 1.180, 0.818), (-0.988, 1.162, 0.864), 0.023, 10)
    p.use(metal).rod(0x6E7175, (-0.935, 1.174, 0.834), (-0.962, 1.168, 0.850), 0.0235, 10)
    p.use(rubber).pipe(
        SEAL, [(-0.646, 1.135, 0.792), (-0.510, 1.175, 0.822), (-0.455, 1.162, 0.855)], 0.011, 7
    )
    p.use(trim).rod(0x32353B, (-0.505, 1.175, 0.822), (-0.445, 1.160, 0.860), 0.021, 8)

    p.finish()
    wheel(body, ctrl, where)


def seat_and_entry(body, where):
    p = Piece("Driver station", body, trim, where=where)
    p.box(0x2F3336, (-0.694, 0.428, 1.328), (0.948, 0.216, 1.543))
    p.use(metal).box(0x6D7072, (-0.69, 0.538, 0.84), (0.44, 0.008, 0.36))
    for k in range(5):
        p.use(rubber).box(DARK, (-0.69, 0.543, 0.72 + k * 0.055), (0.38, 0.004, 0.012))

    p.use(trim).box(0x494A4C, (-0.695, 0.691, 1.505), (0.39, 0.363, 0.399))
    for j in range(5):
        p.use(rubber).panel(SEAL, (-0.695, 0.619 + j * 0.045, 1.492), 0.431, 0.412, 0.037, 0.049, X, Z, 2)
    p.use(seat).panel(PETROL, (-0.70, 0.896, 1.49), 0.531, 0.536, 0.154, 0.081, X, -Z, 4, 0.043)
    up_s = (Y + Z * 0.14).normalized()
    p.panel(PETROL, (-0.70, 1.346, 1.719), 0.526, 0.918, 0.148, 0.122, X, up_s, 4, 0.034)
    p.panel(PETROL, (-0.70, 1.886, 1.785), 0.364, 0.217, 0.151, 0.062, X, Y, 4, 0.036)
    for row in range(6):
        for col in range(3):
            ux = -0.70 + (col - 1) * 0.135 + 0.025 * (row % 2)
            vy = 1.02 + row * 0.125
            vz = 1.644 + (vy - 1.346) * 0.14
            a = Vector((ux, vy, vz))
            p.quad(
                0xC78D44 if (row + col) % 2 else 0x8BA6A1,
                a,
                a + X * 0.032 + up_s * 0.014,
                a + X * 0.032 + up_s * 0.026,
                a + up_s * 0.012,
            )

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
    p.panel(0x4A4B49, (-0.208, 0.777, 1.463), 1.116, 0.786, 0.048, 0.077, Z, Y)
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
    p.use(trim).box(0x3E4042, (0, 0.605, 0.299), (2.203, 0.582, 0.165))
    p.use(metal).panel(IRON, (-0.216, 0.948, 1.35), 0.086, 0.034, 0.048, 0.011, Z, Y)
    p.finish()


def cockpit(body, ctrl, where):
    mirrors(body, where)
    console(body, ctrl, where)
    seat_and_entry(body, where)
