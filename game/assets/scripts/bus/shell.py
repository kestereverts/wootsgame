"""Fascias, glazed bays, compound rounded corners and folded aluminium side panels."""

from math import cos, sin, sqrt, pi, atan2
from mathutils import Vector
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
SHOULDER_BASE = 2.845
SHOULDER_R = 0.215
ROOF_CROWN = 3.080
ROOF_EDGE_Y = SHOULDER_BASE + SHOULDER_R  # 3.060
ROOF_EDGE_X = 1.275 - SHOULDER_R  # 1.060
CORAL_PATCH = 0xE5604A  # Half-shade brighter replacement skirt panel (BUS-DESIGN.md)


def shoulder_profile():
    """Shared cross-section (x, y) from GUTTER up to roof crown, matching sides and ends."""
    pts = [(1.275, GUTTER), (1.275, 2.790), (1.275, SHOULDER_BASE)]
    for k in range(1, 8):
        phi = (pi * 0.5) * k / 7
        pts.append((ROOF_EDGE_X + SHOULDER_R * cos(phi), SHOULDER_BASE + SHOULDER_R * sin(phi)))
    pts.append((0.55, ROOF_CROWN - (ROOF_CROWN - ROOF_EDGE_Y) * (0.55 / ROOF_EDGE_X) ** 2))
    pts.append((0.0, ROOF_CROWN))
    return pts


def paint_line(s):
    t = min(1, max(0, (s - 15.58) / 2.1))
    return 0.8 + 0.28 * t * t * (3 - 2 * t)


def sides(p, sign, lo, hi, wheels, front):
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
            for radius, offset, r_pipe, c, surf in (
                (ARCH + 0.032, 0.005, 0.015, CREAM, paint),
                (ARCH + 0.011, 0.007, 0.010, SEAL, rubber),
            ):
                path = (
                    [(x + offset * sign, 0.25, s - radius)]
                    + [
                        (x + offset * sign, 0.525 + radius * sin(pi * i / 18), s - radius * cos(pi * i / 18))
                        for i in range(19)
                    ]
                    + [(x + offset * sign, 0.25, s + radius)]
                )
                p.use(surf).pipe(c, path, r_pipe, 6)
            p.use(rubber).sheet(
                SEAL,
                [[(sign * r, y, z) for z, y in outline] for r in (1.275, 1.205)],
                -Y,
            )
            flap_s = s + ARCH + 0.025
            if flap_s < hi - 0.03:
                p.use(rubber).box(DARK, (sign * 1.155, 0.208, flap_s), (0.215, 0.088, 0.012))
    hatch_breaks = (2.184, 3.74, 5.13, 6.63, 8.02) if front else (12.56, 14.29, 15.92, 17.04)
    for s in hatch_breaks:
        if lo + 0.02 < s < hi - 0.02:
            if not any(abs(s - w) < ARCH + 0.04 for w in wheels):
                samples.append((s, 0.25))
    if lo > 10:
        samples.extend([(s, 0.25) for s in (15.94, 16.20, 16.55, 16.90, 17.30) if lo < s < hi])
    samples.sort(key=lambda t: t[0])
    dedup = []
    for pt in samples:
        if not dedup or abs(pt[0] - dedup[-1][0]) > 1e-4 or abs(pt[1] - dedup[-1][1]) > 1e-4:
            dedup.append(pt)
    samples = dedup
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
        if abs(a - b) < 1e-5:
            continue
        mid = 0.5 * (a + b)
        skirt_col = CORAL_PATCH if (front and sign == 1 and 5.13 <= mid <= 6.63) else CORAL
        for c, bottom, top in (
            (skirt_col, (ya, yb), (paint_line(a), paint_line(b))),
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
                skirt_col,
                [
                    [
                        (x, 0.25, z),
                        (x - 0.009 * sign, 0.228, z),
                        (x - 0.025 * sign, 0.218, z),
                        (x - 0.068 * sign, 0.216, z),
                    ]
                    for z in (a, b)
                ],
                X * sign,
            )
            p.use(rubber).box(SEAL, (x - 0.032 * sign, 0.213, (a + b) / 2), (0.044, 0.012, b - a))
            p.use(paint)
    if front and sign == -1 and lo < 2.13:
        p.use(trim).box(0x2D3033, (sign * 1.226, 0.960, (lo + 2.13) / 2), (0.093, 0.066, 2.13 - lo))
        p.use(trim).box(0xACA595, (sign * 1.226, 1.268, (2.13 + hi) / 2), (0.093, 0.066, hi - 2.13))
    else:
        p.use(trim).box(0xACA595, (sign * 1.226, 1.268, (lo + hi) / 2), (0.093, 0.066, hi - lo))
    a = lo
    for s in (*wheels, hi + 0.65):
        if s - 0.65 > a and s - 0.65 <= hi + 0.0001:
            b = s - 0.65
            col = 0x35383B if (front and sign == -1 and b <= 2.35) else 0x847E73
            p.box(col, (sign * 1.218, 0.783, (a + b) / 2), (0.047, 0.948, b - a))
            a = s + 0.65


