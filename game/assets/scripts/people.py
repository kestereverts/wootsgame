"""Bake one light, unpainted passenger head from the same CC0 source as the driver."""
from pathlib import Path
import struct
import sys

import bpy

source = Path(__file__).resolve().parents[1] / "sources" / "head.mesh"
vertices, faces = [], []
for line in source.read_text().splitlines():
    kind, *data = line.split()
    if kind == "v":
        x, y, z = map(float, data)
        vertices.append((-0.114 * x, 0.115 * (y - 8.16), -0.114 * (z - 0.47)))
    else:
        faces.append(list(map(int, data)))
mesh = bpy.data.meshes.new("Passenger")
mesh.from_pydata(vertices, [], faces)
mesh.update()
head = bpy.data.objects.new("Passenger", mesh)
bpy.context.scene.collection.objects.link(head)
reducer = head.modifiers.new("Saloon detail", "DECIMATE")
reducer.ratio = 0.071
reducer.use_collapse_triangulate = True
evaluated = head.evaluated_get(bpy.context.evaluated_depsgraph_get())
surface = evaluated.to_mesh()
surface.calc_loop_triangles()
with Path(sys.argv[-1]).open("wb") as file:
    file.write(struct.pack("<4sHH", b"FACE", len(surface.vertices), len(surface.loop_triangles)))
    for v in surface.vertices:
        file.write(struct.pack("<hhh", *(round(value * 10000) for value in v.co)))
    for tri in surface.loop_triangles:
        file.write(struct.pack("<HHH", *tri.vertices))
evaluated.to_mesh_clear()
