"""Fascias, glazed bays and folded aluminium side panels."""

from math import cos, sin, sqrt, pi
from parts import (
    Piece,
    X,
    Y,
    Z,
    AXLES,
    DOORS,
    CORAL,
    CREAM,
    SEAL,
    DARK,
    IRON,
    RIM,
    CHROME,
    RED,
    LEMON,
    AMBER,
    paint,
    metal,
    rubber,
    trim,
    pane,
    screen,
    lens,
    light,
    led,
)

WAIST = 1.30
GUTTER = 2.735
ARCH = 0.635


def paint_line(s):
    t = min(1, max(0, (s - 15.58) / 2.1))
    return 0.8 + 0.28 * t * t * (3 - 2 * t)


def sides(p, sign, lo, hi, wheels):
    x = sign * 1.275
    samples = [(lo, 0.25), (hi, 0.25)]
    for s in wheels:
        if lo < s < hi:
            outline = (
                [(s - ARCH, 0.25)]
                + [(s - ARCH * cos(pi * i / 18), 0.525 + ARCH * sin(pi * i / 18)) for i in range(19)]
                + [(s + ARCH, 0.25)]
            )
            samples.extend(outline)
            for radius, offset, c in ((ARCH + 0.028, 0, CREAM), (ARCH + 0.009, 0.004, SEAL)):
                path = (
                    [(x + offset * sign, 0.25, s - radius)]
                    + [
                        (x + offset * sign, 0.525 + radius * sin(pi * i / 18), s - radius * cos(pi * i / 18))
                        for i in range(19)
                    ]
                    + [(x + offset * sign, 0.25, s + radius)]
                )
                p.use(paint if c == CREAM else rubber).pipe(c, path, 0.012 if c == CREAM else 0.009, 6)
            p.use(rubber).sheet(SEAL, [[(sign * r, y, z) for z, y in outline] for r in (1.275, 1.212)], -Y)
    if lo > 10:
        samples.extend([(s, 0.25) for s in (15.94, 16.20, 16.55, 16.90, 17.30) if lo < s < hi])
    samples.sort(key=lambda t: t[0])
    cuts = []
    for (a, ya), (b, yb) in zip(samples, samples[1:]):
        if a == b:
            continue
        if (ya - paint_line(a)) * (yb - paint_line(b)) < 0:
            f = (paint_line(a) - ya) / (yb - ya - paint_line(b) + paint_line(a))
            cuts.append((a + (b - a) * f, ya + (yb - ya) * f))
    samples = sorted(samples + cuts, key=lambda t: t[0])
    p.use(paint)
    for (a, ya), (b, yb) in zip(samples, samples[1:]):
        if a == b:
            continue
        for c, bottom, top in (
            (CORAL, (ya, yb), (paint_line(a), paint_line(b))),
            (CREAM, (max(ya, paint_line(a)), max(yb, paint_line(b))), (WAIST, WAIST)),
        ):
            if top[0] <= bottom[0] + 1e-5 and top[1] <= bottom[1] + 1e-5:
                continue
            row = [(x, bottom[0], a), (x, top[0], a)]
            if top[0] - bottom[0] < 0.00001:
                row.pop()
            row.append((x, top[1], b))
            if top[1] - bottom[1] >= 0.00001:
                row.append((x, bottom[1], b))
            p.faces.append(p.ring(c, row if sign == 1 else reversed(row)))
        if ya == yb == 0.25:
            p.sheet(
                CORAL,
                [[(x, 0.25, z), (x - 0.012 * sign, 0.223, z), (x - 0.065 * sign, 0.22, z)] for z in (a, b)],
                X * sign,
            )
            p.use(rubber).box(SEAL, (x - 0.028 * sign, 0.216, (a + b) / 2), (0.045, 0.014, b - a))
            p.use(paint)
    p.use(trim).box(0xACA595, (sign * 1.226, 1.268, (lo + hi) / 2), (0.093, 0.066, hi - lo))
    a = lo
    for s in (*wheels, hi + 0.65):
        if s - 0.65 > a and s - 0.65 <= hi + 0.0001:
            b = s - 0.65
            p.box(0x847E73, (sign * 1.218, 0.783, (a + b) / 2), (0.047, 0.948, b - a))
            a = s + 0.65


