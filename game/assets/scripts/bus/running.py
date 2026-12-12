"""Articulation, air suspension and hub carriers."""

import bpy
from math import sin, cos, pi, tau, asin
from mathutils import Vector
from parts import (
    Piece,
    Group,
    AXLES,
    HINGE,
    X,
    Y,
    Z,
    DARK,
    IRON,
    CHROME,
    RIM,
    FLOOR,
    metal,
    trim,
    rubber,
    cloth,
    paint,
    light,
    drive,
    corners,
)

DROP = asin(0.08 / 2.55)


def controls(parent):
    demo = Group("Motion study", parent)
    props = {
        "Bend": (-0.84, 0.84, "Rear body yaw in radians"),
        "Kneel": (0.0, 1.0, "Exhaust the right air springs. Full travel lowers the sills 80 mm"),
        "Front door": (0.0, 1.0, "Open the front entrance"),
        "Rear door": (0.0, 1.0, "Open the rear entrance"),
        "Tip seats": (0.0, 1.0, "Stow both tip-up seats for the buggy bay"),
        "Steer": (-0.66, 0.66, "Steering angle in radians, positive to the right"),
        "Travel": (-1000.0, 1000.0, "Rolling distance in metres"),
        "Speed": (0.0, 120.0, "Speedometer reading in km/h"),
        "RPM": (0.0, 3000.0, "Engine speed"),
    }
    parent.obj["Use timeline"] = True
    parent.obj.id_properties_ui("Use timeline").update(
        description="Add the study poses to the manual sliders"
    )
    states = Group("Evaluated controls", parent)
    for name, (lo, hi, hint) in props.items():
        parent.obj[name] = 0.0
        parent.obj.id_properties_ui(name).update(min=lo, max=hi, description=hint)
        demo.obj[name] = 0.0
        states.obj[name] = 0.0
        drive(
            states.obj,
            f'["{name}"]',
            f"min({hi},max({lo},v+study*enabled))",
            {"v": (parent, name), "study": (demo, name), "enabled": (parent, "Use timeline")},
        )
    poses = [
        (1, "Neutral", {}),
        (26, "Kneel", {"Kneel": 1}),
        (46, "Boarding", {"Kneel": 1, "Front door": 1}),
        (66, "Both doors", {"Kneel": 1, "Front door": 1, "Rear door": 1}),
        (96, "Close", {"Kneel": 1, "Front door": 1, "Rear door": 1}),
        (116, "Refill", {"Kneel": 1}),
        (152, "Ride height", {}),
        (196, "Left bend", {"Bend": -0.56, "Steer": -0.33, "Travel": 3.6, "Speed": 23, "RPM": 1220}),
        (236, "Straight", {"Travel": 10, "Speed": 26, "RPM": 1150}),
        (278, "Right bend", {"Bend": 0.62, "Steer": 0.37, "Travel": 15, "Speed": 18, "RPM": 790}),
        (320, "Rest", {"Travel": 18}),
    ]
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start, scene.frame_end = 1, 320
    for frame, title, values in poses:
        scene.timeline_markers.new(title, frame=frame)
        for key in props:
            demo.obj[key] = float(values.get(key, 0))
            demo.obj.keyframe_insert(data_path=f'["{key}"]', frame=frame)
    scene.frame_set(1)
    return states


def sprung(group, ctrl):
    for prop, index, expr in (
        ("rotation_euler", 1, "r"),
        ("location", 0, "1.275*(cos(r)-1)"),
        ("location", 2, ".32-1.275*sin(r)"),
    ):
        drive(group.obj, prop, expr.replace("r", f"({DROP}*k)"), {"k": (ctrl, "Kneel")}, index)


def chassis(root, name, ctrl, where):
    base = Group(name + " axle frame", root, where=where)
    if name == "Rear":
        drive(base.obj, "rotation_euler", "a", {"a": (ctrl, "Bend")}, 2)
    body = Group(name + " suspension", base, (0, 0.32, HINGE))
    sprung(body, ctrl)
    return base, body