def glazing(p, gl, sign, spans):
    x = sign * 1.266
    for start, end, bays in spans:
        base = 0.993 if start < 0.4 and sign == -1 else WAIST
        if base < WAIST:
            p.use(trim).box(
                SEAL,
                (sign * 1.276, (base + WAIST) / 2, (start + end) / 2),
                (0.012, WAIST - base, end - start),
            )
        p.use(rubber)
        p.box(SEAL, (x, base + 0.024, (start + end) / 2), (0.042, 0.048, end - start))
        p.box(SEAL, (x, GUTTER - 0.022, (start + end) / 2), (0.042, 0.044, end - start))
        p.box(DARK, (sign * 1.275, base + 0.008, (start + end) / 2), (0.010, 0.018, end - start))
        for s in [start + 0.028] + bays + [end - 0.028]:
            p.use(rubber).box(SEAL, (x - 0.022 * sign, (GUTTER + base) / 2, s), (0.068, GUTTER - base, 0.056))
            p.box(0x111519, (x + 0.009 * sign, (GUTTER + base) / 2, s), (0.014, GUTTER - base, 0.036))
            p.use(trim).box(
                0x303336 if s < 2.2 else 0x5B5A58,
                (x - 0.068 * sign, (GUTTER + base) / 2, s),
                (0.026, GUTTER - base, 0.076),
            )
        for i, (a, b) in enumerate(zip([start + 0.022] + bays, bays + [end - 0.022])):
            a += 0.022
            b -= 0.022
            bottom, top = base + 0.040, GUTTER - 0.039
            p.use(rubber)
            fx = sign * 1.261
            for y0, y1, z0, z1 in (
                (bottom, bottom + 0.022, a, b),
                (top - 0.022, top, a, b),
                (bottom + 0.022, top - 0.022, a, a + 0.020),
                (bottom + 0.022, top - 0.022, b - 0.020, b),
            ):
                pts = [(fx, y0, z0), (fx, y1, z0), (fx, y1, z1), (fx, y0, z1)]
                if sign < 0:
                    pts.reverse()
                p.quad(DARK, *pts)
            mat = screen if a < 2.14 else pane
            gl.use(mat).sheet(
                0x6C8993 if mat == pane else 0x8BA6B0,
                [
                    [(sign * r, y, z) for z in (a, b)]
                    for r, y in ((1.260, bottom), (1.266, (top + bottom) / 2), (1.258, top))
                ],
                X * sign,
            )
            if (i % 2 == 0 and b - a > 1.04) or base < 1:
                transom_y = top - 0.285
                p.use(rubber).box(SEAL, (x, transom_y, (a + b) / 2), (0.032, 0.024, b - a))
                p.use(metal).box(
                    IRON, (x + sign * 0.011, transom_y - 0.005, (a + b) / 2), (0.012, 0.009, b - a)
                )
                for lz in (a + 0.18, b - 0.18) if b - a > 0.9 else ((a + b) / 2,):
                    p.use(trim).box(DARK, (x - sign * 0.022, top - 0.055, lz), (0.032, 0.034, 0.058))
                    p.use(metal).box(RIM, (x - sign * 0.036, top - 0.055, lz), (0.008, 0.022, 0.036))
                if base < 1:
                    p.use(rubber).box(
                        SEAL, (x, (bottom + transom_y) / 2, (a + b) / 2), (0.022, transom_y - bottom, 0.026)
                    )
                    p.use(metal).box(
                        IRON,
                        (x - sign * 0.020, (bottom + transom_y) / 2, (a + b) / 2 + 0.03),
                        (0.014, 0.085, 0.018),
                    )
        p.use(metal).box(IRON, (sign * 1.273, base, (start + end) / 2), (0.008, 0.009, end - start))


def hatches(p, sign, front):
    x = sign * 1.275
    edges = [2.184, 3.74, 5.13, 6.63, 8.02] if front else [12.56, 14.29, 15.92, 17.04]
    for s in edges:
        p.use(rubber).box(0x3D1812, (x + sign * 0.001, 0.764, s), (0.003, 1.035, 0.0055))
    for a, b in zip(edges, edges[1:]):
        if any(a < s < b for s in AXLES) or (sign == 1 and a < 13.45 < b):
            continue
        p.use(rubber).pipe(
            0x4A1D16,
            [(x + sign * 0.001, paint_line(z) - 0.006, z) for z in (a, (a + b) * 0.5, b)],
            0.0028,
            4,
        )
        for z in (a + 0.16, b - 0.16):
            p.use(metal).box(IRON, (x + sign * 0.002, paint_line(z) - 0.010, z), (0.004, 0.012, 0.042))
        for z in (a + 0.115, b - 0.115):
            p.use(rubber).box(DARK, (x + sign * 0.0015, 0.378, z), (0.004, 0.060, 0.054))
            p.use(metal).box(RIM, (x + sign * 0.0030, 0.378, z), (0.003, 0.052, 0.046))
            p.use(trim).box(SEAL, (x + sign * 0.0045, 0.378, z), (0.0025, 0.034, 0.030))
            p.use(metal).box(CHROME, (x + sign * 0.0058, 0.378, z), (0.002, 0.014, 0.005))
    for s in [0.53, 4.35, 7.89, 9.53] if front else [11.42, 14.26, 16.79, 17.57]:
        p.use(rubber).panel(SEAL, (x + sign * 0.004, 0.495, s), 0.098, 0.042, 0.010, 0.012, Z, Y, 2)
        p.use(lens).panel(AMBER, (x + sign * 0.009, 0.495, s), 0.076, 0.024, 0.007, 0.007, Z, Y, 2)
    if not front:
        gz, gy, gw, gh = 17.345, 0.745, 0.490, 0.360
        p.use(rubber).box(0x451B14, (x + sign * 0.0015, gy, gz), (0.004, gh + 0.016, gw + 0.016))
        p.use(rubber).box(0x111418, (x + sign * 0.0032, gy, gz), (0.004, gh - 0.006, gw - 0.006))
        for i in range(7):
            ly = gy - 0.144 + i * 0.048
            p.use(paint).sheet(
                CORAL,
                [
                    [
                        (x + sign * 0.004, ly + 0.019, gz - gw * 0.48),
                        (x + sign * 0.004, ly + 0.019, gz + gw * 0.48),
                    ],
                    [
                        (x + sign * 0.010, ly + 0.005, gz - gw * 0.48),
                        (x + sign * 0.010, ly + 0.005, gz + gw * 0.48),
                    ],
                    [
                        (x + sign * 0.004, ly - 0.013, gz - gw * 0.48),
                        (x + sign * 0.004, ly - 0.013, gz + gw * 0.48),
                    ],
                ],
                X * sign,
            )