def glazing(p, gl, sign, spans):
    x = sign * 1.266
    for start, end, bays in spans:
        base = 0.993 if start < 0.4 and sign == -1 else WAIST
        if base < WAIST:
            p.use(trim).box(
                SEAL, (sign * 1.28, (base + WAIST) / 2, (start + end) / 2), (0.012, WAIST - base, end - start)
            )
        p.use(rubber)
        for h in (base + 0.026, GUTTER - 0.023):
            p.box(SEAL, (x, h, (start + end) / 2), (0.041, 0.053, end - start))
        for s in [start + 0.031] + bays + [end - 0.031]:
            p.box(SEAL, (x - 0.025 * sign, (GUTTER + base) / 2, s), (0.074, GUTTER - base, 0.063))
            p.box(0x13181C, (x + 0.012 * sign, (GUTTER + base) / 2, s), (0.02, GUTTER - base, 0.039))
            p.use(trim).box(
                0x777574, (x - 0.073 * sign, (GUTTER + base) / 2, s), (0.025, GUTTER - base, 0.092)
            )
            p.use(rubber)
        for i, (a, b) in enumerate(zip([start + 0.024] + bays, bays + [end - 0.024])):
            a += 0.024
            b -= 0.024
            bottom, top = base + 0.044, GUTTER - 0.043
            if base < 1:
                bottom = base + 0.044
            mat = screen if a < 2.14 else pane
            gl.use(mat).sheet(
                0x77919A,
                [
                    [(sign * r, y, z) for z in (a, b)]
                    for r, y in ((1.262, bottom), (1.268, (top + bottom) / 2), (1.26, top))
                ],
                X * sign,
            )
            if (i % 2 == 0 and b - a > 1.06) or base < 1:
                p.box(SEAL, (x, top - 0.247, (a + b) / 2), (0.032, 0.028, b - a))
                p.use(metal).box(IRON, (x + sign * 0.012, top - 0.254, (a + b) / 2), (0.014, 0.01, b - a))
                p.use(trim).box(DARK, (x - sign * 0.021, top - 0.232, a + 0.15), (0.045, 0.05, 0.12))
                p.use(rubber)
        p.use(metal).box(IRON, (sign * 1.272, base, (start + end) / 2), (0.01, 0.012, end - start))


def hatches(p, sign, front):
    x = sign * 1.277
    edges = [2.184, 3.74, 5.13, 6.63, 8.02] if front else [12.56, 14.29, 15.92, 17.04]
    for s in edges:
        p.use(rubber).box(0x67271C, (x, 0.764, s), (0.003, 1.023, 0.008))
    for a, b in zip(edges, edges[1:]):
        if any(a < s < b for s in AXLES) or (sign == 1 and a < 13.45 < b):
            continue
        p.pipe(0x85352B, [(x, paint_line(z) - 0.008, z) for z in (a, (a + b) * 0.5, b)], 0.004, 4)
        for z in (a + 0.105, b - 0.105):
            p.use(metal).box(IRON, (x + sign * 0.004, 0.384, z), (0.012, 0.076, 0.064))
            p.box(CHROME, (x + sign * 0.014, 0.384, z), (0.010, 0.064, 0.053))
            p.use(trim).box(SEAL, (x + sign * 0.021, 0.382, z), (0.009, 0.049, 0.043))
    for s in [0.53, 4.35, 7.89, 9.53] if front else [11.42, 14.26, 16.79, 17.57]:
        p.use(rubber).panel(SEAL, (x, 0.511, s), 0.112, 0.055, 0.018, 0.018, Z, Y, 2)
        p.use(lens).panel(AMBER, (x + sign * 0.011, 0.511, s), 0.087, 0.031, 0.012, 0.01, Z, Y, 2)
    if not front:
        p.use(paint).box(0xA33827, (x, 0.752, 17.355), (0.003, 0.387, 0.52))
        for i in range(6):
            y = 0.603 + i * 0.058
            p.use(trim).box(DARK, (x + sign * 0.004, y, 17.355), (0.009, 0.039, 0.488))
            p.use(paint).box(CORAL, (x + sign * 0.010, y + 0.017, 17.355), (0.014, 0.019, 0.493))