def bellows(root, ctrl, where):
    p = Piece("Bellows", root, cloth, where=where)

    def frame(s, recess):
        return [
            (x, y + 1.635, s + HINGE)
            for x, y in corners(2.516 - 2 * recess, 2.77 - 2 * recess, 0.185 - recess * 0.5, 4)
        ]

    last = None
    for i in range(8):
        for d, r, c in [
            (0, 0.082, 0x0C0F14),
            (0.072, 0.010, 0x26282C),
            (0.086, 0, 0x3A3D42),
            (0.114, 0, 0x3D4045),
            (0.128, 0.010, 0x292B30),
            (0.2, 0.082, 0x0C0F14),
        ]:
            if i and d == 0:
                continue
            row = p.ring(c, frame(i * 0.2 + d - 0.8, r))
            if last:
                p.join(last, row)
            last = row

    for side in (-1, 1):
        for setback, radius in ((0.8, 0.008), (0.769, 0.005), (0.734, 0.011)):
            p.use(metal)
            if setback == 0.8:
                rim = p.ring(IRON, frame(side * setback, radius))
                p.join(rim, p.ring(DARK, frame(side * setback, 0.09)))
            else:
                nxt = p.ring(RIM if setback == 0.769 else IRON, frame(side * setback, radius))
                p.join(rim, nxt)
                rim = nxt
        for flank in (-1, 1):
            for i in range(7):
                fastener = Vector((flank * 1.251, 0.47 + 0.388 * i, HINGE + side * 0.769))
                p.use(metal).rod(IRON, fastener, fastener + flank * 0.006 * X, 0.011, 6, 0.008)
        p.use(trim)
        for d in (-1, 1):
            p.sheet(
                0x454345,
                [
                    [
                        (side * x, h, HINGE + s)
                        for x, h in ((0.885, 0.32), (0.885, 2.39), (0.739, 2.59), (0, 2.59))
                    ]
                    for s in (0, d * 0.8)
                ],
                -side * X,
            )
    for i in range(1, 16):
        s = 9.65 + 0.1 * i
        for sign in (-1, 1):
            p.use(rubber).box(0x28272A, (sign * 0.874, 1.395, s), (0.024, 2.15, 0.016))
    p.use(rubber).box(FLOOR, (0, 0.28, HINGE), (1.835, 0.08, 1.6))
    for j in range(23):
        p.box(0x393B39, (0, 0.321, 9.68 + j * 0.07), (1.75, 0.002, 0.006))
    p.use(metal).box(IRON, (0, 0.325, HINGE), (1.76, 0.009, 0.056))
    for sign in (-1, 1):
        p.use(rubber).pipe(
            0x24262A,
            [
                (sign * x, h, HINGE)
                for x, h in (
                    (1.228, 0.261),
                    (1.259, 0.336),
                    (1.264, 0.406),
                    (1.264, 2.853),
                    (1.228, 2.941),
                    (1.142, 3.012),
                    (1.074, 3.026),
                    (0, 3.026),
                )
            ],
            0.011,
            7,
        )
        p.use(metal).box(IRON, (sign * 0.869, 1.441, HINGE), (0.036, 2.215, 0.063))
        p.use(paint).pipe(
            0xE2A339,
            [
                (sign * 0.858, 1.08, HINGE),
                (sign * 0.759, 1.153, HINGE),
                (sign * 0.759, 1.853, HINGE),
                (sign * 0.858, 1.925, HINGE),
            ],
            0.016,
            8,
        )
    p.use(light).panel(0xFFE0AE, (0, 2.573, HINGE), 0.555, 0.136, 0.022, 0.035, X, Z, 2)
    p.finish()
    deform(p.obj, ctrl)


def deform(obj, ctrl):
    # Interpolate between matching points on the two moving end frames.
    # Separating sin/cos coefficients keeps the end pleats pinned even in a kneeling turn.
    obj.shape_key_add(name="Straight")
    terms = [
        "sin(a)",
        "cos(a)-1",
        "sin(r)",
        "cos(r)-1",
        "sin(r)*sin(a)",
        "sin(r)*(cos(a)-1)",
        "(cos(r)-1)*sin(a)",
        "(cos(r)-1)*(cos(a)-1)",
    ]
    # Normalise the small roll terms. Blender can skip driver updates below 0.0001.
    scales = [1, 1, 1 / 32, 1 / 2048, 1 / 32, 1 / 32, 1 / 2048, 1 / 2048]
    keys = []
    for term, scale in zip(terms, scales):
        key = obj.shape_key_add(name=term)
        key.slider_min = -2
        key.slider_max = 2
        formula = term.replace("r", f"({DROP}*k)")
        drive(key, "value", f"({formula})/{scale}", {"a": (ctrl, "Bend"), "k": (ctrl, "Kneel")})
        keys.append(key)
    for v in obj.data.vertices:
        x, y, z = v.co
        t = (0.8 - y) / 1.6
        u, h = x + 1.275, z - 0.32
        deltas = (
            (0.8 * t, t * x, 0),
            (x * t, -0.8 * t, 0),
            (h, 0, -u),
            (u, 0, h),
            (0, t * h, 0),
            (t * h, 0, 0),
            (0, t * u, 0),
            (t * u, 0, 0),
        )
        for key, delta, scale in zip(keys, deltas, scales):
            key.data[v.index].co = v.co + Vector(delta) * scale


