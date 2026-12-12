"""Create the editable fleet 317 source in a fresh Blender session."""

from pathlib import Path
import sys
import bpy


def destination():
    if not bpy.app.background or "--" not in sys.argv:
        raise ValueError("Use a fresh Blender background session and pass -- output.blend")
    args = sys.argv[sys.argv.index("--") + 1 :]
    if len(args) != 1 or not args[0].endswith(".blend"):
        raise ValueError("Expected one .blend destination")
    path = Path(args[0]).resolve()
    if path.exists():
        raise FileExistsError(f"Choose a new path to preserve {path}")
    return path


sys.path.insert(0, str(Path(__file__).resolve().parent))


def build(target):
    from parts import Group, collection
    from running import bellows, chassis, controls, running_gear
    from shell import ends, skin, pod
    from studio import studio
    from finishes import finish
    from cab import cockpit
    from saloon import floor, interior, vestibule, leaf

    bus = collection("317 · Line 10")
    root = Group("Fleet 317", where=bus)
    ctrl = controls(root)
    front, a = chassis(root, "Front", ctrl, collection("01 · Front unit", bus))
    rear, b = chassis(root, "Rear", ctrl, collection("02 · Rear unit", bus))
    bellows(root, ctrl, collection("03 · Gangway", bus))
    running_gear(ctrl, front, rear, collection("04 · Running gear", bus))
    leaves = {}
    for section, first in ((a, True), (b, False)):
        skin(section, first)
        ends(section, first)
        floor(section, first)
        vestibule(section, ctrl, first)
        for sign in (-1, 1):
            leaves[sign] = leaf(section, ctrl, first, sign, leaves.get(sign))
    interior(a, b, ctrl, collection("05 · Saloon", bus))
    cockpit(a, ctrl, collection("06 · Cab", bus))
    roof = pod(a, 4.7)
    roof.copy("Rear ventilator", b, (0, 0, 14.55))

    guide = bpy.data.texts.new("START HERE · Fleet 317")
    guide.write("""317    /    Saturday 05:00    /    Gare Centrale

Space plays the rig study in place at 24 fps.
1       Neutral pose for modelling and export.
26      Kerbside lowered by 80 mm.
46      Front entrance open.
66      Both doors open.
152     Ready to depart.
196     Left turn.
278     Right turn.

Select Fleet 317 in the Outliner and expand Object Properties > Custom Properties.
Switch off Use timeline to pose by hand. Bend and Steer use radians. The door,
kneel and tip-seat controls range from 0 to 1. Travel is in metres. Speed and
RPM move the dashboard needles. The controls are independent for inspection.

F12 renders the current view from the active camera. See Studio for all cameras.
The depot, studio lights and ground appear in renders. They are hidden in the
modelling viewport. The cab cameras move with the seat. The left side is the
driver's side. The body points along +Y and the origin is below the hinge.

The two saloons, pneumatic door leaves, bellows, wheel carriers and instruments
are editable. Standard seats and matching wheels share mesh data. Make a
single-user copy before changing just one instance.

Built in Blender 5.3.1 for woot's game. Studio lighting includes a packed CC0
environment from Blender (Greg Zaal / Poly Haven, Venice Sunset).
""")
    guide.use_fake_user = True
    bpy.context.view_layer.objects.active = root.obj
    root.obj.select_set(True)
    finish()
    studio(a)
    bpy.context.scene.frame_set(1)
    tris = {}
    seen = set()
    for obj in bus.all_objects:
        if obj.type == "MESH" and obj.data not in seen:
            tris[obj.name] = len(obj.data.loop_triangles)
            seen.add(obj.data)
    print("Stored triangles", sum(tris.values()))
    if sum(tris.values()) > 65000:
        raise ValueError("Over the stored vehicle budget")
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True)


if __name__ == "__main__":
    build(destination())