def shoulder(p, lo, hi):
    for sign in (-1, 1):
        p.use(paint).sheet(
            CORAL,
            [
                [
                    (sign * x, y, s)
                    for x, y in (
                        (1.225, GUTTER),
                        (1.268, GUTTER),
                        (1.275, 2.77),
                        (1.274, 2.907),
                        (1.260, 2.97),
                        (1.231, 3.019),
                        (1.171, 3.053),
                        (1.10, 3.065),
                        (0, 3.08),
                    )
                ]
                for s in (lo, hi)
            ],
            X * sign + Y,
        )
        p.use(metal).box(0xC1462F, (sign * 1.275, 2.92, (lo + hi) / 2), (0.015, 0.018, hi - lo))
        p.use(trim).box(0xD5CBB2, (sign * 1.194, 2.785, (lo + hi) / 2), (0.083, 0.119, hi - lo))
    p.use(trim).box(0xE2D6BA, (0, 2.871, (lo + hi) / 2), (2.36, 0.108, hi - lo))


def pod(parent, lo):
    p = Piece("Roof ventilator", parent, paint, (0, 0, lo))
    p.panel(SEAL, (0, 3.095, lo), 1.60, 1.86, 0.048, 0.12, X, -Z)
    p.panel(0xEAD4B3, (0, 3.195, lo), 1.71, 2.11, 0.229, 0.17, X, -Z, 4, 0.075)
    for sign in (-1, 1):
        for d in (-0.439, 0.439):
            p.use(trim).panel(SEAL, (sign * 0.858, 3.205, lo + d), 0.794, 0.097, 0.012, 0.022, Z, Y, 2)
            for i in range(10):
                p.use(metal).box(
                    IRON, (sign * 0.865, 3.205, lo + d + (i - 4.5) * 0.069), (0.008, 0.088, 0.011)
                )
        p.use(trim).rod(0x393E3D, (0, 3.308, lo + 0.48 * sign), (0, 3.316, lo + 0.48 * sign), 0.377, 24)
        for i in range(11):
            a = (i - 5) * 0.064
            p.use(metal).box(
                0x938C7F, (0, 3.318, lo + 0.48 * sign + a), (2 * sqrt(0.377**2 - a * a), 0.004, 0.012)
            )
    return p.finish()


def skin(parent, front):
    lo, hi = (0.33, 9.65) if front else (11.25, 17.67)
    name = "Front" if front else "Rear"
    p = Piece(name + " · coachwork", parent, paint)
    gl = Piece(name + " · saloon glass", parent, pane)
    shoulder(p, lo, hi)
    for sign in (-1, 1):
        s = DOORS[0 if front else 1]
        intervals = [(lo, s - 0.677), (s + 0.677, hi)] if sign == 1 else [(lo, hi)]
        for a, b in intervals:
            sides(p, sign, a, b, AXLES[:2] if front else AXLES[2:])
        if front:
            spans = [(lo, intervals[0][1], [])] if sign == 1 else [(lo, 2.127, [1.45])]
            spans += [(2.127, hi, [3.55, 5.08, 6.61, 8.14])]
        else:
            spans = (
                [(lo, s - 0.677, []), (s + 0.677, hi, [15.28, 16.52])]
                if sign == 1
                else [(lo, hi, [12.55, 13.85, 15.15, 16.45])]
            )
        glazing(p, gl, sign, spans)
        hatches(p, sign, front)
    p.finish()
    gl.finish()