def wheel(part, dual):
    c = part.pivot

    def turn(color, profile, n=48):
        rings = [
            part.ring(
                color, (c + X * x + (Y * cos(a * tau / n) + Z * sin(a * tau / n)) * radius for a in range(n))
            )
            for x, radius in profile
        ]
        for a, b in zip(rings, rings[1:]):
            part.join(a, b)

    def tyre(offset):
        part.use(rubber)
        turn(
            0x202126,
            [
                (offset + x, r)
                for x, r in (
                    (-0.109, 0.283),
                    (-0.138, 0.334),
                    (-0.142, 0.403),
                    (-0.127, 0.466),
                    (-0.106, 0.49),
                    (0.106, 0.49),
                    (0.127, 0.466),
                    (0.142, 0.403),
                    (0.14, 0.366),
                    (0.116, 0.294),
                    (0.098, 0.283),
                )
            ],
        )
        turn(0x101215, [(offset + 0.138, 0.422), (offset + 0.142, 0.413), (offset + 0.141, 0.409)])
        turn(0x353639, [(offset + 0.144, 0.386), (offset + 0.145, 0.383), (offset + 0.144, 0.38)])
        if offset == 0:
            for j in range(36):

                def spot(angle, r, along):
                    return c + X * along + r * (Y * cos(angle) + Z * sin(angle))

                a, b = tau * j / 36, tau * (j + 0.26) / 36
                part.quad(
                    0x101214,
                    spot(a, 0.49, 0.108),
                    spot(b, 0.49, 0.108),
                    spot(b + 0.026, 0.472, 0.124),
                    spot(a + 0.026, 0.472, 0.124),
                )
        for k in (-0.058, 0, 0.058):
            turn(0x0F1112, [(offset + k - 0.005, 0.4901), (offset + k + 0.005, 0.4901)], 64)
        part.use(metal)
        turn(0x787777, [(offset - 0.12, 0.292), (offset + 0.101, 0.292)])
        part.rod(IRON, c + X * (offset - 0.119), c + X * (offset - 0.108), 0.294, 32)

    tyre(0)
    if dual:
        tyre(-0.303)
    part.use(metal)
    inset = 0.012 if dual else 0.103
    turn(
        RIM,
        [
            (0.095, 0.302),
            (0.117, 0.306),
            (0.124, 0.297),
            (0.122, 0.28),
            (0.111, 0.272),
            (inset - 0.034, 0.253),
            (inset, 0.239),
        ],
    )
    turn(CHROME, [(inset, 0.145), (inset + 0.012, 0.122)])
    for i in range(10):
        theta = i * tau / 10
        out = Y * cos(theta) + Z * sin(theta)
        tangent = Z * cos(theta) - Y * sin(theta)
        a = c + out * 0.194 + X * inset
        sector = []
        for j in range(12):
            offset = min(j, 12 - j)
            step = min(1.0, offset / 2, (6 - offset) / 2)
            angle = theta + (1 if j < 6 else -1) * pi / 10 * step
            radius = 0.239 if offset <= 2 else (0.145 if offset >= 4 else 0.192)
            sector.append(c + X * inset + radius * (Y * cos(angle) + Z * sin(angle)))
        last = part.ring(RIM, sector)
        for dx, r, col in ((0, 0.034, RIM), (-0.003, 0.029, CHROME), (-0.018, 0.027, IRON)):
            hole = part.ring(
                col,
                [a + X * dx + r * (out * cos(tau * j / 12) + tangent * sin(tau * j / 12)) for j in range(12)],
            )
            part.join(last, hole)
            last = hole
        a = c + out * 0.105 + X * inset
        part.use(metal).rod(IRON, a + X * 0.008, a + X * 0.022, 0.022, 8)
        part.rod(CHROME, a + X * 0.022, a + X * 0.04, 0.015, 6, 0.013)
    part.use(rubber).rod(DARK, c + X * (inset - 0.032), c + X * (inset - 0.027), 0.24, 32)
    part.use(metal).rod(IRON, c + X * (inset - 0.006), c + X * (inset + 0.018), 0.129, 20, 0.115)
    part.rod(RIM, c + X * (inset + 0.012), c + X * (inset + (0.082 if dual else 0.05)), 0.088, 20, 0.078)
    part.rod(0x2D3033, c + X * (inset + 0.041), c + X * (inset + (0.090 if dual else 0.056)), 0.056, 16)
    cap_x = inset + (0.082 if dual else 0.050)
    for b in range(6):
        ang = b * tau / 6
        bp = c + (Y * cos(ang) + Z * sin(ang)) * 0.066
        part.use(metal).rod(CHROME, bp + X * (cap_x - 0.005), bp + X * (cap_x + 0.007), 0.0075, 6)
    part.rod(0x463F32, c + Y * 0.261 + X * 0.077, c + Y * 0.247 + X * 0.132, 0.009, 5)
    return part.finish()


def running_gear(ctrl, front, rear, where):
    templates = {}
    for i, s in enumerate(AXLES):
        base = rear if i == 2 else front
        twin = i == 2
        for sign, label in ((1, "R"), (-1, "L")):
            name = ("Steer", "Centre", "Drive")[i] + " " + label
            pivot = (sign * (1.106 if twin else 1.076), 0.49, s)
            carrier = Group(name + " carrier", base, pivot, where)
            carrier.obj.rotation_euler.z = pi if sign < 0 else 0
            if i == 0:
                drive(
                    carrier.obj,
                    "rotation_euler",
                    f"{carrier.obj.rotation_euler.z}-a",
                    {"a": (ctrl, "Steer")},
                    2,
                )
            if twin not in templates:
                templates[twin] = wheel(Piece(name, carrier, rubber, pivot), twin)
                obj = templates[twin].obj
            else:
                obj = templates[twin].copy(name, carrier, pivot)
            drive(obj, "rotation_euler", f"{-sign}*m/.49", {"m": (ctrl, "Travel")}, 0)
