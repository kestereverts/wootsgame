"""Seated driver for the harvester, with a fitted CC0 adult head and neck."""

from math import cos, sin
from pathlib import Path
from random import Random
from mathutils import Vector
from geometry import Part, cloth, rotation

SKIN, LIP, BEARD, BROW = 0xB67F5E, 0x865246, 0x843514, 0x733018
DENIM, SEAM, SHIRT, CUFF = 0x33404A, 0x98A6A1, 0x375050, 0x58716B


def face(driver):
    rng = Random(53)
    mesh = Path(__file__).resolve().parents[1] / "sources" / "head.mesh"
    crown = {}
    for line in mesh.read_text().splitlines():
        kind, *args = line.split()
        if kind == "f":
            face = [int(i) for i in args]
            driver.faces.append(face)
            continue
        x, y, z = map(float, args)
        side = abs(x)
        chin = y > 6.96 and z > 0.83 - 0.41 * side and y < 7.315 + 0.70 * side and (side > 0.19 or y < 7.36)
        moustache = 7.58 < y < 7.73 and z > 1.53 and side < 0.32
        lip = 7.43 < y < 7.59 and z > 1.53 and side < 0.286
        brow = 8.29 < y < 8.39 and 0.15 < side < 0.53 and z > 1.33
        cheek = 7.74 < y < 8.04 and z > 1.15 and side > 0.23
        paint = (
            LIP
            if lip
            else BEARD
            if chin or moustache
            else BROW
            if brow
            else 0xC17A59
            if cheek
            else 0xBE7354
            if side > 0.75
            else SKIN
        )
        if y < 7:
            x *= 0.74
            z = 0.446 + (z - 0.446) * 0.73
        if chin and not lip:
            y -= 0.023
            z += 0.018
        p = Vector((-0.114 * x, 3.291 + 0.115 * (y - 8.16), -0.47 - 0.114 * z))
        scalp = y > (8.73 - 0.5 * side**2 - 0.88 * max(0, 1.31 - z) + 0.038 * sin(12 * x)) and side < 0.758
        if scalp:
            paint = 0xA94414
        if chin and not lip:
            paint = rng.choice([BEARD, 0x813D1B, 0x963E18, 0x753119])
        index = driver.ring(paint, [p])[0]
        if scalp:
            top = max(0, y - 8.37)
            delta = Vector((-0.009 * x, 0.004 + 0.018 * top, -0.011 * (z - 0.47)))
            crown[index] = p + delta * (0.86 + 0.24 * rng.random())
    hair = {}
    for f in driver.faces[:]:
        if all(i in crown for i in f):
            for i in f:
                if i not in hair:
                    tone = rng.choice([0xBD4C10, 0x873409, 0xC7580F, 0xA93F09])
                    hair[i] = driver.ring(tone, [crown[i]])[0]
            driver.faces.append([hair[i] for i in f])
    for s in (-1, 1):
        cx = s * 0.0364
        driver.ball(0xBCAF97, (cx, 3.292, -0.6205), (0.015, 0.011, 0.014))
        driver.ball(0x3B4943, (cx, 3.292, -0.634), (0.0066, 0.0062, 0.0014), 8)
        driver.ball(0x171C1D, (cx, 3.292, -0.6351), (0.0038, 0.0038, 0.001), 6)
        driver.tube(
            BROW,
            [
                (0.014 * s, 3.309, -0.648),
                (0.035 * s, 3.314, -0.645),
                (0.047 * s, 3.313, -0.642),
                (0.061 * s, 3.307, -0.633),
            ],
            [0.001, 0.0027, 0.002, 0.0006],
            6,
        )
        driver.tube(
            0x91360F,
            [(s * 0.077, 3.335, -0.58), (s * 0.077, 3.309, -0.596), (s * 0.075, 3.266, -0.591)],
            [0.012, 0.008, 0.001],
            6,
        )
    for s in (-1, 1):
        for i in range(14):
            angle = i / 14
            x = s * (0.067 + 0.012 * sin(3.14 * angle))
            z = -0.606 + 0.135 * angle
            driver.tube(
                rng.choice([0xA94411, 0x913808, 0xB44C13]),
                [
                    (x, 3.297 + 0.035 * angle, z),
                    (x * 1.03, 3.35, z + 0.005),
                    (x * 0.81, 3.398, z + 0.021),
                    (x * 0.4, 3.43, z + 0.029),
                ],
                [0.003, 0.012, 0.014, 0.006],
                5,
            )
    for i in range(39):
        u = (i - 19) / 19
        x = 0.066 * u
        y = 3.355 - 0.024 * u * u + 0.012 * rng.random()
        z = -0.642 + 0.047 * u * u
        driver.tube(
            rng.choice([0xCA5012, 0x913109, 0xCA5511, 0xB3460B]),
            [
                (x, y, z),
                (x + 0.012, y + 0.027, z + 0.009),
                (x + 0.018, y + 0.064 - 0.01 * u * u, z + 0.035),
                (x + 0.014, y + 0.086 - 0.014 * u * u, z + 0.08),
                (x - 0.007, y + 0.077, z + 0.114),
            ],
            [0.0004, 0.007, 0.012, 0.014, 0.004],
            5,
        )

    # Thin metal frames sit just clear of the brows and bridge.
    for s in (-1, 1):
        cx = s * 0.037
        tilt = rotation(-0.19 * s, "Y")
        for colour, radius, depth in [(0x392419, 0.028, -0.655), (0x152129, 0.0258, -0.6581)]:
            rings = []
            for dz in (0.0015, -0.0015):
                ring = []
                for j in range(18):
                    angle = -j * 6.28318530718 / 18
                    u, v = cos(angle), sin(angle)
                    pt = Vector(
                        (
                            u * radius * (1 + v * 0.084),
                            v * radius * 0.718 + 0.0037 * u * s,
                            dz + 0.004 * u * u,
                        )
                    )
                    ring.append(Vector((cx, 3.291, depth)) + tilt @ pt)
                rings.append(ring)
            driver.stack(colour, rings)
        driver.rod(0x553821, (s * 0.065, 3.301, -0.65), (s * 0.08, 3.303, -0.551), 0.0019, 6)
    driver.rod(0x674A35, (-0.012, 3.299, -0.66), (0.012, 3.299, -0.66), 0.002, 6)