def curve(u, front):
    a = abs(u)
    sag, tip = (0.082, 0.05) if front else (0.017, 0.033)
    return (
        tip
        + sag * min(a / 0.995, 1) ** 2
        + (0.33 - tip - sag) * (1 - sqrt(max(0, 1 - (max(0, a - 0.995) / 0.28) ** 2)))
    )


def ends(parent, front):
    side = -1 if front else 1
    end = 0 if front else 18
    name = "Front" if front else "Rear"
    p = Piece(name + " · end panels", parent, paint)
    g = Piece(name + " · panorama", parent, screen if front else pane)
    xs = [0, 0.38, 0.72, 0.90, 0.96, 0.995, 1.043, 1.09, 1.116, 1.133, 1.175, 1.21, 1.24, 1.26, 1.272, 1.275]
    xs = [-x for x in xs[:0:-1]] + xs

    def pos(x, y, recess=0, width=1.275):
        s = curve(x, front)
        return (x * width / 1.275, y, end - side * (s + recess * (0.33 - s) / (0.33 - curve(0, front))))

    def band(color, a, b, d0=0, d1=0):
        p.sheet(color, [[pos(x, y, d) for x in xs] for y, d in ((a, d0), (b, d1))], Z * side)

    lower = 0.943 if front else 1.30
    p.use(paint)
    p.sheet(
        CORAL if front else 0x323336,
        [[pos(x, y, d, w) for x in xs] for y, d, w in ((0.222, 0.009, 1.263), (0.25, -0.026, 1.275))],
        Z * side,
    )
    band(CORAL if front else 0x393639, 0.25, 0.531, -0.026, -0.022)
    band(CORAL if front else 0x393639, 0.531, 0.563, -0.022, 0)
    p.use(rubber)
    band(SEAL, 0.563, 0.579)
    p.use(paint)
    band(CORAL, 0.579, lower if front else 1.08)
    if not front:
        band(CREAM, 1.08, lower)
    roof = [
        (GUTTER, 0, 1.268),
        (2.77, 0, 1.275),
        (2.907, 0, 1.274),
        (2.97, 0.016, 1.260),
        (3.019, 0.051, 1.231),
        (3.053, 0.104, 1.171),
        (3.065, 0.178, 1.10),
    ]
    for a, b in zip(xs, xs[1:]):
        c = CREAM if not front and 1.09 < abs((a + b) * 0.5) < 1.24 else CORAL
        p.sheet(c, [[pos(x, y, d, w) for x in (a, b)] for y, d, w in roof], Z * side + Y)
        p.faces.append(
            p.ring(CORAL, [pos(x, 3.065, 0.178, 1.10) for x in (a, b)] + [(0, 3.08, end - side * 0.33)])
        )
    p.use(trim).box(0xE2D6BA, (0, 2.84, end - side * 0.248), (2.08, 0.102, 0.17))

    def surface(color, xvals, low, high, depth=0, part=p):
        part.sheet(
            color, [[pos(x, h(x) if callable(h) else h, depth) for x in xvals] for h in (low, high)], Z * side
        )

    boundary = 1.21 if front else 1.09

    def edge(x):
        return (1 - sqrt(max(0, 1 - (max(0, abs(x) - boundary + 0.13) / 0.13) ** 2))) * 0.13

    pane_xs = [x for x in xs if abs(x) <= boundary]
    p.use(rubber)
    surface(SEAL, pane_xs, lower, lambda x: lower + 0.055 + edge(x))
    surface(SEAL, pane_xs, lambda x: GUTTER - 0.048 - edge(x), GUTTER)
    surface(
        0xB0CAD2 if front else 0x778992,
        pane_xs,
        lambda x: lower + 0.055 + edge(x),
        lambda x: GUTTER - 0.048 - edge(x),
        part=g,
    )
    for sign in (-1, 1):
        if front:
            surface(SEAL, [1.21 * sign, 1.24 * sign], lower, GUTTER)
            p.use(paint)
            surface(CORAL, [x * sign for x in xs if x >= 1.24], lower, GUTTER)
        else:
            p.use(paint)
            surface(CREAM, [x * sign for x in xs if 1.09 <= x <= 1.24], lower, GUTTER)
            surface(CREAM, [x * sign for x in xs if 1.09 <= x <= 1.24], 0.563, 1.08, -0.002)
            surface(CORAL, [x * sign for x in xs if x >= 1.24], lower, GUTTER)
            surface(CORAL, [x * sign for x in xs if x >= 1.24], 1.08, lower, -0.002)
        p.use(trim).box(SEAL, (sign * 1.204, 1.812, end - side * 0.31), (0.065, 1.684, 0.066))
        p.use(lens).panel(
            0xFF8123 if front else RED,
            (sign * 0.963, 2.834, end - side * (curve(0.963, front) - 0.013)),
            0.093,
            0.04,
            0.034,
            0.016,
            steps=2,
        )
    if front:
        nose(p)
    else:
        tail(p)
    plate(p, front)
    p.finish()
    g.finish()


