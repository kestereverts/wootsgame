"""Check the opened bus scene and its export. Never resave the editable file."""

from collections import Counter
import gzip
import json
from math import isfinite
from pathlib import Path
import struct
import sys
import tempfile

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build import inspect_glb

scene = bpy.context.scene
bus = bpy.data.collections["317 · Line 10"]
root = bus.objects["Fleet 317"]
dg = bpy.context.evaluated_depsgraph_get()
meshes = {obj.name: obj for obj in bus.all_objects if obj.type == "MESH"}
wheels = [f"{axle} {side}" for axle in ("Steer", "Centre", "Drive") for side in "LR"]
doors = [f"{end} door {leaf}" for end in ("Front", "Rear") for leaf in "AB"]


def require(condition, label):
    if not condition:
        raise ValueError(label)


def close(x, y, eps=0.00001):
    require(abs(x - y) <= eps, f"Expected {y}, measured {x}")


def pose(**values):
    root["Use timeline"] = False
    for name, value in values.items():
        root[name.replace("_", " ")] = float(value)
    root.update_tag()
    dg.update()


def obj(name):
    return bpy.data.objects[name].evaluated_get(dg)


def vertices(name):
    ob = obj(name)
    m = ob.matrix_world
    return [m @ v.co for v in ob.data.vertices]


def tree(name):
    return BVHTree.FromPolygons(vertices(name), [f.vertices[:] for f in obj(name).data.polygons])


def check_structure():
    scene.frame_set(1)
    require(not bpy.data.libraries, "Linked library in source")
    require(all(i.packed_file for i in bpy.data.images if i.source == "FILE"), "Unpacked image")
    require(len([n for n in meshes if n.startswith("Seat ")]) == 28, "Missing passenger seats")
    for owner in [*bus.all_objects, bpy.data.shape_keys[0]]:
        if owner.animation_data:
            for curve in owner.animation_data.drivers:
                require(
                    curve.driver.is_valid and curve.driver.is_simple_expression,
                    f"Broken or unsafe driver on {owner.name}",
                )
    for mesh in set(o.data for o in meshes.values()):
        require("Paint" in mesh.color_attributes, mesh.name)
        require(all(isfinite(d) for v in mesh.vertices for d in v.co), mesh.name)
        require(all(f.area > 1e-10 for f in mesh.loop_triangles), f"Degenerate face in {mesh.name}")
    front, rear = (vertices(n + " · end panels") for n in ("Front", "Rear"))
    close(max(v.y for v in front) - min(v.y for v in rear), 18)
    close(max(v.x for v in front) - min(v.x for v in front), 2.55)
    close(max(v.z for v in vertices("Roof ventilator")), 3.32)
    for wheel, station in zip(wheels, (2.95, 2.95, 8.80, 8.80, 15.10, 15.10)):
        hub = obj(wheel).matrix_world.translation
        close(hub.y, 10.45 - station)
        close(hub.z, 0.49)
        close(min(v.z for v in vertices(wheel)), 0, 0.0002)
    for end, station in [("Front", 1.45), ("Rear", 13.45)]:
        sill = obj(end + " · threshold").matrix_world.translation
        close(sill.y, 10.45 - station)
        close(sill.z, 0.32)
    print("Bus dimensions, axle and threshold stations, topology, seats and driver expressions passed")


def check_glass():
    for section in ("Front", "Rear"):
        name = section + " · panorama"
        glass = tree(name)
        for other in meshes:
            if other == name:
                continue
            mesh = obj(other).data
            for _, index in glass.overlap(tree(other)):
                material = mesh.materials[mesh.polygons[index].material_index]
                require(
                    other == section + " · end panels" and material.name == "317 | EPDM",
                    f"{name} intersects {other} ({material.name})",
                )

    # Sample the wrap below the sign where the pillars are straight.
    glass = tree("Front · panorama")

    def depth(x):
        hit, _, _, distance = glass.ray_cast(Vector((x, 11, 1.645)), Vector((0, -1, 0)), 1)
        require(hit is not None, f"Missing glass at x={x}")
        return distance

    centre = depth(0)
    for side in (-1, 1):
        inset = depth(side * 1.24) - centre
        require(inset >= 0.19, f"Windscreen wrap is only {inset:.3f} m")
    print("Both panes clear the cabin and displays. Windscreen wraps past 1.24 m on each side.")


def check_sweep():
    pose(Kneel=0, Front_door=0, Rear_door=0, Bend=0, Steer=0, Travel=0)
    fixed = {name: tree(name) for name in meshes if name not in doors}
    for i in range(97):
        pose(Front_door=i / 96, Rear_door=i / 96)
        for door in doors:
            leaf = tree(door)
            for name, t in fixed.items():
                intersections = leaf.overlap(t)
                if intersections and name.endswith("threshold"):
                    # The bearing pins intentionally engage the top and bottom rails.
                    for _, face in intersections:
                        v = obj(name).data.polygons[face].center
                        require(
                            abs(abs(v.y) - 0.63) < 0.027 and (v.z < 0.021 or v.z > 2.018),
                            f"{door} hit {name} away from hinge pins at {i}/96",
                        )
                else:
                    require(not intersections, f"{door} hit {name} at {i}/96")
        for a, b in (doors[:2], doors[2:]):
            require(not tree(a).overlap(tree(b)), f"Leaves crossed at {i}/96")
    for a, b in (doors[:2], doors[2:]):
        gap = min(v.y for v in vertices(a)) - max(v.y for v in vertices(b))
        require(gap >= 1.20, f"Passage only {gap:.4f} m wide")
        print(a.split()[0], "opening", round(gap * 1000), "mm")
    print("Door sweep passed at all 97 poses")


