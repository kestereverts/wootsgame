"""Check the rotating assemblies, then export only the vehicle in its rest pose."""

from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from occlusion import contact_shading

scene = bpy.context.scene
vehicle = bpy.data.collections["Ducatij"]
wheels = (("Rear wheel", "Rear tyre", 0.318, 0), ("Front wheel", "Front tyre", 0.302, 1.45))


def check():
    scene.frame_set(1)
    for wheel, tyre, radius, axle in wheels:
        hub = bpy.data.objects[wheel]
        rubber = bpy.data.objects[tyre]
        x, y, z = hub.matrix_world.translation
        if rubber.parent != hub or abs(x) > 0.0001 or abs(y - axle) > 0.0001 or abs(z - radius) > 0.0001:
            raise ValueError(f"{wheel} pivot is off its axle")
        gap = min((rubber.matrix_world @ v.co).z for v in rubber.data.vertices)
        if abs(gap) > 0.001:
            raise ValueError(f"{tyre} contact gap {gap} m")
    rear = bpy.data.objects["Rear wheel"]
    front = bpy.data.objects["Front wheel"]
    if bpy.data.objects["Helmet"].parent != bpy.data.objects["Head"]:
        raise ValueError("Helmet detached")
    for frame in range(1, 145):
        scene.frame_set(frame)
        separation = (rear.matrix_world.translation - front.matrix_world.translation).length
        if not 1.43 < separation < 1.47:
            raise ValueError(f"Bad wheelbase on frame {frame}")
        if frame == 115 and (
            front.matrix_world.translation.z < 0.83 or abs(rear.matrix_world.translation.z - 0.318) > 0.001
        ):
            raise ValueError("Wheelie pivot moved")
    scene.frame_set(1)
    print("404 R · two contact patches and 144 frames checked")


def export(path):
    meshes = [o for o in vehicle.all_objects if o.type == "MESH"]
    contact_shading(meshes, lambda o: 0.065 if o.parent.name in ("Rear wheel", "Front wheel") else 0.255)
    for obj in scene.objects:
        obj.select_set(obj.name in vehicle.all_objects)
    status = bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_animations=False,
        export_apply=False,
        export_normals=True,
        export_texcoords=False,
        export_cameras=False,
        export_lights=False,
    )
    if "FINISHED" not in status:
        raise RuntimeError(status)


check()
if "--" in sys.argv:
    export(Path(sys.argv[-1]))
