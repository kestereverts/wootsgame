"""Generate the editable vehicles in a factory Blender session."""

from math import cos, sin, tau
from pathlib import Path
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from geometry import (
    Part,
    rotation,
    X,
    Y,
    Z,
    STEEL,
    IRON,
    GOLD,
    BLACK,
    RED,
    TYRE,
    LAMP,
    WINDOW,
    YELLOW,
    glass,
    rubber,
    cereal,
    shade_cavities,
)
from driver import driver
from machinery import agricultural_tyre, auger, fittings, hopper, rear_shell


def wheel(part, x, y, z, width):
    side = 1 if x > 0 else -1
    radius = y
    rim = STEEL
    c = Vector((x, y, z))

    def disc(col, lo, hi, r, tip=None, n=28):
        part.rod(
            col,
            c + X * (lo * width * side),
            c + X * (hi * width * side),
            radius * r,
            n,
            radius * tip if tip else None,
        )

    disc(TYRE, -0.48, 0.48, 0.99)
    disc(0x232327, 0.48, 0.53, 0.99, 0.75)
    disc(TYRE, 0.53, 0.54, 0.69)
    disc(rim, 0.54, 0.552, 0.55)
    disc(IRON, 0.552, 0.56, 0.47)
    disc(rim, 0.56, 0.575, 0.39)
    disc(BLACK, 0.575, 0.64, 0.2, 0.16, 16)
    for i in range(8):
        a = i * tau / 8
        pos = c + Vector((side * 0.583 * width, radius * 0.285 * cos(a), radius * 0.285 * sin(a)))
        part.rod(IRON, pos, pos + side * 0.025 * X, 0.018, 6)