def plate(p, front):
    sign = -1 if front else 1
    z = 0 if front else 18
    p.use(rubber).panel(SEAL, (0, 0.398, z - sign * 0.031), 0.593, 0.158, 0.046, 0.023)
    p.use(paint).panel(0xFFBB23, (0, 0.398, z - sign * 0.0045), 0.546, 0.122, 0.008, 0.01, steps=2)
    p.use(trim).text(0x171811, "WG 0317", (0, 0.398, z), 0.081, X * sign, Y, 0.43)
    for s in (-1, 1):
        p.use(metal).rod(RIM, (s * 0.257, 0.4, z - sign * 0.003), (s * 0.257, 0.4, z), 0.005, 6)


def nose(p):
    p.use(paint)
    p.text(CREAM, "317", (-0.84, 0.84, 0.079), 0.083, -X)
    for s in (-1, 1):
        n = (s * X * 0.16 - Z).normalized()
        u = n.cross(Y)
        local = X * (s * 0.873) + Y * 0.687 + Z * 0.107
        p.use(rubber).panel(DARK, local, 0.487, 0.184, 0.076, 0.031, u, Y, 2)
        p.use(metal).bezel(IRON, local + n * 0.039, 0.47, 0.171, 0.025, 0.009, u, Y, 2)
        for i, col in enumerate((AMBER, LEMON, LEMON)):
            c = local + n * 0.04 + u * ((1 - i) * s * 0.148)
            p.use(lens).panel(0xFF830B if i == 0 else RIM, c, 0.135, 0.138, 0.018, 0.02, u, Y, 2)
            if i:
                p.use(metal).rod(CHROME, c + n * 0.01, c + n * 0.016, 0.06, 14, 0.054)
                p.use(light if i == 1 else lens).rod(col, c + n * 0.016, c + n * 0.025, 0.05, 14, 0.043)
                p.use(lens).rod(LEMON, c + n * 0.025, c + n * 0.03, 0.027, 10, 0.018)
        p.use(trim).panel(0x7E2A20, (s * 0.83, 0.39, 0.066), 0.084, 0.099, 0.042, 0.016, u, Y, 2)
        p.use(paint).panel(CORAL, (s * 0.83, 0.39, 0.044), 0.069, 0.082, 0.009, 0.009, u, Y, 2)
        p.use(trim).rod(DARK, (s * 1.013, 0.938, 0.13), (s * 1.013, 0.938, 0.027), 0.031)
        p.pipe(SEAL, [(s * 1.013, 0.938, 0.036), (s * 0.83, 1.076, 0.045), (s * 0.561, 1.072, 0.035)], 0.014)
        p.use(rubber).pipe(
            DARK,
            [
                (s * x, 1.065 + (1 - x) * 0.022, curve(x, True) - 0.025)
                for x in (0.994, 0.77, 0.505, 0.261, 0.057)
            ],
            0.016,
            6,
        )
    p.use(trim).panel(DARK, (0, 2.50, 0.225), 2.21, 0.367, 0.11, 0.053)
    display(p, "10 GARE CENTRALE", 2.50, 0.166, True)


