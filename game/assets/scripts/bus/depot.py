"""Small neutral test lane for seeing the paint, suspension and glass in context."""

import random
from math import cos, sin, pi
import bpy
from parts import Piece, material
from finishes import Finish


def asphalt(where):
    mat = bpy.data.materials.new("Studio | asphalt")
    f = Finish(mat)
    grit = f.noise(118, 5)
    coarse = f.noise(0.38, 6)
    tile = f.noise(19, 3)
    grit_bias = f.math("MULTIPLY", f.ramp(grit, 0.16, 1.3, levels=(0.28, 0.72)), f.ramp(coarse, 0.44, 0.96))
    f.tint(grit_bias, (0.014, 0.016, 0.018, 1), (0.126, 0.112, 0.099, 1))
    f.socket("Roughness", f.math("ADD", f.ramp(tile, 0.18, 0.39), f.ramp(grit, 0.03, 0.35)))
    f.bump(f.math("ADD", grit, f.ramp(tile, 0, 1.6)), 0.67, 0.008)
    mesh = bpy.data.meshes.new("Tarmac")
    mesh.from_pydata(
        [(-85, -85, -0.0002), (85, -85, -0.0002), (85, 85, -0.0002), (-85, 85, -0.0002)], [], [(0, 1, 2, 3)]
    )
    mesh.materials.append(mat)
    floor = bpy.data.objects.new("Reflection apron", mesh)
    where.objects.link(floor)


def depot(where):
    asphalt(where)
    rand = random.Random(317)
    stone = material("Studio | honey limestone", 0.81)
    f = Finish(stone)
    n = f.noise(8, 5)
    f.tint(
        f.ramp(n, 0, 0.49, levels=(0.31, 0.68)),
        f.nodes.get("Color Attribute").outputs[0],
        (0.273, 0.17, 0.101, 1),
    )
    f.bump(f.noise(53, 5), 0.46, 0.009)
    sash = material("Studio | steel casement", 0.43, 0.41)
    glass = material("Studio | depot windows", 0.143, 0.72)
    glazing = (0x4B5B62, 0x354752, 0x636463, 0x434F56, 0x384849)
    edge = 0xC5AC8A
    frame = 0x444441
    building = Piece("Depot · modelling lights", None, stone, where=where)
    for sign in (-1, 1):
        x = sign * 10.34
        building.use(stone).box(0xBBA283, (x, 3.83, 10), (1.2, 7.66, 88))
        building.box(0x7E7061, (x - sign * 0.52, 0.346, 10), (0.62, 0.694, 88))
        building.box(edge, (x - sign * 0.52, 6.42, 10), (0.75, 0.169, 88))
        building.box(0xA78765, (x - sign * 0.52, 6.562, 10), (0.84, 0.113, 88))
        building.use(sash).box(0x292D31, (x - sign * 0.52, 7.34, 10), (0.81, 1.44, 88))
        building.box(0x474648, (x - sign * 0.52, 6.739, 10), (1.13, 0.185, 88))
        for i in range(-6, 10):
            s = 5.3 * i
            face = x - sign * 0.65
            building.use(stone)
            building.box(0xCAB493, (face, 0.784, s), (0.29, 0.215, 4.55), 0.024)
            for j in range(10):
                building.box(
                    rand.choice((0xB29D7D, 0xCBB592, 0xD5BA91)),
                    (face - sign * 0.06, 0.974 + j * 0.54, s + 2.65),
                    (0.244, 0.525, 0.611),
                    0.016,
                )
            for d in (-1, 1):
                building.box(edge, (face - sign * 0.045, 2.528, s + d * 2.087), (0.201, 3.416, 0.25))
            for j in range(19):
                a, b = (j + 0.014) / 19 * pi, (j + 0.986) / 19 * pi
                building.stack(
                    rand.choice((0xC9AB81, 0xC5AC8A, 0xD0B28B)),
                    [
                        [
                            (face + o, 4.217 + sin(t) * r * 0.77, s + cos(t) * r)
                            for t, r in ((a, 1.967), (a, 2.21), (b, 2.21), (b, 1.967))
                        ]
                        for o in (-0.148, 0.148)
                    ],
                )
            building.use(glass)
            for j in range(8):
                za, zb = s - 1.96 + j * 0.49, s - 1.96 + (j + 1) * 0.49
                for level in range(5):
                    ylo = 0.86 + 0.836 * level

                    def yhi(z):
                        return (
                            ylo + 0.836
                            if level < 4
                            else 4.215 + 1.516 * max(0.0, 1 - ((z - s) / 1.96) ** 2) ** 0.5
                        )

                    building.quad(
                        rand.choice(glazing),
                        (face, ylo, za),
                        (face, yhi(za), za),
                        (face, yhi(zb), zb),
                        (face, ylo, zb),
                    )
            building.use(sash)
            for j in range(-3, 4):
                height = 4.22 + 1.51 * (1 - (j / 4) ** 2) ** 0.5
                building.box(
                    frame,
                    (face - 0.062 * sign, (height + 0.82) / 2, s + 0.49 * j),
                    (0.095, height - 0.82, 0.051),
                )
            for j in range(5):
                building.box(frame, (face - 0.068 * sign, 0.864 + 0.836 * j, s), (0.105, 0.058, 3.98))
            building.box(frame, (face - 0.108 * sign, 2.575, s), (0.137, 3.55, 0.098))
            if i % 2 == 0:
                building.rod(
                    0x594F40,
                    (face - sign * 0.248, 0.18, s + 2.65),
                    (face - sign * 0.248, 6.73, s + 2.65),
                    0.073,
                    10,
                )
            building.use(stone).box(0x8B8174, (sign * 8.15, 0.048, s), (3.1, 0.176, 5.29))
            for j in range(5):
                building.box(
                    rand.choice((0xB4A48B, 0xB3A998, 0xAC9A86)),
                    (sign * 6.51, 0.085, s - 2.12 + j * 1.06),
                    (0.234, 0.15, 1.05),
                    0.012,
                )
    marking = material("Studio | lane paint", 0.84)
    f = Finish(marking)
    f.bump(f.noise(118, 4), 0.84, 0.007)
    f.tint(
        f.ramp(f.noise(17, 5), 0, 1, levels=(0.393, 0.551)), (0.064, 0.046, 0.039, 1), (0.48, 0.39, 0.27, 1)
    )
    building.use(marking)
    for x in (-2.237, 2.102):
        for j in range(-9, 11):
            a = j * 4.85
            building.quad(
                0xE2D6BA,
                (x, 0.0006, a),
                (x, 0.0006, a + 2.49),
                (x + 0.097, 0.0006, a + 2.49),
                (x + 0.097, 0.0006, a),
            )
    building.use(sash)
    for z in [-6.0, 0.15, 15.66, 26.341]:
        for x in (-3.34, 4.277):
            building.box(0x342E2B, (x, 0.0001, z), (0.39, 0.004, 0.58))
            for i in range(-6, 7):
                building.box(0x63554A, (x, 0.002, z + i * 0.037), (0.316, 0.004, 0.018))
    building.finish()