def hand(d, s):
    d.form(
        SKIN,
        [
            (s * 0.278, 2.553, -1.056, 0.022, 0.037),
            (s * 0.28, 2.587, -1.075, 0.034, 0.052),
            (s * 0.279, 2.624, -1.088, 0.032, 0.053),
            (s * 0.272, 2.645, -1.091, 0.02, 0.034),
        ],
        10,
    )
    for i in range(4):
        y = 2.565 + 0.021 * i
        z = -1.108 - 0.006 * i
        d.tube(
            0xDA986F,
            [
                (s * 0.298, y, z + 0.035),
                (s * 0.288, y, z - 0.015),
                (s * 0.266, y, z - 0.021),
                (s * 0.254, y, z + 0.003),
            ],
            [0.012, 0.011, 0.01, 0.0076],
            6,
        )
    d.tube(
        0xDB9F7D,
        [(s * 0.279, 2.616, -1.053), (s * 0.25, 2.635, -1.078), (s * 0.251, 2.639, -1.109)],
        [0.017, 0.015, 0.01],
        7,
    )


def driver():
    d = Part("Driver", surface=cloth)
    head = Part("Driver head", (0, 3.147, -0.521), cloth, d)
    face(head)
    head.finish()
    head.obj.location.z -= 0.023
    d.form(
        SKIN,
        [(0, 3, -0.438, 0.075, 0.075), (0, 3.083, -0.475, 0.073, 0.073), (0, 3.178, -0.515, 0.062, 0.061)],
    )
    d.form(
        SHIRT,
        [
            (0, 2.487, -0.399, 0.196, 0.146),
            (0, 2.525, -0.394, 0.214, 0.149),
            (0, 2.579, -0.397, 0.198, 0.142),
            (0, 2.59, -0.399, 0.21, 0.157),
            (0, 2.638, -0.407, 0.208, 0.139),
            (0, 2.648, -0.409, 0.201, 0.147),
            (0, 2.656, -0.412, 0.212, 0.152),
            (0, 2.69, -0.411, 0.195, 0.145),
            (0, 2.788, -0.42, 0.208, 0.153),
            (0, 2.911, -0.441, 0.232, 0.153),
            (0, 3.004, -0.449, 0.246, 0.123),
            (0, 3.039, -0.457, 0.197, 0.108),
            (0, 3.078, -0.461, 0.089, 0.085),
        ],
        24,
    )
    d.form(
        0xB7B6AC,
        [
            (0, 2.917, -0.542, 0.021, 0.051),
            (0, 3, -0.517, 0.058, 0.07),
            (0, 3.074, -0.476, 0.094, 0.093),
            (0, 3.086, -0.474, 0.096, 0.091),
        ],
    )
    d.tube(0x273D39, [(0, 2.52, -0.547), (0, 2.648, -0.56), (0, 2.912, -0.597)], [0.014, 0.012, 0.013], 7)
    for j in range(4):
        z = -0.566 - 0.011 * j
        d.rod(0xCCBA98, (0, 2.572 + j * 0.102, z), (0, 2.572 + j * 0.102, z - 0.006), 0.008, 8)
    for s in (-1, 1):
        d.rod(0x697975, (s * 0.113, 2.921, -0.587), (s * 0.113, 2.921, -0.57), 0.009, 8)
        d.rod(SEAM, (s * 0.069, 2.992, -0.582), (s * 0.117, 3.065, -0.562), 0.0021, 5)
    d.form(0x362A23, [(0, 2.47, -0.397, 0.203, 0.146), (0, 2.525, -0.397, 0.215, 0.154)])
    d.box(0x988976, (0, 2.502, -0.55), (0.072, 0.048, 0.018), 0.006)
    for s in (-1, 1):
        d.tube(
            CUFF,
            [(s * 0.047, 3.105, -0.54), (s * 0.098, 3.063, -0.548), (s * 0.103, 2.985, -0.585)],
            [0.028, 0.039, 0.005],
            6,
        )
        d.box(0x405A56, (s * 0.117, 2.855, -0.564), (0.126, 0.127, 0.013), rot=rotation(-0.34 * s, "Y"))
        d.box(CUFF, (s * 0.116, 2.907, -0.574), (0.134, 0.028, 0.012), rot=rotation(-0.34 * s, "Y"))
        shoulder = Vector((s * 0.194, 2.96, -0.463))
        elbow = Vector((s * 0.316, 2.697, -0.73))
        wrist = Vector((s * 0.285, 2.606, -1.054))
        d.tube(
            SHIRT,
            [
                shoulder,
                shoulder.lerp(elbow, 0.1),
                shoulder.lerp(elbow, 0.24),
                shoulder.lerp(elbow, 0.54),
                shoulder.lerp(elbow, 0.68),
                shoulder.lerp(elbow, 0.73),
                shoulder.lerp(elbow, 0.79),
                elbow,
                elbow.lerp(wrist, 0.14),
            ],
            [0.084, 0.096, 0.092, 0.078, 0.073, 0.08, 0.072, 0.077, 0.071],
            14,
        )
        d.tube(
            CUFF,
            [elbow.lerp(wrist, k) for k in (0.08, 0.11, 0.21, 0.23, 0.27)],
            [0.076, 0.082, 0.075, 0.078, 0.071],
            12,
        )
        d.tube(
            SKIN,
            [elbow.lerp(wrist, 0.24), elbow.lerp(wrist, 0.43), elbow.lerp(wrist, 0.83), wrist],
            [0.062, 0.056, 0.038, 0.033],
            12,
        )
        if s < 0:
            d.tube(0x292D30, [elbow.lerp(wrist, 0.81), elbow.lerp(wrist, 0.91)], [0.042, 0.04], 12)
            d.box(0x7E827B, (-0.29, 2.658, -1.009), (0.049, 0.016, 0.045), 0.006)
        hand(d, s)
        d.tube(
            DENIM,
            [
                (s * 0.107, 2.449, -0.31),
                (s * 0.116, 2.493, -0.45),
                (s * 0.142, 2.512, -0.643),
                (s * 0.17, 2.482, -0.848),
                (s * 0.17, 2.472, -0.892),
                (s * 0.17, 2.43, -0.918),
            ],
            [0.111, 0.113, 0.108, 0.089, 0.093, 0.076],
            12,
        )
        d.form(
            DENIM,
            [
                (s * 0.174, 2.04, -1.073, 0.089, 0.084),
                (s * 0.173, 2.11, -1.058, 0.096, 0.099),
                (s * 0.175, 2.136, -1.044, 0.081, 0.09),
                (s * 0.174, 2.294, -0.965, 0.083, 0.101),
                (s * 0.17, 2.439, -0.899, 0.087, 0.098),
                (s * 0.17, 2.501, -0.869, 0.083, 0.081),
            ],
            12,
        )
        d.box(0x4C3928, (s * 0.174, 2.068, -1.118), (0.166, 0.128, 0.281), 0.047)
        d.box(0x201A18, (s * 0.174, 2.012, -1.118), (0.171, 0.039, 0.293), 0.018)
    d.finish()