def cab(body):
    body.box(IRON, (0, 1.86, -0.65), (2.68, 0.25, 2.12), 0.09)
    body.box(YELLOW, (0, 3.96, -0.8), (2.94, 0.22, 2.54), 0.095)
    body.box(BLACK, (0, 3.83, -0.83), (2.83, 0.105, 2.39), 0.045)
    body.box(BLACK, (0, 2.8, 0.26), (2.43, 1.97, 0.175))
    panes = Part("Glazing", surface=glass)
    panes.box(WINDOW, (0, 2.91, -1.72), (2.49, 1.87, 0.018), rot=rotation(-0.184, "X"))
    for s in (-1, 1):
        for z in (-1.54, 0.18):
            body.rod(BLACK, (s * 1.25, 1.98, z), (s * 1.25, 3.85, z - (0.35 if z < 0 else 0)), 0.062)
        panes.box(WINDOW, (s * 1.248, 2.91, -0.7), (0.02, 1.84, 1.8))
        body.rod(IRON, (s * 1.25, 3.64, -1.51), (s * 2.05, 3.61, -1.55), 0.034)
        body.rod(IRON, (s * 2.05, 3.61, -1.55), (s * 2.05, 3.15, -1.55), 0.034)
        body.box(BLACK, (s * 2.05, 3.23, -1.55), (0.36, 0.558, 0.126), 0.056)
        body.box(WINDOW, (s * 2.05, 3.23, -1.48), (0.29, 0.48, 0.016))
        for x in (0.45, 0.75, 1.05):
            body.box(LAMP, (s * x, 3.83, -2.046), (0.19, 0.092, 0.058), 0.02)
        body.rod(IRON, (s * 1.16, 4.02, 0.04), (s * 1.16, 4.16, 0.04), 0.092)
        body.rod(0xFC7612, (s * 1.16, 4.16, 0.04), (s * 1.16, 4.33, 0.04), 0.105, 16, 0.082)
    for s in (-1, 1):
        for y in (2.064, 3.705):
            body.box(0x23252A, (s * 1.221, y, -0.68), (0.07, 0.067, 1.77))
            body.rod(STEEL, (s * 1.219, y, -1.561), (s * 1.219, y, -1.531), 0.025, 8)
        body.rod(0x24292B, (s * 1.24, 2.042, -1.449), (s * 1.24, 3.791, -1.763), 0.022)
        body.box(IRON, (s * 1.194, 2.884, -1.523), (0.092, 0.386, 0.088), 0.031)
        body.rod(0x3B4043, (s * 1.207, 2.833, -1.446), (s * 1.207, 3.065, -1.482), 0.019, 8)
        body.box(0x24272B, (s * 1.09, 2.161, -0.63), (0.169, 0.281, 1.469), 0.051)
        for i in range(4):
            body.box(IRON, (s * 1.022, 2.295, -0.413 - i * 0.166), (0.083, 0.022, 0.111))
            body.box(0xB4A98B, (s * 1.015, 2.313, -0.405 - i * 0.166), (0.069, 0.016, 0.051))
        body.rod(0x2B3131, (s * 1.26, 2.551, -0.929), (s * 1.369, 2.551, -0.929), 0.022)
        body.rod(0x2B3131, (s * 1.369, 2.551, -0.929), (s * 1.369, 2.734, -0.929), 0.021)
    body.box(0x22272B, (0, 2.026, -1.506), (2.493, 0.114, 0.28), 0.046)
    body.rod(0x141619, (-1.183, 2.048, -1.558), (-0.855, 2.182, -1.589), 0.018, 8)
    body.rod(0x202123, (-0.862, 2.187, -1.587), (0.539, 2.111, -1.57), 0.013, 6)
    body.rod(0x252A2D, (0, 2.132, -1.218), (-0.315, 2.34, -1.09), 0.02)
    body.box(0x2E2F31, (-0.339, 2.35, -1.076), (0.154, 0.065, 0.064), 0.029)
    body.box(0x8B816D, (-0.335, 2.355, -1.039), (0.052, 0.031, 0.009))
    body.rod(IRON, (0, 2.312, -1.248), (0, 2.545, -1.104), 0.124, 12, 0.09)
    body.box(BLACK, (0, 2.148, -1.293), (0.37, 0.236, 0.297), 0.078)
    body.box(0x353B39, (-0.811, 2.284, -1.27), (0.452, 0.345, 0.33), 0.047)
    body.box(0x1B201F, (-0.811, 2.463, -1.274), (0.387, 0.021, 0.243))
    for j in range(5):
        body.box(0x636862, (-0.969 + j * 0.073, 2.487, -1.318), (0.052, 0.055, 0.094), 0.012)
        body.box(0xC8862F if j < 2 else 0xC1B58E, (-0.969 + j * 0.073, 2.518, -1.301), (0.022, 0.007, 0.022))
    body.rod(IRON, (-0.817, 2.466, -1.196), (-0.739, 2.711, -1.174), 0.021, 12)
    body.box(BLACK, (-0.739, 2.733, -1.174), (0.109, 0.13, 0.087), 0.038)
    body.box(0xF08C32, (-0.739, 2.742, -1.126), (0.072, 0.037, 0.018), 0.007)
    panes.finish()
    body.box(IRON, (0, 2.32, -0.38), (0.73, 0.19, 0.64), 0.08)
    body.box(BLACK, (0, 2.64, -0.11), (0.68, 0.9, 0.18), 0.085)
    body.rod(BLACK, (0, 2, -1.29), (0, 2.58, -1.09), 0.088)
    body.rod(IRON, (0.59, 1.94, -1.28), (0.59, 2.691, -1.343), 0.043)
    steering = Part("Steering", (0, 2.58, -1.09), rubber)
    for i in range(24):

        def spoke(j):
            a = j * tau / 24
            return steering.pivot + Vector((cos(a) * 0.287, 0.10 * sin(a), -0.266 * sin(a)))

        steering.rod(BLACK, spoke(i), spoke(i + 1), 0.023, 6)
        if i % 8 == 0:
            steering.rod(IRON, steering.pivot, spoke(i), 0.017, 6)
    axis = Vector((0, 0.266, 0.1)).normalized()
    steering.rod(IRON, steering.pivot - 0.056 * axis, steering.pivot + 0.027 * axis, 0.071, 20)
    steering.rod(BLACK, steering.pivot + 0.026 * axis, steering.pivot + 0.039 * axis, 0.06, 20)
    steering.rod(0xAA7D2D, steering.pivot + 0.034 * axis, steering.pivot + 0.043 * axis, 0.025, 12)
    steering.rod(IRON, spoke(8), spoke(8) + axis * 0.068, 0.017, 10)
    steering.ball(0x282925, spoke(8) + axis * 0.078, (0.038, 0.036, 0.038))
    steering.finish()
    driver()