def shoulder(p, lo, hi, front):
    prof = shoulder_profile()
    for sign in (-1, 1):
        p.use(paint).sheet(
            CORAL,
            [[(sign * x, y, s) for x, y in prof] for s in (lo, hi)],
            X * sign + Y,
        )
        p.use(paint).pipe(
            CORAL,
            [(sign * 1.278, GUTTER + 0.014, lo), (sign * 1.278, GUTTER + 0.014, hi)],
            0.009,
            5,
        )
        p.use(rubber).pipe(
            DARK,
            [(sign * 1.277, GUTTER + 0.002, lo), (sign * 1.277, GUTTER + 0.002, hi)],
            0.004,
            4,
        )
        p.use(trim).box(0xD5CBB2, (sign * 1.194, 2.785, (lo + hi) / 2), (0.083, 0.119, hi - lo))
    p.use(trim).box(0xE2D6BA, (0, 2.871, (lo + hi) / 2), (2.36, 0.108, hi - lo))
    hatch_s = 6.95 if front else 12.60
    p.use(rubber).panel(SEAL, (0, ROOF_CROWN + 0.006, hatch_s), 0.72, 0.64, 0.014, 0.06, X, -Z, 2)
    p.use(paint).panel(0xEAD4B3, (0, ROOF_CROWN + 0.014, hatch_s), 0.68, 0.60, 0.014, 0.05, X, -Z, 2)


def door_header_fascia(p, gl, front):
    """Seamless exterior doorway header matching 317-boarding.webp."""
    s = DOORS[0 if front else 1]
    if front:
        p.use(paint).sheet(
            CORAL,
            [[(1.275, 2.455, z), (1.275, GUTTER, z)] for z in (s - 0.677, s + 0.677)],
            X,
        )
        p.use(rubber).box(0x4E1F18, (1.276, 2.458, s), (0.003, 0.006, 1.354))
        for z in (s - 0.675, s + 0.675):
            p.use(rubber).box(0x4E1F18, (1.276, 2.595, z), (0.003, 0.275, 0.005))
        p.use(rubber).box(SEAL, (1.248, 2.416, s), (0.052, 0.082, 1.354))
        p.use(metal).box(DARK, (1.274, 2.448, s), (0.014, 0.014, 1.366))
    else:
        p.use(rubber).box(SEAL, (1.258, GUTTER - 0.022, s), (0.044, 0.044, 1.354))
        p.use(rubber).box(SEAL, (1.258, 2.410, s), (0.044, 0.072, 1.354))
        for z in (s - 0.652, s + 0.652):
            p.use(rubber).box(SEAL, (1.258, 2.555, z), (0.044, 0.360, 0.052))
        p.use(rubber).box(DARK, (1.236, 2.570, s), (0.022, 0.265, 1.260))
        gl.use(pane).sheet(
            0x6C8993,
            [[(1.262, y, z) for z in (s - 0.628, s + 0.628)] for y in (2.444, GUTTER - 0.042)],
            X,
        )
        p.use(metal).box(DARK, (1.274, 2.382, s), (0.014, 0.014, 1.366))


def pod(parent, lo):
    """Aerodynamic low cream roof ventilation pod with twin recessed louvered intake grilles."""
    p = Piece("Roof ventilator", parent, paint, (0, 0, lo))
    p.use(rubber).panel(SEAL, (0, 3.092, lo), 1.58, 2.02, 0.044, 0.16, X, -Z, 3)
    rings = []
    for y, wx, wz, r in (
        (3.100, 1.66, 2.22, 0.22),
        (3.150, 1.72, 2.24, 0.23),
        (3.225, 1.67, 2.15, 0.22),
        (3.285, 1.51, 1.95, 0.20),
        (3.314, 1.24, 1.62, 0.16),
    ):
        rings.append([(x, y, lo + z) for x, z in _rounded_rect_loop(wx, wz, r, 3)])
    p.use(paint).stack(0xECD8B9, rings)
    for sign in (-1, 1):
        for d in (-0.44, 0.44):
            p.use(rubber).panel(SEAL, (sign * 0.848, 3.195, lo + d), 0.78, 0.108, 0.026, 0.022, Z, Y, 2)
            p.use(trim).box(DARK, (sign * 0.858, 3.195, lo + d), (0.014, 0.080, 0.73))
            for i in range(10):
                p.use(metal).box(
                    IRON,
                    (sign * 0.864, 3.195, lo + d + (i - 4.5) * 0.070),
                    (0.010, 0.076, 0.010),
                )
        p.use(trim).rod(0x363A3B, (0, 3.309, lo + 0.46 * sign), (0, 3.318, lo + 0.46 * sign), 0.365, 20)
        for i in range(9):
            a = (i - 4) * 0.076
            p.use(metal).box(
                0x8E887B,
                (0, 3.318, lo + 0.46 * sign + a),
                (2 * sqrt(max(0.001, 0.365**2 - a * a)), 0.004, 0.011),
            )
    return p.finish()


def _rounded_rect_loop(w, h, r, steps=3):
    r = min(r, w * 0.49, h * 0.49)
    pts = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(steps + 1):
            a = (i + j / steps) * pi / 2
            pts.append((sx * (w * 0.5 - r) + cos(a) * r, sy * (h * 0.5 - r) + sin(a) * r))
    return pts


def skin(parent, front):
    lo, hi = (0.33, 9.65) if front else (11.25, 17.67)
    name = "Front" if front else "Rear"
    p = Piece(name + " · coachwork", parent, paint)
    gl = Piece(name + " · saloon glass", parent, pane)
    shoulder(p, lo, hi, front)
    door_header_fascia(p, gl, front)
    for sign in (-1, 1):
        s = DOORS[0 if front else 1]
        intervals = [(lo, s - 0.677), (s + 0.677, hi)] if sign == 1 else [(lo, hi)]
        for a, b in intervals:
            sides(p, sign, a, b, AXLES[:2] if front else AXLES[2:], front)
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


