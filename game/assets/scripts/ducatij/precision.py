"""Limit float precision in the 404 export so repeated values compress together."""

import json
import struct

import numpy as np


def snap(values, units):
    result = np.rint(values * units) / units
    result[result == 0] = 0  # Canonicalise negative zero for gzip.
    return result


def positions(points, triangles):
    # All copies of a split corner must move together, including across material seams.
    exact, ids = np.unique(points, axis=0, return_inverse=True)
    ids = ids.reshape(-1)
    faces = ids[triangles]
    rounded = snap(exact, 16384)

    def areas(vertices):
        a, b, c = vertices[faces].astype(np.float64).transpose(1, 0, 2)
        return np.cross(b - a, c - a)

    original = areas(exact)
    limit = np.linalg.norm(original, axis=1) * 0.1
    while True:
        # Keep thin features exact. Recheck neighbours when a shared corner moves back.
        bad = np.linalg.norm(areas(rounded) - original, axis=1) > limit
        if not np.any(bad):
            return rounded[ids]
        keep = faces[bad]
        rounded[keep] = exact[keep]


def compact(path):
    data = bytearray(path.read_bytes())
    end = 20 + struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:end])
    accessors = doc["accessors"]

    def stream(index, component):
        accessor = accessors[index]
        view = doc["bufferViews"][accessor["bufferView"]]
        dtype, shape, width = ("<f4", "VEC3", 3) if component == 5126 else ("<u2", "SCALAR", 1)
        if (accessor["componentType"] != component or accessor["type"] != shape
                or "byteStride" in view or "sparse" in accessor):
            raise ValueError("Unexpected Ducatij vertex format")
        offset = end + 8 + view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        return np.frombuffer(data, dtype, accessor["count"] * width, offset).reshape(-1, 3)

    vertices = {}
    triangles = []
    offset = 0
    for mesh in doc["meshes"]:
        for part in mesh["primitives"]:
            attributes = part["attributes"]
            index = attributes["POSITION"]
            points = stream(index, 5126)
            if index in vertices:
                raise ValueError("Expected distinct Ducatij position streams")
            vertices[index] = points
            triangles.append(stream(part["indices"], 5123).astype(np.int32) + offset)
            offset += len(points)
            normals = stream(attributes["NORMAL"], 5126)
            rounded = snap(normals, 1024)
            refine = np.abs(np.linalg.norm(rounded, axis=1) - 1) > 0.0004
            rounded[refine] = snap(normals[refine], 2048)
            normals[:] = rounded

    packed = positions(np.concatenate(list(vertices.values())), np.concatenate(triangles))
    offset = 0
    for index, view in vertices.items():
        view[:] = packed[offset:offset + len(view)]
        accessors[index]["min"] = view.min(axis=0).tolist()
        accessors[index]["max"] = view.max(axis=0).tolist()
        offset += len(view)
    metadata = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode()
    metadata += b" " * (-len(metadata) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 20 + len(metadata) + len(data) - end, len(metadata), b"JSON")
    path.write_bytes(header + metadata + data[end:])