def implement():
    header = Part("Header", surface=rubber)
    feeder = Part("Feeder", (0, 1.33, -0.941), rubber)
    feeder.box(IRON, (0, 0.875, -1.86), (1.66, 0.52, 2.45), 0.15, rotation(-0.35, "X"))
    header.box(BLACK, (0, 0.33, -3.27), (10, 0.145, 1.36), 0.058)
    header.box(GOLD, (0, 0.76, -2.662), (10, 1.05, 0.113), 0.049)
    header.box(YELLOW, (0, 1.24, -2.656), (10, 0.089, 0.151))
    header.rod(IRON, (-4.94, 0.64, -3.05), (4.94, 0.64, -3.05), 0.237, 18)
    for i in range(-48, 49):
        x = i * 0.1
        header.rod(STEEL, (x, 0.31, -3.814), (x, 0.286, -4.01), 0.046, 4, 0.005)
        a = i * 0.7
        header.rod(
            BLACK,
            (x, 0.64 + 0.21 * cos(a), -3.05 + 0.21 * sin(a)),
            (x + 0.099, 0.64 + 0.21 * cos(a + 0.7), -3.05 + 0.21 * sin(a + 0.7)),
            0.09,
            5,
        )
    for s in (-1, 1):
        header.box(YELLOW, (s * 4.93, 0.638, -3.29), (0.18, 0.821, 1.57), 0.068, rotation(-0.24, "X"))
        header.rod(GOLD, (s * 4.93, 0.517, -3.782), (s * 4.93, 0.267, -4.38), 0.136, 8, 0.024)
        header.box(RED, (s * 4.95, 0.871, -3.91), (0.118, 0.097, 0.106))
        for x in (1.7, 4.887):
            header.rod(IRON, (s * x, 1.21, -2.64), (s * x, 1.028, -3.73), 0.063, 6)
    for s in (-1, 1):
        for a in range(12):
            x = s * (0.25 + a * 0.406)
            header.rod(STEEL, (x, 1.162, -2.564), (x, 1.162, -2.598), 0.023, 6)
            header.box(0x7B521C, (x, 0.726, -2.58), (0.035, 0.766, 0.046))
        feeder.rod(0x665848, (s * 0.731, 1.33, -0.941), (s * 1.168, 0.582, -2.55), 0.074, 8)
        feeder.rod(STEEL, (s * 0.819, 1.186, -1.221), (s * 1.169, 0.582, -2.561), 0.059, 8)
        feeder.tube(
            BLACK,
            [
                (s * 0.745, 1.447, -0.815),
                (s * 0.917, 1.389, -1.456),
                (s * 0.923, 1.098, -2.297),
                (s * 1.58, 0.673, -2.56),
            ],
            [0.032] * 4,
            7,
        )
    feeder.finish()
    header.finish()
    reel = Part("Reel", (0, 1.027, -3.73), rubber, header)
    reel.rod(BLACK, (-4.91, 1.027, -3.73), (4.91, 1.027, -3.73), 0.104, 12)
    for i in range(6):
        a = i * tau / 6
        arm = Y * cos(a) + Z * sin(a)
        pos = reel.pivot + arm * 0.606
        reel.rod(IRON, pos - X * 4.81, pos + X * 4.81, 0.033, 6)
        for x in (-4.78, -3.2, -1.6, 0, 1.6, 3.2, 4.78):
            rim = pos + X * x
            reel.rod(BLACK, reel.pivot + X * x, rim, 0.039, 5)
            reel.rod(
                BLACK,
                rim,
                reel.pivot + X * x + 0.606 * (Y * cos(a + tau / 6) + Z * sin(a + tau / 6)),
                0.022,
                5,
            )
        for j in range(-31, 32):
            start = pos + X * (j * 0.15)
            reel.rod(IRON, start, start + arm * 0.144, 0.009, 3)
    reel.finish()


def combine():
    body = Part("Body")
    body.box(BLACK, (0, 1.262, 1.645), (2.12, 0.75, 5.46), 0.21)
    body.box(GOLD, (0, 1.83, 2.946), (2.56, 1.019, 4.723), 0.216)
    rear_shell()
    hopper()
    fittings()
    cab(body)
    body.finish()
    auger()
    for s, suffix in ((-1, "Left"), (1, "Right")):
        for name, x, y, z, width in (("Front", 1.51, 1.043, 0, 0.939), ("Rear", 1.465, 0.838, 3.57, 0.868)):
            tyre = Part(name + suffix, (s * x, y, z), rubber)
            agricultural_tyre(tyre, s * x, y, z, width)
            tyre.finish()
    implement()


def axles(name, positions, offset, radius, width):
    for i, z in enumerate(positions):
        axle = Part(f"{name} axle {i + 1}", (0, radius, z))
        for side in (-1, 1):
            wheel(axle, side * offset, radius, z, width)
        axle.finish()