def _plan_contour_half(front, n_face=8, n_corner=16):
    if front:
        w_core, ds_tip, sag = 0.953, 0.030, 0.070
    else:
        w_core, ds_tip, sag = 0.995, 0.028, 0.020
    ds_join = ds_tip + sag
    m = 2.0 * sag / w_core
    p0x, p0s = w_core, ds_join
    p1x, p1s = 1.275, ds_join + m * (1.275 - w_core)
    p2x, p2s = 1.275, 0.330
    alpha = pi * 0.5 - atan2(m, 1.0)
    w = cos(alpha * 0.5)

    raw = []
    for i in range(n_face):
        t = i / n_face
        x = w_core * t
        ds = ds_tip + sag * t * t
        tx = 1.0
        ts = 2.0 * sag * t / w_core
        ln = sqrt(tx * tx + ts * ts)
        raw.append((x, ds, ts / ln, -tx / ln))
    for i in range(n_corner + 1):
        t = i / n_corner
        t = t * (1.55 - 0.55 * t)
        b0 = (1.0 - t) ** 2
        b1 = 2.0 * t * (1.0 - t) * w
        b2 = t * t
        denom = b0 + b1 + b2
        x = (b0 * p0x + b1 * p1x + b2 * p2x) / denom
        ds = (b0 * p0s + b1 * p1s + b2 * p2s) / denom
        db0 = -2.0 * (1.0 - t)
        db1 = 2.0 * (1.0 - 2.0 * t) * w
        db2 = 2.0 * t
        ddenom = db0 + db1 + db2
        tx = (db0 * p0x + db1 * p1x + db2 * p2x) * denom - (b0 * p0x + b1 * p1x + b2 * p2x) * ddenom
        ts = (db0 * p0s + db1 * p1s + db2 * p2s) * denom - (b0 * p0s + b1 * p1s + b2 * p2s) * ddenom
        ln = sqrt(tx * tx + ts * ts)
        raw.append((x, ds, ts / ln, -tx / ln))

    out = []
    u = 0.0
    for idx, (x, ds, nx, ns) in enumerate(raw):
        if idx > 0:
            px, pds = raw[idx - 1][0], raw[idx - 1][1]
            u += sqrt((x - px) ** 2 + (ds - pds) ** 2)
        out.append((u, x, ds, nx, ns))
    return out


_CONTOURS = {True: _plan_contour_half(True), False: _plan_contour_half(False)}


def sample_contour(u, front):
    half = _CONTOURS[front]
    umax = half[-1][0]
    sign = -1.0 if u < 0 else 1.0
    au = min(umax, abs(u))
    lo_i, hi_i = 0, len(half) - 1
    while hi_i - lo_i > 1:
        mid = (lo_i + hi_i) // 2
        if half[mid][0] <= au:
            lo_i = mid
        else:
            hi_i = mid
    u0, x0, s0, nx0, ns0 = half[lo_i]
    u1, x1, s1, nx1, ns1 = half[hi_i]
    t = 0.0 if u1 == u0 else (au - u0) / (u1 - u0)
    x = x0 + (x1 - x0) * t
    ds = s0 + (s1 - s0) * t
    nx = nx0 + (nx1 - nx0) * t
    ns = ns0 + (ns1 - ns0) * t
    ln = sqrt(nx * nx + ns * ns)
    return sign * x, ds, sign * nx / ln, ns / ln


def u_for_x(x_query, front):
    half = _CONTOURS[front]
    sign = -1.0 if x_query < 0 else 1.0
    ax = min(1.275, abs(x_query))
    for i in range(len(half) - 1):
        if half[i][1] <= ax <= half[i + 1][1]:
            dx = half[i + 1][1] - half[i][1]
            t = 0.0 if dx < 1e-9 else (ax - half[i][1]) / dx
            return sign * (half[i][0] + (half[i + 1][0] - half[i][0]) * t)
    return sign * half[-1][0]


def curve(x_query, front):
    half = _CONTOURS[front]
    ax = min(1.275, abs(x_query))
    for i in range(len(half) - 1):
        if half[i][1] <= ax <= half[i + 1][1]:
            dx = half[i + 1][1] - half[i][1]
            t = 0.0 if dx < 1e-9 else (ax - half[i][1]) / dx
            return half[i][2] + (half[i + 1][2] - half[i][2]) * t
    return 0.33


def _welded_ring_stack(part, color, rings_pts, out_dir):
    """Loft a list of closed 3D loops with fully welded vertices across both ring and loop directions."""
    ring_ids = [part.ring(color, pts) for pts in rings_pts]
    n = len(ring_ids[0])
    v0, v1, v2 = Vector(rings_pts[0][0]), Vector(rings_pts[0][1]), Vector(rings_pts[1][0])
    flip = (v1 - v0).cross(v2 - v0).dot(out_dir) < 0
    for ra, rb in zip(ring_ids, ring_ids[1:]):
        for i in range(n):
            j = (i + 1) % n
            part.faces.append((ra[i], rb[i], rb[j], ra[j]) if flip else (ra[i], ra[j], rb[j], rb[i]))