def check_suspension():
    pose(Front_door=0, Rear_door=0, Bend=0)
    neutral = {n: obj(n).matrix_world.translation.copy() for n in wheels}
    for i in range(145):
        pose(Kneel=i / 144)
        for end in ("Front", "Rear"):
            close(obj(end + " · threshold").matrix_world.translation.z, 0.32 - 0.08 * i / 144)
        for name, position in neutral.items():
            close((position - obj(name).matrix_world.translation).length, 0)
    for kneel in (0, 1):
        pose(Kneel=kneel)
        rigid = {name: tree(name) for name in meshes if name not in wheels}
        for i in range(-16, 17):
            pose(Steer=0.66 * i / 16, Travel=i * 0.018)
            for name in wheels:
                tyre = tree(name)
                for other, t in rigid.items():
                    require(not tyre.overlap(t), f"{name} hit {other} at steering sample {i}")
    print("145 suspension poses and 66 wheel clearance poses passed")


def check_joint():
    origin = Vector((0, 0, 0.32))
    loops = [
        (
            end,
            [
                (v.index, v.co - origin)
                for v in meshes["Bellows"].data.vertices
                if abs(v.co.y - depth) < 0.00001
            ],
        )
        for end, depth in (("Front", 0.8), ("Rear", -0.8))
    ]
    worst = 0.0
    for i in range(-12, 13):
        for k in (0, 0.5, 1.0):
            pose(Bend=0.84 * i / 12, Kneel=k)
            skin = vertices("Bellows")
            for end, ring in loops:
                matrix = obj(end + " suspension").matrix_world
                require(len(ring) > 30, "Gangway ring missing")
                worst = max(worst, max((matrix @ v - skin[index]).length for index, v in ring))
            require(not tree("Front · coachwork").overlap(tree("Rear · coachwork")), "Body collision")
    require(worst < 0.00001, f"Detached bellows by {worst} m")
    print(f"75 joint poses passed. Peak end-frame error {1e6 * worst:.3f} micrometres")


def check_motion():
    for key in root.keys():
        if key != "Use timeline":
            root[key] = 0.0
    root["Use timeline"] = True
    root.update_tag()
    dg.update()
    poses = {}
    gap = 0.0
    for f in range(1, 321):
        scene.frame_set(f)
        state = obj("Evaluated controls")
        if state["Front door"] > 0 or state["Rear door"] > 0:
            close(state["Kneel"], 1)
            close(state["Travel"], 0)
        if state["Kneel"] > 0:
            close(state["Travel"], 0)
        if f in (1, 26, 46, 66, 152, 196, 278):
            poses[f] = dict(state.items())
        for n in ("Steer R", "Drive L"):
            gap = max(gap, abs(min(v.z for v in vertices(n))))
    for f, name, expected in [
        (1, "Kneel", 0),
        (26, "Kneel", 1),
        (46, "Front door", 1),
        (46, "Rear door", 0),
        (66, "Rear door", 1),
        (152, "Kneel", 0),
        (196, "Bend", -0.56),
        (278, "Bend", 0.62),
    ]:
        close(poses[f][name], expected)
    require(gap <= 0.001, f"Excessive rolling gap {gap}")
    print(f"320-frame study passed. Maximum sampled tyre-to-ground error {1000 * gap:.3f} mm")
    scene.frame_set(1)


def export(path):
    for o in scene.objects:
        o.select_set(o in bus.all_objects[:])
    result = bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_vertex_color="ACTIVE",
        export_materials="EXPORT",
        export_animations=False,
        export_apply=False,
        export_morph=True,
        export_normals=True,
        export_texcoords=False,
        export_cameras=False,
        export_lights=False,
    )
    require("FINISHED" in result, "glTF export failed")
    data = path.read_bytes()
    model = json.loads(data[20 : 20 + struct.unpack_from("<I", data, 12)[0]])
    exported = {n["name"]: n for n in model["nodes"]}
    require(
        not set(o.name for o in bpy.data.collections["Studio · exclude from export"].objects) & set(exported),
        "Studio leaked into the bus",
    )
    require({n["name"] for n in model["nodes"] if "mesh" in n} == set(meshes), "Incorrect mesh selection")
    gangway = model["meshes"][exported["Bellows"]["mesh"]]
    require(all(len(p["targets"]) == 8 for p in gangway["primitives"]), "Deformation targets lost")
    for name, moniker, count in [
        ("Seat 01", "passenger seat", 26),
        ("Steer R", "single hub", 4),
        ("Drive R", "twin hub", 2),
    ]:
        instances = Counter(n.get("mesh") for n in exported.values())
        require(instances[exported[name]["mesh"]] == count, moniker + " instance count")
    compressed = path.with_suffix(".glb.gz")
    compressed.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    metrics = inspect_glb(compressed, meshes)
    print("GLB", {k: v for k, v in metrics.items() if k != "nodes"})


check_structure()
check_glass()
check_sweep()
check_suspension()
check_joint()
check_motion()
if "--" in sys.argv:
    export(Path(sys.argv[-1]))
else:
    with tempfile.TemporaryDirectory() as tmp:
        export(Path(tmp) / "bus.glb")
