"""Single-sided final drive. Game-space dimensions, +X on the open side."""

from math import acos, atan2, cos, hypot, sin, tau

from fabrication import (
    ALLOY, ANOD_BLUE, BRONZE, CARBON_DEEP, CHROME, GOLD_RIM, GOLD_SHOCK, INK, RED,
    REAR, SLATE, TI_DARK, TI_LIGHT, Panel, Vector, X, Y, carbon, chain, group, metal,
)

PIVOT = Vector((0, 0.443, -0.551))
EYE = Vector((-0.085, 0.419, -0.361))
MOUNT = Vector((-0.085, 0.734, -0.462))
PLANE = -0.157
PITCH = 0.015875
REAR_PITCH = 42 * PITCH / tau
FRONT_PITCH = 16 * PITCH / tau


def final_drive(wheel):
    hub = Vector(REAR)
    # The disc and carrier sit inboard. The open face has a hollow centre lock and clip.
    wheel.lathe(TI_LIGHT, hub, [(0.044, 0.043), (0.057, 0.051), (0.064, 0.049),
                                (0.065, 0.031), (0.059, 0.022)], 24, False)
    wheel.lathe(GOLD_RIM, hub, [(0.066, 0.034), (0.081, 0.034), (0.086, 0.029),
                               (0.086, 0.021), (0.066, 0.021)], 12, False)
    wheel.rod(INK, (0.068, 0.318, 0), (0.074, 0.318, 0), 0.021, 16)
    wheel.pipe(CHROME, [(0.087, 0.341, -0.012), (0.088, 0.339, 0.013), (0.088, 0.318, 0.022),
                        (0.088, 0.298, 0.011), (0.088, 0.296, -0.011), (0.087, 0.315, -0.021),
                        (0.088, 0.341, -0.012), (0.088, 0.348, -0.019)], 0.0016, 5)
    sprocket = hub + X * PLANE
    wheel.lathe(SLATE, sprocket, [(0.015, 0.026), (-0.020, 0.026), (-0.020, 0.040),
                                  (-0.014, 0.046), (0.013, 0.047)], 24)
    wheel.lathe(TI_LIGHT, sprocket, [(-0.031, 0.016), (-0.031, 0.027),
                                     (-0.029, 0.030), (-0.020, 0.030)], 12, False)
    wheel.rod(INK, (-0.186, 0.318, 0), (-0.178, 0.318, 0), 0.018, 12)
    rings = []
    for dx, r in [(-0.004, 0.081), (-0.004, REAR_PITCH), (0.004, REAR_PITCH), (0.004, 0.081)]:
        row = []
        for i in range(84):
            a = i * tau / 84
            radius = r - (0.008 if r == REAR_PITCH and i % 2 == 0 else 0)
            row.append(sprocket + Vector((dx, radius * cos(a), radius * sin(a))))
        rings.append(wheel.ring(ALLOY, row))
    for a, b in zip(rings, rings[1:] + rings[:1]):
        wheel.join(a, b)
    for i in range(6):
        a = i * tau / 6
        radial = Vector((0, cos(a), sin(a)))
        span = X.cross(radial)
        wheel.stack(TI_DARK, [
            [sprocket + radial * r + span * (w * s) + X * offset
             for s, offset in [(-1, -0.009), (1, -0.009), (1, 0.004), (-1, 0.004)]]
            for r, w in [(0.035, 0.018), (0.059, 0.014), (0.086, 0.008)]
        ])
        cushion = sprocket + radial * 0.061
        wheel.rod(INK, cushion - X * 0.007, cushion - X * 0.014, 0.012, 10)
        wheel.fastener(cushion - X * 0.014, -X, 0.009, 0.005)