def truck():
    red, cream = 0xC34B25, 0xF4DEC0
    tractor = Part("Tractor")
    tractor.box(BLACK, (0, 0.844, -4.661), (2.169, 0.478, 5.31), 0.112)
    tractor.box(red, (0, 2.29, -6.241), (2.504, 2.921, 2.716), 0.231)
    tractor.box(red, (0, 3.91, -6.079), (2.39, 0.468, 2.374), 0.197)
    tractor.box(WINDOW, (0, 2.837, -7.589), (2.243, 0.984, 0.064), 0.031)
    tractor.box(IRON, (0, 1.536, -7.605), (1.765, 1.352, 0.089), 0.039)
    for i in range(8):
        tractor.box(BLACK, (0, 1.109 + 0.141 * i, -7.659), (1.57, 0.086, 0.09))
    tractor.box(cream, (0, 0.714, -7.637), (2.45, 0.405, 0.194), 0.081)
    for s in (-1, 1):
        tractor.box(cream, (s * 1.256, 2.144, -6.228), (0.041, 0.174, 2.29))
        tractor.box(IRON, (s * 1.399, 2.759, -7.21), (0.229, 0.728, 0.246), 0.057)
        tractor.box(LAMP, (s * 1.014, 0.744, -7.739), (0.319, 0.172, 0.016))
        tractor.box(STEEL, (s * 1.003, 0.766, -4.469), (0.473, 0.862, 0.846), 0.1)
        tractor.box(0x1C2729, (s * 1.263, 2.822, -6.605), (0.041, 1.086, 1.607))
        tractor.box(0x294351, (s * 1.287, 2.818, -6.605), (0.017, 0.954, 1.499))
        tractor.box(BLACK, (s * 1.301, 2.865, -6.962), (0.015, 0.953, 0.044))
        tractor.box(0x511F17, (s * 1.264, 1.77, -5.799), (0.02, 1.084, 0.019))
        tractor.box(0x262728, (s * 1.29, 1.989, -5.942), (0.046, 0.089, 0.261), 0.018)
        tractor.box(0xABA9AB, (s * 1.318, 1.995, -5.918), (0.019, 0.032, 0.157))
        tractor.box(0x232225, (s * 1.262, 1.846, -7.244), (0.038, 0.389, 0.286), 0.017)
        for j in range(5):
            tractor.box(0x777367, (s * 1.287, 1.711 + 0.066 * j, -7.245), (0.018, 0.014, 0.235))
        for y in (2.502, 3.128):
            tractor.rod(BLACK, (s * 1.218, y, -7.143), (s * 1.424, y, -7.142), 0.034)
        tractor.box(0x7E311B, (s * 1.263, 3.587, -6.357), (0.067, 0.093, 1.968))
        tractor.box(0x392821, (s * 1.205, 1.201, -6.452), (0.174, 0.157, 1.553), 0.068)
        for y in (0.525, 0.808, 1.082):
            tractor.box(0x545353, (s * 1.237, y, -5.451), (0.212, 0.093, 0.438), 0.036)
            tractor.box(STEEL, (s * 1.252, y + 0.043, -5.451), (0.167, 0.024, 0.396))
        for z in (-4.741, -4.21):
            tractor.box(0x323234, (s * 1.035, 0.736, z), (0.46, 0.961, 0.085), 0.036)
        tractor.box(0xFFB63F, (s * 1.273, 1.369, -7.267), (0.049, 0.067, 0.25))
        tractor.rod(IRON, (s * 1.091, 1.224, -5.11), (s * 1.091, 3.503, -5.11), 0.089, 12)
        tractor.rod(STEEL, (s * 1.091, 3.1, -5.11), (s * 1.091, 3.671, -5.11), 0.105, 12)
        tractor.rod(BLACK, (s * 1.091, 3.669, -5.11), (s * 1.091, 3.684, -5.11), 0.087, 12)
        for j in range(3):
            tractor.box(0xFFDE91, (s * (0.375 + j * 0.298), 3.676, -7.551), (0.093, 0.066, 0.059), 0.017)
        tractor.rod(BLACK, (s * 0.97, 2.341, -7.637), (s * 0.307, 2.457, -7.632), 0.017)
    tractor.box(BLACK, (0, 3.39, -7.664), (2.414, 0.175, 0.332), 0.049)
    tractor.box(STEEL, (0, 3.396, -7.829), (2.29, 0.032, 0.03))
    tractor.box(0x35312D, (0, 4.117, -6.31), (1.293, 0.145, 1.318), 0.06)
    tractor.box(cream, (0, 4.188, -6.31), (1.199, 0.045, 1.151))
    for j in range(6):
        tractor.box(IRON, (0, 4.215, -6.737 + 0.17 * j), (1.065, 0.024, 0.067))
    tractor.finish()
    trailer = Part("Trailer")
    trailer.box(IRON, (0, 0.951, 0), (2.482, 0.339, 8.717), 0.083)
    trailer.box(0x755139, (0, 1.148, 0), (2.459, 0.099, 8.681))
    for s in (-1, 1):
        trailer.box(red, (s * 1.222, 2.06, 0), (0.091, 1.864, 8.823))
        trailer.box(cream, (s * 1.229, 2.963, 0), (0.144, 0.123, 8.904))
        trailer.box(cream, (s * 1.267, 1.737, 0), (0.027, 0.178, 8.842))
        for i in range(-6, 7):
            trailer.box(0xA1371E, (s * 1.286, 2.042, i * 0.722), (0.076, 1.811, 0.074))
            trailer.box(0xFFC845, (s * 1.321, 1.066, i * 0.722), (0.023, 0.074, 0.186))
        trailer.box(red, (0, 2.044, s * 4.362), (2.531, 1.848, 0.11))
        trailer.box(cream, (0, 2.959, s * 4.362), (2.584, 0.129, 0.146))
        trailer.box(RED, (s * 0.895, 0.782, 4.436), (0.422, 0.211, 0.126))
        trailer.box(BLACK, (s * 1.155, 0.633, 4.212), (0.361, 0.627, 0.072))
        trailer.box(0x292827, (s * 1.15, 0.815, 4.365), (0.446, 0.276, 0.218))
        trailer.box(0xFD7314, (s * 1.061, 0.786, 4.511), (0.081, 0.187, 0.041))
        trailer.box(LAMP, (s * 0.735, 0.786, 4.511), (0.076, 0.171, 0.041))
        for j in range(5):
            trailer.box(0x923621, (s * 1.045, 1.301 + 0.382 * j, 4.439), (0.099, 0.086, 0.084))
        for j in range(3):
            trailer.rod(
                0xB9AA87, (s * 1.18, 1.39 + 0.686 * j, 4.473), (s * 1.18, 1.59 + 0.686 * j, 4.473), 0.045
            )
        trailer.box(0x6F2919, (s * 1.158, 2.051, 4.441), (0.102, 1.81, 0.049))
        trailer.rod(0xCC591E, (s * 0.522, 1.162, 4.449), (s * 0.522, 2.904, 4.449), 0.031)
        trailer.box(IRON, (s * 0.524, 1.795, 4.512), (0.313, 0.051, 0.056))
        for y in (0.469, 0.706):
            trailer.box(0xACA48F, (s * 1.229, y, -0.568), (0.086, 0.113, 2.735))
        for j in range(-5, 6):
            trailer.box(0xA83917, (s * 1.136, 1.989, j * 0.743), (0.087, 1.67, 0.055))
            trailer.box(0xD58845, (s * 1.297, 2.916, j * 0.761), (0.035, 0.036, 0.66))
        trailer.box(0x3E4042, (s * 1.179, 1.06, 2.595), (0.354, 0.076, 3.493))
    trailer.box(IRON, (0, 0.501, 4.426), (2.466, 0.171, 0.123), 0.038)
    trailer.box(GOLD, (0, 0.734, 4.393), (0.552, 0.139, 0.04))
    trailer.box(cream, (0, 1.451, 4.426), (2.327, 0.071, 0.036))
    trailer.rod(0x4A514A, (1.247, 3.114, -4.333), (1.247, 3.114, 4.319), 0.103, 16)
    for x in (-0.641, -0.242):
        trailer.rod(0x918E7E, (x, 1.252, -4.499), (x, 3.133, -4.499), 0.031, 8)
    for i in range(8):
        trailer.rod(STEEL, (-0.641, 1.256 + i * 0.255, -4.495), (-0.242, 1.256 + i * 0.255, -4.495), 0.022, 7)
    trailer.finish()
    axles("Tractor", (-6.274, -3.593, -2.342), 1.032, 0.516, 0.37)
    axles("Trailer", (1.419, 2.58, 3.741), 1.041, 0.506, 0.371)
    grain = Part("Load", (0, 1.14, 0), cereal)
    grain.box(0xD29C3D, (0, 1.841, 0), (2.353, 1.4, 8.617))
    for i in range(-2, 3):
        grain.ball(0xE2B653, (0, 2.416, i * 1.58), (1.17, 0.42, 1.064))
    grain.finish()


name, target = sys.argv[-2:]
{"combine": combine, "truck": truck}[name]()
shade_cavities()
bpy.ops.wm.save_as_mainfile(filepath=target, compress=True)