def ends(parent, front):
    side = -1 if front else 1
    end = 0.0 if front else 18.0
    name = "Front" if front else "Rear"
    p = Piece(name + " · end panels", parent, paint)
    g = Piece(name + " · panorama", parent, screen if front else pane)
    half = _CONTOURS[front]
    umax = half[-1][0]
    u_cream_in, u_cream_out = 1.015, 1.245
    pos_us = sorted(set([pt[0] for pt in half] + ([] if front else [u_cream_in, u_cream_out])))
    # Resolve the transition into the long, flat flank.
    pos_us.insert(-1, umax - 0.002)
    us = [-u for u in pos_us[:0:-1]] + pos_us

    def surf_pt(u, y, depth=0.0, push_out=0.0):
        x, ds, nx, ns = sample_contour(u, front)
        edge_fade = 1.0 - (abs(u) / umax) ** 4
        d_norm = depth - push_out
        x_out = x - nx * (d_norm * 0.78 * edge_fade)
        ds_out = ds + d_norm * max(0.0, -ns)
        return (x_out, y, end - side * ds_out)

    def glass_rake(y):
        if not front:
            return 0.0
        t = min(1.0, max(0.0, (y - 0.94) / (2.735 - 0.94)))
        s = t * t * (3.0 - 2.0 * t)
        return 0.042 * s - 0.014 * sin(pi * t)

    def end_band(color, y0, y1, push0=0.0, push1=0.0, u_seq=None):
        seq = us if u_seq is None else u_seq
        p.sheet(
            color,
            [[surf_pt(u, y, push_out=po) for u in seq] for y, po in ((y0, push0), (y1, push1))],
            Z * side,
        )

    bumper_col = CORAL if front else 0x26282C
    bumper_dark = 0xB84634 if front else 0x1D1F23
    tip_push = 0.016 if front else 0.014
    p.use(paint if front else trim)
    p.sheet(
        bumper_dark,
        [
            [
                (
                    sample_contour(u, front)[0] * (1.262 / 1.275),
                    0.218,
                    end - side * (sample_contour(u, front)[1] + 0.018 * (-sample_contour(u, front)[3])),
                )
                for u in us
            ],
            [surf_pt(u, 0.250, push_out=tip_push * 0.65) for u in us],
        ],
        Z * side,
    )
    p.sheet(
        bumper_col,
        [
            [surf_pt(u, y, push_out=po) for u in us]
            for y, po in (
                (0.250, tip_push * 0.65),
                (0.295, tip_push),
                (0.495, tip_push),
                (0.542, tip_push * 0.72),
                (0.562, 0.003),
            )
        ],
        Z * side,
    )
    p.use(rubber)
    end_band(SEAL, 0.562, 0.576, 0.003, 0.0)

    lower = 0.940 if front else 1.300
    p.use(paint)
    if front:
        end_band(CORAL, 0.576, 0.760, 0.0, 0.002)
        p.use(rubber)
        end_band(0x4F1E16, 0.760, 0.768, 0.002, -0.002)
        p.use(paint)
        end_band(CORAL, 0.768, lower, 0.0, 0.0)
        for sign in (-1, 1):
            u_split = sign * 0.96
            x_sp, ds_sp, nx_sp, ns_sp = sample_contour(u_split, True)
            p.use(rubber).box(
                0x4A1D16,
                (x_sp + nx_sp * 0.002, 0.405, end - side * (ds_sp + ns_sp * (tip_push + 0.002))),
                (0.006, 0.300, 0.006),
            )
    else:
        u_zones_low = [
            (CORAL, [u for u in us if u <= -u_cream_out + 1e-6]),
            (CREAM, [u for u in us if -u_cream_out - 1e-6 <= u <= -u_cream_in + 1e-6]),
            (CORAL, [u for u in us if -u_cream_in - 1e-6 <= u <= u_cream_in + 1e-6]),
            (CREAM, [u for u in us if u_cream_in - 1e-6 <= u <= u_cream_out + 1e-6]),
            (CORAL, [u for u in us if u >= u_cream_out - 1e-6]),
        ]
        for col, seq in u_zones_low:
            end_band(col, 0.576, 1.080, 0.0, 0.0, seq)
        u_zones_belt = [
            (CORAL, [u for u in us if u <= -u_cream_out + 1e-6]),
            (CREAM, [u for u in us if -u_cream_out - 1e-6 <= u <= u_cream_out + 1e-6]),
            (CORAL, [u for u in us if u >= u_cream_out - 1e-6]),
        ]
        for col, seq in u_zones_belt:
            end_band(col, 1.080, lower, 0.0, 0.0, seq)
        for sign in (-1, 1):
            u_split = sign * 1.025
            x_sp, ds_sp, nx_sp, ns_sp = sample_contour(u_split, False)
            p.use(rubber).box(
                DARK,
                (x_sp + nx_sp * 0.003, 0.405, end - side * (ds_sp + ns_sp * (tip_push + 0.003))),
                (0.007, 0.295, 0.007),
            )

    win_y_lo = lower
    win_y_hi = GUTTER
    if front:
        half_u_win = umax - 0.037
        gasket_w = 0.052
        r_top, r_bot = 0.295, 0.235
        y_ap_lo, y_ap_hi = win_y_lo + 0.012, win_y_hi - 0.008
    else:
        half_u_win = 1.025
        gasket_w = 0.054
        r_top, r_bot = 0.185, 0.155
        y_ap_lo, y_ap_hi = win_y_lo + 0.012, win_y_hi - 0.014

    # Sample the corner arcs directly so that the glass and seal share a boundary.
    # A radial fan through the middle of the pane flattens the wrap at the pillars.
    steps = 13
    border = pos_us if front else [u for u in pos_us if u <= u_cream_out]
    half_columns = len(border) - 1 - 9
    rows = 8

    def edges(inset, upper):
        r = (r_top if upper else r_bot) - inset
        extent = half_u_win - inset
        level = y_ap_hi - inset if upper else y_ap_lo + inset
        half_row = [((extent - r) * i / half_columns, level) for i in range(half_columns)]
        for j in range(steps + 1):
            angle = pi * j / (2 * steps)
            half_row.append(
                (extent - r + r * sin(angle), level + (1 if not upper else -1) * r * (1 - cos(angle)))
            )
        return [(-u, y) for u, y in half_row[:0:-1]] + half_row

    def grid(inset):
        a, b = edges(inset, False), edges(inset, True)
        return [
            [(u0 + (u1 - u0) * j / rows, h0 + (h1 - h0) * j / rows) for (u0, h0), (u1, h1) in zip(a, b)]
            for j in range(rows + 1)
        ]

    def loop(points):
        return (
            points[0][:-1] + [r[-1] for r in points[:-1]] + points[-1][:0:-1] + [r[0] for r in points[:0:-1]]
        )

    ring_ap = loop(grid(0))
    ring_bevel = loop(grid(0.008))
    ring_gasket_out = loop(grid(0.016))
    glass_grid = grid(gasket_w)
    ring_glass = loop(glass_grid)

    # Reuse the bumper and shoulder stations around the aperture. Skipping a
    # curved station on just one side of the seam leaves a visible wedge.
    def outer_edge(upper):
        y = win_y_hi if upper else win_y_lo
        direction = -1 if upper else 1
        radius = r_top if upper else r_bot
        coords = [(u, y) for u in border] + [
            (border[-1], y + direction * radius * i / 4) for i in range(1, 5)
        ]
        return [(-u, y) for u, y in coords[:0:-1]] + coords

    lo, hi = outer_edge(False), outer_edge(True)
    ring_outer = loop(
        [lo]
        + [[(u, h + (k - h) * j / rows) for (u, h), (_, k) in zip(lo, hi)] for j in range(1, rows)]
        + [hi]
    )
    ring_mid1 = [(u * 0.65 + x * 0.35, h * 0.65 + y * 0.35) for (u, h), (x, y) in zip(ring_outer, ring_ap)]
    ring_mid2 = [(u * 0.3 + x * 0.7, h * 0.3 + y * 0.7) for (u, h), (x, y) in zip(ring_outer, ring_ap)]

    if front:
        p.use(paint)
        outer_3d = [surf_pt(u, y, 0.0) for u, y in ring_outer]
        mid1_3d = [surf_pt(u, y, 0.0) for u, y in ring_mid1]
        mid2_3d = [surf_pt(u, y, 0.0) for u, y in ring_mid2]
        ap_3d = [surf_pt(u, y, 0.0) for u, y in ring_ap]
        bevel_3d = [surf_pt(u, y, 0.015 + glass_rake(y) * 0.45) for u, y in ring_bevel]
        _welded_ring_stack(p, CORAL, [outer_3d, mid1_3d, mid2_3d, ap_3d, bevel_3d], Z * side)
    else:
        p.use(paint)
        for col, seq in (u_zones_low[0], u_zones_low[-1]):
            end_band(col, lower, GUTTER, 0, 0, seq)
        rings_uv = [ring_outer, ring_mid1, ring_mid2, ring_ap, ring_bevel]
        depths = [0.0, 0.0, 0.0, 0.0, 0.015]
        rings_3d = [[surf_pt(u, y, d) for u, y in ruv] for ruv, d in zip(rings_uv, depths)]

        def rear_frame_col(i):
            j = (i + 1) % len(ring_ap)
            um = 0.5 * (ring_outer[i][0] + ring_outer[j][0])
            if min(ring_outer[i][1], ring_outer[j][1]) > GUTTER - 1e-5 and abs(um) < u_cream_in:
                return CORAL
            return CREAM

        n = len(ring_ap)
        cols = [rear_frame_col(i) for i in range(n)]
        start = 0
        while start < n and cols[start] == cols[(start - 1) % n]:
            start += 1
        start %= n
        idx = 0
        while idx < n:
            cur_col = cols[(start + idx) % n]
            run = []
            while idx < n and cols[(start + idx) % n] == cur_col:
                run.append((start + idx) % n)
                idx += 1
            v_indices = run + [(run[-1] + 1) % n]
            rows = [[r3d[k] for k in v_indices] for r3d in rings_3d]
            p.sheet(cur_col, rows, Z * side)

    p.use(rubber)
    bevel_g3d = [surf_pt(u, y, 0.015 + glass_rake(y) * 0.45) for u, y in ring_bevel]
    gask_out_3d = [surf_pt(u, y, 0.008 + glass_rake(y) * 0.65) for u, y in ring_gasket_out]
    glass_edge_3d = [surf_pt(u, y, 0.022 + glass_rake(y)) for u, y in ring_glass]
    _welded_ring_stack(p, SEAL, [bevel_g3d, gask_out_3d], Z * side)
    _welded_ring_stack(p, DARK, [gask_out_3d, glass_edge_3d], Z * side)

    glass_col = 0xA8C2CB if front else 0x68808A
    g.use(screen if front else pane)
    g.sheet(
        glass_col, [[surf_pt(u, h, 0.022 + glass_rake(h)) for u, h in row] for row in glass_grid], Z * side
    )

    p.use(paint)
    brow_push = 0.014 if front else 0.0

    def roof_pt(u, phi):
        x0, ds0, nx, ns = sample_contour(u, front)
        ds_base = ds0 - brow_push * max(0.0, -ns)
        inset = SHOULDER_R * (1.0 - cos(phi))
        # Shrink the end curve toward its chord, preserving tangency at the side.
        # A normal offset folds over itself when the local radius drops below the fillet.
        x = x0 * (1 - inset / 1.275)
        ds = ds_base + (0.33 - ds_base) * inset / 0.33
        crown = (ROOF_CROWN - ROOF_EDGE_Y) * (1 - (x0 / 1.275) ** 2)
        y = SHOULDER_BASE + SHOULDER_R * sin(phi) + crown * sin(phi) ** 2
        return (x, y, end - side * ds)

    def build_roof_fillet(col, u_seq):
        # The paint attribute splits vertices at the rear stripe. Give both sides the same tangent.
        if not front:
            u_seq = sorted(
                u_seq
                + [
                    u + delta
                    for u in (u_seq[0], u_seq[-1])
                    for delta in (-0.002, 0.002)
                    if u_seq[0] < u + delta < u_seq[-1] and abs(u) < umax - 0.001
                ]
            )
        rows = [
            [surf_pt(u, GUTTER, 0.0, 0.0) for u in u_seq],
            [surf_pt(u, 2.790, 0.0, brow_push * 0.55) for u in u_seq],
            [roof_pt(u, 0.0) for u in u_seq],
        ] + [[roof_pt(u, (pi * 0.5) * k / 7) for u in u_seq] for k in range(1, 8)]
        p.sheet(col, rows, Z * side + Y)
        return rows[-1]

    if front:
        top_ring = build_roof_fillet(CORAL, us)
    else:
        top_ring = []
        for col, seq in u_zones_low:
            tr = build_roof_fillet(col, seq)
            top_ring.extend(tr if not top_ring else tr[1:])

    # Cap the remaining distance to the cambered roof without folding back through the corner.
    cap = [
        p.ring(
            CORAL,
            [
                (x, y, z),
                (x, ROOF_CROWN - (ROOF_CROWN - ROOF_EDGE_Y) * (x / ROOF_EDGE_X) ** 2, end - side * 0.33),
            ]
            if abs(z - (end - side * 0.33)) > 1e-6
            else [(x, y, z)],
        )
        for x, y, z in top_ring
    ]
    for a, b in zip(cap, cap[1:]):
        face = a + b[::-1]
        p.faces.append(face if front else face[::-1])

    for sign in (-1, 1):
        p.use(trim).box(
            SEAL if front else 0x454648,
            (sign * 1.198, 1.812, end - side * 0.347),
            (0.068, 1.72, 0.068),
        )
        u_m = sign * 0.94
        xm, dsm, nxm, nsm = sample_contour(u_m, front)
        m_n = Vector((nxm, 0.14, -side * nsm)).normalized()
        m_u = m_n.cross(Y).normalized()
        m_pos = Vector((xm, 2.825, end - side * (dsm - brow_push * (-nsm)))) + m_n * 0.004
        p.use(rubber).panel(SEAL, m_pos, 0.088, 0.030, 0.012, 0.010, m_u, Y, 2)
        p.use(lens).panel(
            0xFF9426 if front else RED, m_pos + m_n * 0.006, 0.068, 0.017, 0.007, 0.006, m_u, Y, 2
        )

    if front:
        p.use(trim).panel(0x36383A, (0.0, 2.715, 0.54), 2.30, 0.56, 0.110, 0.03, X, -Z, 2)
        for sx in (-0.34, 0.34):
            p.use(rubber).box(DARK, (sx, 2.658, 0.54), (0.005, 0.004, 0.52))
        for sign in (-1, 1):
            p.use(rubber).panel(DARK, (sign * 0.62, 2.658, 0.56), 0.22, 0.095, 0.012, 0.014, X, -Z, 2)
            p.use(light).panel(0xFFD58A, (sign * 0.62, 2.652, 0.56), 0.185, 0.068, 0.008, 0.009, X, -Z, 2)
        nose(p)
    else:
        p.use(trim).box(0xD8CCB2, (0, 2.835, end - side * 0.255), (2.06, 0.105, 0.17))
        tail(p)
    plate(p, front)
    p.finish()
    g.finish()