def tail(p):
    p.use(rubber).panel(SEAL, (0, 0.811, 17.955), 2.095, 0.478, 0.02, 0.071)
    p.use(paint).panel(CORAL, (0, 0.817, 17.969), 2.065, 0.449, 0.028, 0.052, lip=0.008)
    for i in range(3):
        h = 0.756 + 0.103 * i
        p.use(trim).panel(0x76271F, (0, h, 17.984), 1.396, 0.065, 0.008, 0.027)
        p.use(rubber).panel(DARK, (0, h, 17.989), 1.378, 0.051, 0.007, 0.023)
        p.use(metal).box(0x773226, (0, h - 0.023, 17.995), (1.322, 0.008, 0.006))
    p.use(paint).text(CREAM, "317", (-0.85, 0.863, 17.985), 0.079)
    for s in (-1, 1):
        p.use(metal).panel(RIM, (s * 0.918, 0.66, 17.987), 0.074, 0.061, 0.014, 0.009, steps=2)
        p.use(trim).box(SEAL, (s * 0.918, 0.66, 17.994), (0.058, 0.046, 0.01))
        p.use(rubber).box(DARK, (s * 0.967, 0.391, 17.98), (0.012, 0.273, 0.009))
        n = (s * X * 0.54 + Z).normalized()
        u = Y.cross(n)
        c = X * (s * 1.131) + Y * 0.982 + Z * 17.902
        p.panel(SEAL, c, 0.152, 0.606, 0.081, 0.066, u, Y, 4, 0.015)
        for i, col in enumerate((RED, 0xF9D7AF, AMBER, RED)):
            a = c + n * 0.046 + Y * ((i - 1.5) * 0.136)
            p.use(lens).panel(col, a, 0.121, 0.129, 0.025, 0.027, u, Y, 3, 0.009)
            for k in (-1, 0, 1):
                p.use(lens).panel(
                    0xED3F2F if i in (0, 3) else col,
                    a + n * 0.014 + Y * k * 0.028,
                    0.095,
                    0.009,
                    0.004,
                    0,
                    u,
                    Y,
                )
    p.use(trim).panel(DARK, (0, 2.484, 17.874), 0.59, 0.334, 0.084, 0.04)
    display(p, "10", 2.48, 17.92, False)


def display(p, label, y, z, front):
    font = {
        "1": (4, 12, 4, 4, 4, 4, 14),
        "0": (14, 17, 19, 21, 25, 17, 14),
        "G": (14, 17, 16, 23, 17, 17, 14),
        "A": (14, 17, 17, 31, 17, 17, 17),
        "R": (30, 17, 17, 30, 20, 18, 17),
        "E": (31, 16, 16, 30, 16, 16, 31),
        "C": (14, 17, 16, 16, 16, 17, 14),
        "N": (17, 25, 25, 21, 19, 19, 17),
        "T": (31, 4, 4, 4, 4, 4, 4),
        "L": (16, 16, 16, 16, 16, 16, 31),
        " ": (0,) * 7,
    }
    sign = -1 if front else 1
    p.use(led)
    w = 0.020 if front else 0.029
    for i, letter in enumerate(label):
        for j, row in enumerate(font[letter]):
            for k in range(5):
                if row & (16 >> k):
                    x = (6 * i + k - 3 * len(label) + 1) * w * sign
                    h = (3 - j) * (0.024 if i > 1 else 0.032) + y
                    a, b = 0.334 * w * sign, 0.0084 if i > 1 else 0.0104
                    p.quad(
                        0xFF980D, (x - a, h - b, z), (x + a, h - b, z), (x + a, h + b, z), (x - a, h + b, z)
                    )