def rollers(arm):
    # The two straight runs share external tangents with the rear and countershaft sprockets.
    span = hypot(PIVOT.y - REAR[1], PIVOT.z)
    angle = atan2(PIVOT.z, PIVOT.y - REAR[1])
    spread = acos((REAR_PITCH - FRONT_PITCH) / span)
    start, end = angle + spread, angle - spread + tau
    stations = [(PIVOT, FRONT_PITCH, start)]
    stations.extend((Vector(REAR), REAR_PITCH, start + (end - start) * i / 24) for i in range(25))
    stations.append((PIVOT, FRONT_PITCH, end))
    arm.use(chain)
    for x, w, h, color in [(0, 0.006, 0.004, SLATE), (-0.007, 0.0018, 0.0065, GOLD_RIM),
                            (0.007, 0.0018, 0.0065, GOLD_RIM)]:
        rails = []
        for p, r, a in stations:
            radial = Vector((0, cos(a), sin(a)))
            rails.append([p + X * (PLANE + x + dx) + radial * (r + dy)
                          for dx, dy in [(-w, -h), (w, -h), (w, h), (-w, h)]])
        arm.stack(color, rails)
    arm.use(metal)
    arm.rod(TI_DARK, (PLANE - 0.006, PIVOT.y, PIVOT.z), (PLANE + 0.008, PIVOT.y, PIVOT.z),
            FRONT_PITCH, 16)
    arm.use(carbon)
    arm.blade(CARBON_DEEP, -1, [
        (0.169, 0.471, -0.342), (0.169, 0.496, -0.359), (0.169, 0.460, -0.080),
        (0.169, 0.435, -0.014), (0.169, 0.436, -0.040),
    ], 0.022)
    arm.blade(CARBON_DEEP, -1, [
        (0.17, 0.211, -0.073), (0.17, 0.234, -0.167), (0.17, 0.260, -0.164),
        (0.17, 0.230, -0.082),
    ], 0.023)
    arm.use(metal)
    arm.fastener((-0.169, 0.450, -0.076), -X, 0.005)
    arm.fastener((-0.169, 0.479, -0.301), -X, 0.005)


def suspension(body, arm):
    group("Shock eye", arm, EYE, "07 · Monoshock")
    axis = MOUNT - EYE
    length = axis.length
    unit = Panel("Monoshock", body, metal, MOUNT)
    unit.obj.rotation_euler.x = atan2(axis.z, axis.y)
    upper = MOUNT - Y * 0.063
    lower = MOUNT - Y * length
    spring = Panel("Shock spring", unit, metal, upper)
    plunger = Panel("Shock rod", unit, metal, lower)
    unit.rod(TI_DARK, MOUNT - X * 0.032, MOUNT + X * 0.032, 0.021, 12)
    unit.fastener(MOUNT - X * 0.032, -X, 0.012, 0.005)
    unit.tube(TI_LIGHT, [MOUNT - Y * t for t in (0.012, 0.032, 0.162, 0.171)],
              [0.019, 0.030, 0.030, 0.026], 16)
    for depth, radius, color in [(0.035, 0.047, GOLD_SHOCK), (0.047, 0.047, RED), (0.058, 0.053, TI_LIGHT)]:
        unit.rod(color, MOUNT - Y * (depth - 0.004), MOUNT - Y * (depth + 0.005), radius, 16)
    reservoir = MOUNT + X * 0.064
    unit.rod(BRONZE, MOUNT - Y * 0.025, reservoir - Y * 0.025, 0.015, 10)
    unit.tube(GOLD_RIM, [reservoir - Y * t for t in (0.006, 0.013, 0.116, 0.122)],
              [0.018, 0.022, 0.022, 0.018], 14)
    unit.rod(ANOD_BLUE, reservoir - Y * 0.006, reservoir + Y * 0.003, 0.012, 8)
    unit.rod(INK, reservoir - Y * 0.115, reservoir - Y * 0.124, 0.021, 12)
    plunger.rod(SLATE, lower - X * 0.02, lower + X * 0.02, 0.020, 12)
    plunger.rod(CHROME, lower, lower + Y * 0.212, 0.014, 14)
    plunger.rod(INK, lower + Y * 0.021, lower + Y * 0.071, 0.024, 12)
    plunger.rod(TI_DARK, lower + Y * 0.045, lower + Y * 0.055, 0.052, 16, tip=0.048)
    coil = []
    for i in range(106):
        t = i / 105
        a = t * tau * 7.5
        coil.append(upper + Vector((0.043 * sin(a), -(length - 0.118) * t, 0.043 * cos(a))))
    spring.pipe(0xFFBB17, coil, 0.0085, 7)
    for section in (unit, spring, plunger):
        section.finish()