def plate(p, front):
    sign = -1 if front else 1
    z = 0.0 if front else 18.0
    p.use(rubber).panel(SEAL, (0, 0.398, z - sign * 0.013), 0.576, 0.146, 0.016, 0.016, steps=2)
    p.use(paint).panel(0xFFBB23, (0, 0.398, z - sign * 0.0042), 0.542, 0.118, 0.007, 0.009, steps=2)
    p.use(trim).text(0x171811, "WG 0317", (0, 0.398, z), 0.079, X * sign, Y, 0.425)
    for s in (-1, 1):
        p.use(metal).rod(RIM, (s * 0.254, 0.398, z - sign * 0.003), (s * 0.254, 0.398, z), 0.0045, 6)
    if not front:
        for s in (-1, 1):
            p.use(trim).box(DARK, (s * 0.145, 0.486, 17.984), (0.048, 0.018, 0.022))
            p.use(light).box(LEMON, (s * 0.145, 0.476, 17.982), (0.032, 0.005, 0.012))


def nose(p):
    u317 = u_for_x(-0.82, True)
    x3, ds3, nx3, ns3 = sample_contour(u317, True)
    n3 = Vector((nx3, 0.0, ns3)).normalized()
    u3 = Y.cross(n3).normalized()
    p.use(paint).text(CREAM, "317", Vector((x3, 0.855, ds3)) + n3 * 0.004, 0.082, u3, Y)

    for s in (-1, 1):
        u_hl = u_for_x(s * 0.85, True)
        xh, dsh, nxh, nsh = sample_contour(u_hl, True)
        n = Vector((nxh, 0.0, nsh)).normalized()
        u = n.cross(Y).normalized()
        local = Vector((xh, 0.668, dsh)) - n * 0.012

        p.use(rubber).panel(DARK, local, 0.475, 0.160, 0.032, 0.020, u, Y, 2)
        p.use(metal).bezel(0x3D4246, local + n * 0.017, 0.460, 0.146, 0.016, 0.008, u, Y, 2)

        ind_c = local + n * 0.018 + u * (s * 0.156)
        p.use(lens).panel(0xFF7E08, ind_c, 0.132, 0.126, 0.013, 0.012, u, Y, 2)
        for k in (-1, 0, 1):
            p.use(lens).panel(0xFFA024, ind_c + n * 0.007 + u * (k * 0.034), 0.005, 0.104, 0.004, 0, u, Y)

        for i in (0, 1):
            c = local + n * 0.017 + u * (s * (0.006 - i * 0.144))
            p.use(metal).panel(CHROME, c, 0.134, 0.124, 0.008, 0.010, u, Y, 2)
            p.use(metal).bezel(0x8E9396, c + n * 0.005, 0.124, 0.114, 0.008, 0.012, u, Y, 2)
            p.use(light if i == 0 else lens).panel(LEMON, c + n * 0.007, 0.092, 0.084, 0.006, 0.012, u, Y, 2)
            p.use(light).rod(0xFFF9E0, c + n * 0.009, c + n * 0.0125, 0.022, 10, 0.016)
            p.use(metal).panel(0xC8CED0, c + n * 0.011, 0.115, 0.004, 0.003, 0, u, Y)

        u_tow = u_for_x(s * 0.78, True)
        xt, dst, nxt, nst = sample_contour(u_tow, True)
        tn = Vector((nxt, 0.0, nst)).normalized()
        tu = tn.cross(Y).normalized()
        tow_c = Vector((xt, 0.395, dst + nst * 0.016))
        p.use(rubber).panel(0x4E1E16, tow_c + tn * 0.002, 0.076, 0.086, 0.004, 0.008, tu, Y, 2)
        p.use(paint).panel(CORAL, tow_c + tn * 0.0042, 0.066, 0.076, 0.004, 0.006, tu, Y, 2)
        p.use(trim).panel(DARK, tow_c + tn * 0.0068 - Y * 0.022, 0.024, 0.007, 0.003, 0, tu, Y)

        dy_stag = 0.022 if s < 0 else 0.0
        spindle = Vector((s * 0.88, 0.968, curve(0.88, True) + 0.006))
        p.use(rubber).rod(DARK, spindle + Z * 0.026, spindle - Z * 0.018, 0.020, 10, 0.016)
        p.use(trim).rod(SEAL, spindle - Z * 0.014, spindle - Z * 0.025, 0.014, 8)
        arm_mid = Vector((s * 0.56, 1.118 + dy_stag, curve(0.56, True) - 0.008))
        arm_tip = Vector((s * 0.14, 1.158 + dy_stag, curve(0.14, True) - 0.012))
        p.use(trim).pipe(0x0B0E12, [spindle - Z * 0.020, arm_mid, arm_tip], 0.008, 6)
        p.pipe(SEAL, [spindle + Y * 0.026 - Z * 0.016, arm_mid + Y * 0.016, arm_tip + Y * 0.008], 0.0048, 5)
        blade_xs = [0.82, 0.60, 0.38, 0.18, 0.02]
        blade_pts = [
            (
                s * bx,
                1.106 + dy_stag + (0.82 - bx) * 0.070,
                curve(bx, True) + 0.001 + (0.004 if s > 0 else -0.004),
            )
            for bx in blade_xs
        ]
        p.use(rubber).pipe(0x0B0E12, blade_pts, 0.0085, 5)
        for bx in (0.62, 0.38, 0.18):
            by = 1.106 + dy_stag + (0.82 - bx) * 0.070
            bz = curve(bx, True) - 0.005
            p.use(metal).box(0x282C30, (s * bx, by + 0.006, bz), (0.062, 0.011, 0.011))

    p.use(trim).panel(DARK, (0, 2.495, 0.272), 2.09, 0.345, 0.07, 0.042, steps=2)
    display(p, "10 GARE CENTRALE", 2.495, 0.230, True, x_shift=-0.015)


