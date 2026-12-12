"""One-time extraction of the CC0 head and neck. See assets/sources/README.md."""

import hashlib
from pathlib import Path
import sys


def source(folder, name, sha):
    raw = (folder / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != sha:
        raise ValueError(f"{name} does not match the recorded MakeHuman revision")
    return raw.decode("utf8").splitlines()


def extract(folder):
    vertices, faces, group = [], [], ""
    for line in source(
        folder, "base.obj", "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c"
    ):
        if line.startswith("v "):
            vertices.append([float(c) for c in line.split()[1:]])
        elif line.startswith("g "):
            group = line[2:]
        elif line.startswith("f ") and group == "body":
            faces.append([int(c.split("/")[0]) - 1 for c in line.split()[1:]])
    for line in source(
        folder,
        "caucasian-male-young.target",
        "70e228ba7164737dae664454394536fc5935fa48d333c1a97d77e2dc6eacc5f5",
    ):
        if line and line[0].isdigit():
            index, *shift = line.split()
            v = vertices[int(index)]
            vertices[int(index)] = [n + float(d) for n, d in zip(v, shift)]
    head = [face for face in faces if all(vertices[i][1] > 6.78 for i in face)]
    lookup = {value: i for i, value in enumerate(sorted({i for face in head for i in face}))}
    with (Path(__file__).resolve().parents[1] / "sources" / "head.mesh").open("w") as out:
        for i in lookup:
            out.write("v " + " ".join(f"{n:.4f}" for n in vertices[i]) + "\n")
        for face in head:
            out.write("f " + " ".join(str(lookup[i]) for i in face) + "\n")


if __name__ == "__main__":
    extract(Path(sys.argv[1]))