def tail(p):
    p.use(rubber).panel(0x451B14, (0, 0.822, 17.97), 1.98, 0.452, 0.010, 0.044, steps=2)
    p.use(paint).panel(CORAL, (0, 0.822, 17.976), 1.958, 0.432, 0.012, 0.038, steps=2, lip=0.004)
    for i in range(3):
        h = 0.745 + 0.095 * i
        p.use(paint).panel(0x9E3626, (0, h, 17.979), 1.310, 0.056, 0.008, 0.022, steps=2)
        p.use(rubber).panel(0x0B0F13, (0, h, 17.983), 1.288, 0.042, 0.006, 0.018, steps=2)
        p.use(metal).box(0x2A2D30, (0, h + 0.004, 17.986), (1.24, 0.007, 0.003))
    p.use(paint).text(CREAM, "317", (-0.825, 0.840, 17.984), 0.078)
    for s in (-1, 1):
        p.use(rubber).box(DARK, (s * 0.865, 0.653, 17.981), (0.060, 0.052, 0.005))
        p.use(metal).box(RIM, (s * 0.865, 0.653, 17.9835), (0.050, 0.042, 0.004))
        p.use(trim).box(SEAL, (s * 0.865, 0.653, 17.9855), (0.032, 0.026, 0.003))

    p.use(metal).rod(IRON, (-0.78, 0.215, 17.78), (-0.78, 0.210, 17.952), 0.036, 12, 0.034)
    p.use(rubber).rod(DARK, (-0.78, 0.210, 17.946), (-0.78, 0.210, 17.954), 0.029, 10)

    for s in (-1, 1):
        u_tl = s * 1.135
        xt, dst, nxt, nst = sample_contour(u_tl, False)
        n = Vector((nxt, 0.0, -nst)).normalized()
        u = Y.cross(n).normalized()
        c = Vector((xt, 0.945, 18.0 - dst)) - n * 0.010
        p.use(rubber).panel(SEAL, c, 0.132, 0.560, 0.030, 0.056, u, Y, 3, 0.007)
        for i, col in enumerate((RED, 0xF5E0C2, AMBER, 0xD8201E)):
            a = c + n * 0.017 + Y * ((i - 1.5) * 0.126)
            p.use(lens).panel(col, a, 0.104, 0.114, 0.013, 0.022, u, Y, 2, 0.004)
            if i < 3:
                p.use(rubber).panel(DARK, a + Y * 0.063 + n * 0.004, 0.098, 0.007, 0.008, 0, u, Y)
            for k in (-1, 0, 1):
                p.use(lens).panel(
                    0xEF382A if i in (0, 3) else col,
                    a + n * 0.008 + Y * (k * 0.024),
                    0.080,
                    0.006,
                    0.003,
                    0,
                    u,
                    Y,
                )

    p.use(rubber).panel(DARK, (0, 2.665, 17.925), 0.36, 0.036, 0.016, 0.010, steps=2)
    p.use(lens).panel(RED, (0, 2.665, 17.934), 0.32, 0.020, 0.007, 0.006, steps=2)

    p.use(trim).panel(DARK, (0, 2.484, 17.878), 0.56, 0.320, 0.082, 0.036, steps=2)
    display(p, "10", 2.484, 17.922, False)


def display(p, label, y, z, front, x_shift=0.0):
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
    w = 0.019 if front else 0.029
    for i, letter in enumerate(label):
        for j, row in enumerate(font[letter]):
            for k in range(5):
                if row & (16 >> k):
                    x = (6 * i + k - 3 * len(label) + 1) * w * sign + x_shift
                    h = (3 - j) * (0.0235 if i > 1 else 0.031) + y
                    a, b = 0.334 * w * sign, 0.0082 if i > 1 else 0.0102
                    p.quad(
                        0xFF980D, (x - a, h - b, z), (x + a, h - b, z), (x + a, h + b, z), (x - a, h + b, z)
                    )
