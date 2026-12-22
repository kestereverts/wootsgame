"""Rebuild or verify the small set of deployable game assets."""

import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

SCRIPTS = Path(__file__).resolve().parent
ASSETS = SCRIPTS.parent
GAME = ASSETS.parent
PUBLIC = GAME / "public"
PRACTICE = {
    "harvest": ("gutland-harvest", 508, 1404, 1080),
    "city": ("line10-corniche", 386, 1248, 960),
    "night": ("bangkok-nana", 176, 1248, 960),
}
TEXTURES = {
    "bangkok-fracture": ("asphalt_02", "diff", "Rob Tuytel", 768, 86),
    "bangkok-aggregate": ("asphalt_04", "diff", "Sergej Majboroda and Jenelle van Heerden", 1024, 88),
    "bangkok-aggregate-normal": ("asphalt_04", "nor_gl", "Sergej Majboroda and Jenelle van Heerden", 1024, 91),
    "bangkok-aggregate-height": ("asphalt_04", "disp", "Sergej Majboroda and Jenelle van Heerden", 1024, 82),
    "bangkok-concrete": ("concrete_wall_006", "diff", "Charlotte Baglioni and Dario Barresi", 1024, 86),
    "bangkok-concrete-normal": ("concrete_wall_006", "nor_gl", "Charlotte Baglioni and Dario Barresi", 768, 87),
    "bangkok-plaster": ("cracked_concrete_wall", "diff", "Dimitrios Savva and Rico Cilliers", 768, 83),
    "bangkok-leather-normal": ("fabric_leather_01", "nor_gl", "Rob Tuytel", 768, 90),
    "bangkok-leather-roughness": ("fabric_leather_01", "rough", "Rob Tuytel", 768, 83),
    "asphalt": ("worn_asphalt", "diff", "Amal Kumar", 1024, 82),
    "asphalt-normal": ("worn_asphalt", "nor_gl", "Amal Kumar", 768, 77),
    "limestone": ("plaster_stone_wall_01", "diff", "Charlotte Baglioni", 768, 81),
    "limestone-normal": ("plaster_stone_wall_01", "nor_gl", "Charlotte Baglioni", 512, 76),
    "timber": ("rough_wood", "diff", "Rob Tuytel", 768, 82),
    "timber-normal": ("rough_wood", "nor_gl", "Rob Tuytel", 512, 81),
    "bark": ("bark_brown_02", "diff", "Rob Tuytel", 512, 78),
    "bark-normal": ("bark_brown_02", "nor_gl", "Rob Tuytel", 512, 78),
    "grass": ("leafy_grass", "diff", "Charlotte Baglioni", 1024, 81),
    "grass-normal": ("leafy_grass", "nor_gl", "Charlotte Baglioni", 768, 73),
    "earth": ("brown_mud_dry", "diff", "Rob Tuytel", 1024, 84),
    "earth-normal": ("brown_mud_dry", "nor_gl", "Rob Tuytel", 768, 77),
    "straw": ("withered_grass", "diff", "Charlotte Baglioni", 768, 80),
}
BANGKOK = ("bangkok-sky", "bangkok-shops", "bangkok-flats", "bangkok-posters")
TRAFFIC = tuple(f"bangkok-{shape}" for shape in ("scooter", "taxi", "compact", "pickup", "van"))
CROSSING = ("models/bangkok-crossing.glb.gz", "textures/bangkok-crossing.webp")
STREET = "models/bangkok-street.bin.gz"
VEHICLES = {
    **{name: {name} for name in TRAFFIC},
    "ducatij": {"Front wheel", "Rear wheel", "Rear tyre", "Front tyre", "Fork sliders",
                "Clip-ons", "Afterburners", "Daylight blades", "Helmet", "Storm jacket", "Fuel cell"},
    "bus": {"Front · coachwork", "Rear · coachwork", "Bellows", "Front door A", "Front door B",
            "Rear door A", "Rear door B", "Steer L", "Steer R", "Centre L", "Centre R",
            "Drive L", "Drive R", "Steering wheel", "Speed needle", "Rev needle", "Split mirrors",
            "Mirror L", "Mirror R", "Mirror aisle"} | {f"Strap {i:02}" for i in range(1, 13)},
    "combine": {
        "Body",
        "Service fittings",
        "Exhaust stack",
        "Feeder",
        "Engine panels",
        "Grain bin",
        "Cooling pack",
        "Tank frame",
        "Header",
        "Reel",
        "Pipe",
        "Driver",
        "Driver head",
        "Glazing",
        "FrontLeft",
        "FrontRight",
        "RearLeft",
        "RearRight",
        "Steering",
    },
    "truck": {"Tractor", "Trailer", "Load"} | {
        f"{part} axle {i}" for part in ("Tractor", "Trailer") for i in range(1, 4)
    },
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def measure(path):
    data = path.read_bytes()
    return dict(sha256=digest(path), bytes=len(data))


def inspect_glb(path, parts):
    data = gzip.decompress(path.read_bytes())
    magic, version, length, size, kind = struct.unpack_from("<4sIII4s", data)
    if (magic, version, length, kind) != (b"glTF", 2, len(data), b"JSON"):
        raise ValueError(f"{path}: invalid glTF 2.0 container")
    scene = json.loads(data[20 : 20 + size])
    payload, tag = struct.unpack_from("<I4s", data, size + 20)
    if tag != b"BIN\0" or payload + size + 28 != length or scene.get("extensionsRequired"):
        raise ValueError(f"{path}: expected a single binary buffer without external decoders")
    if len(scene["buffers"]) != 1 or "uri" in scene["buffers"][0] or scene.get("images"):
        raise ValueError(f"{path}: expected self-contained vertex-colour geometry")
    nodes = [node["name"] for node in scene["nodes"] if "mesh" in node]
    for part in parts:
        if nodes.count(part) != 1:
            raise ValueError(f"{path}: missing or duplicate {part}")
    if path.name == "bangkok-crossing.glb.gz":
        if [m["name"] for m in scene["meshes"]] != ["Mast", "Arm", "Tracks"]:
            raise ValueError(f"{path}: unexpected crossing mesh order")
        for mesh in scene["meshes"]:
            if len(mesh["primitives"]) != 1 or "TEXCOORD_0" not in mesh["primitives"][0]["attributes"]:
                raise ValueError(f"{path}: expected one painted primitive per crossing part")
    elif path.name.startswith("bangkok-"):
        meshes = scene["meshes"]
        if len(meshes) != 1 or len(meshes[0]["primitives"]) != 1:
            raise ValueError(f"{path}: close traffic must be a single instanced mesh")
        if "TEXCOORD_0" not in meshes[0]["primitives"][0]["attributes"]:
            raise ValueError(f"{path}: missing fleet graphics")
    triangles = 0
    for mesh in scene["meshes"]:
        for primitive in mesh["primitives"]:
            count = scene["accessors"][primitive["indices"]]["count"]
            if primitive.get("mode", 4) != 4 or count % 3 or "COLOR_0" not in primitive["attributes"]:
                raise ValueError(f"{path}: expected indexed triangles with vertex colours")
            triangles += count // 3
    if not 0 < triangles <= 65000:
        raise ValueError(f"{path}: {triangles} triangles outside the per-vehicle budget")
    return dict(
        generator=scene["asset"]["generator"],
        nodes=sorted(nodes),
        triangles=triangles,
        glbBytes=len(data),
        glbSha256=hashlib.sha256(data).hexdigest(),
        **measure(path),
    )


AUDIO = ASSETS / "audio"
LEVELS = ("field", "city", "bangkok")
BANKS = ("start", "shared", *LEVELS)
SCORES = {"title": "gutland", "field": "gutland", "city": "line10",
          "bangkok": "monsoon", "finish": "gutland"}


def flac_frames(path):
    with path.open("rb") as stream:
        header = stream.read(42)
    if len(header) != 42 or header[:4] != b"fLaC" or header[4] & 127 or header[5:8] != b"\0\0\x22":
        raise ValueError(f"{path}: missing FLAC stream information")
    info = int.from_bytes(header[18:26], "big")
    return info >> 44, ((info >> 41) & 7) + 1, info & ((1 << 36) - 1)


def audio_inputs():
    return {f.name: digest(f) for f in sorted(AUDIO.iterdir())
            if f.suffix in (".py", ".flac", ".json", ".txt")}


def audio_files(directory, cue_path):
    cues = json.loads(cue_path.read_text())
    for name in BANKS:
        rate, channels, length = flac_frames(directory / f"{name}.flac")
        if channels != 1 or rate != (22050 if name == "start" else 32000):
            raise ValueError(f"Unexpected audio format for {name}")
        end = 0
        for key, clip in cues[name].items():
            start = round(rate * clip["start"])
            count = round(rate * clip["length"])
            if start < end or count <= 0 or start + count > length:
                raise ValueError(f"Invalid audio cue {name}/{key}")
            end = start + count
    for reel in ("locations", "players"):
        entries = json.loads((AUDIO / f"{reel}.json").read_text())
        frames = sum(item["frames"] for item in entries.values())
        if flac_frames(AUDIO / f"{reel}.flac") != (44100, 2, frames):
            raise ValueError(f"Recording length mismatch in {reel}")
        for item in entries.values():
            if not item["url"].startswith("https://") or len(item["sha256"]) != 64:
                raise ValueError(f"Missing audio source details in {reel}")
            if reel == "locations" and (item["usage"] != "CC0-1.0" or not item["author"]):
                raise ValueError("Missing field recording credit")
    exports = {f"{name}.flac": "effects" for name in BANKS}
    exports.update({f"{name}-air.mp3": "effects" for name in LEVELS})
    exports.update({f"{name}.mp3": score for name, score in SCORES.items()})
    for name, script in exports.items():
        source = AUDIO / f"{script}.py"
        yield dict(
            source=str(source.relative_to(GAME)),
            sourceSha256=digest(source),
            origin=("Field recordings from Freesound and synthesized effects" if script == "effects"
                    else "Original score with Versilian Studios VCSL and VSCO 2 CE samples"),
            usage="Original work with CC0-1.0 samples, see assets/audio/README.md",
            export=f"public/audio/{name}",
            **measure(directory / name),
        )


def practice_images(directory):
    for level, (capture, left, width, height) in PRACTICE.items():
        source = f"../docs/art-direction/{capture}.webp"
        image = directory / "textures" / f"practice-{level}.webp"
        yield source, image, [left, 0, width, height]


def crossing(directory):
    subprocess.run(["bun", SCRIPTS / "crossing.ts", directory / CROSSING[0]], check=True)
    subprocess.run(["cwebp", "-quiet", "-m", "6", "-q", "80",
                    ASSETS / "textures/bangkok-crossing.png", "-o", directory / CROSSING[1]], check=True)


def street(directory):
    subprocess.run(["bun", SCRIPTS / "street/bake.ts", directory / STREET], check=True)


def inspect_street(path):
    data = gzip.decompress(path.read_bytes())
    if not data.startswith(b"SOI1"):
        raise ValueError(f"{path}: unexpected street kit version")
    offset = 4
    triangles = 0
    parts = ("tuk", "pole", "transformer", "loops", "trunk", "crown", "fan", "skirt",
             "east", "west", "rosette", "railSpan", "edging")
    for part in parts:
        vertices, count = struct.unpack_from("<HH", data, offset)
        # XYZ in signed millimetres, then RGB and a material index per vertex.
        start = offset + 4
        offset += 4 + vertices * 10
        if not vertices or not count or count % 3 or offset + 2 * count > len(data):
            raise ValueError(f"{path}: invalid size of {part}")
        points = list(struct.iter_unpack("<hhh", data[start:start + vertices * 6]))
        vertex = 0
        for deltas in struct.iter_unpack("<hhh", data[offset:offset + 2 * count]):
            triangle = []
            for delta in deltas:
                vertex = (vertex + delta) & 0xffff
                if vertex >= vertices:
                    raise ValueError(f"{path}: invalid index in {part}")
                triangle.append(points[vertex])
            a, b, c = triangle
            x, y, z = (j - i for i, j in zip(a, b))
            u, v, w = (j - i for i, j in zip(a, c))
            if y * w == z * v and z * u == x * w and x * v == y * u:
                raise ValueError(f"{path}: collapsed triangle in {part}")
        offset += 2 * count
        triangles += count // 3
    if offset != len(data):
        raise ValueError(f"{path}: unexpected street mesh data")
    return dict(parts=list(parts), triangles=triangles, rawBytes=len(data),
                rawSha256=hashlib.sha256(data).hexdigest(), **measure(path))


def manifest(directory):
    files = []
    for name, parts in VEHICLES.items():
        scene = ASSETS / "blender" / f"{name}.blend"
        model = directory / "models" / f"{name}.glb.gz"
        files.append(
            dict(
                source=str(scene.relative_to(GAME)),
                sourceSha256=digest(scene),
                origin="Original for woot's game, Blender 5.3.1",
                usage="Original with CC0 head" if name == "combine" else "Project-owned artwork",
                export=f"public/models/{model.name}",
                **inspect_glb(model, parts),
            )
        )
    for name, (key, channel, author, size, quality) in TEXTURES.items():
        src = ASSETS / "textures" / f"{key}_{channel}_1k.jpg"
        dest = directory / "textures" / f"{name}.webp"
        files.append(
            dict(
                source=str(src.relative_to(GAME)),
                sourceSha256=digest(src),
                origin=f"https://polyhaven.com/a/{key}",
                author=author,
                usage="CC0-1.0",
                pixels=size,
                quality=quality,
                export=f"public/textures/{dest.name}",
                **measure(dest),
            )
        )
    for source, image, crop in practice_images(directory):
        files.append(dict(
            source=source, sourceSha256=digest(GAME / source),
            origin="In-game capture from the player camera", usage="Existing project artwork",
            crop=crop, pixels=[832, 640], quality=81,
            export=f"public/textures/{image.name}", **measure(image),
        ))
    for name in BANGKOK:
        src = ASSETS / "textures" / f"{name}.png"
        dest = directory / "textures" / f"{name}.webp"
        files.append(dict(
            source=str(src.relative_to(GAME)), sourceSha256=digest(src),
            origin="OpenAI image generator, see assets/textures/bangkok.md",
            usage="Original game artwork", quality=87, export=f"public/textures/{dest.name}",
            **measure(dest),
        ))
    layout = "assets/scripts/crossing-layout.ts"
    files.append(dict(
        source="assets/scripts/crossing.ts", sourceSha256=digest(SCRIPTS / "crossing.ts"),
        inputs={name: digest(GAME / name) for name in [
            layout, "src/bangkok/crossing.ts", "src/bangkok/geometry.ts", "src/bangkok/finishes.ts",
            "src/world/mesh.ts", "src/simulation/avenue.ts",
        ]},
        origin="Procedural Bangkok crossing hardware", usage="Project-owned artwork",
        export=f"public/{CROSSING[0]}",
        **inspect_glb(directory / CROSSING[0], ("Mast", "Arm", "Tracks")),
    ))
    files.append(dict(
        source="assets/textures/bangkok-crossing.png",
        sourceSha256=digest(ASSETS / "textures/bangkok-crossing.png"),
        inputs={name: digest(GAME / name) for name in [layout, "assets/scripts/crossing-paint.ts"]},
        origin="Seeded crossing enamel, signal lenses and reflective strips",
        usage="Project-owned artwork", quality=80, export=f"public/{CROSSING[1]}",
        **measure(directory / CROSSING[1]),
    ))
    files.append(dict(
        source="assets/scripts/street/bake.ts", sourceSha256=digest(SCRIPTS / "street/bake.ts"),
        inputs={name: digest(GAME / name) for name in [
            "assets/scripts/street/palms.ts", "assets/scripts/street/tuk-tuk.ts",
            "assets/scripts/street/utility.ts", "src/bangkok/geometry.ts", "src/bangkok/finishes.ts",
            "src/world/mesh.ts", "src/simulation/avenue.ts", "src/simulation/random.ts",
        ]},
        origin="Procedural Bangkok street furniture, tuk-tuk and planting",
        usage="Project-owned artwork", export=f"public/{STREET}", **inspect_street(directory / STREET),
    ))
    face = directory / "models" / "passenger.bin.gz"
    data = gzip.decompress(face.read_bytes())
    marker, vertices, triangles = struct.unpack_from("<4sHH", data)
    if (marker != b"FACE" or len(data) != 8 + 6 * (vertices + triangles)
            or not 1 <= triangles <= 650 or max(struct.unpack_from(f"<{3 * triangles}H", data, 8 + 6 * vertices)) >= vertices):
        raise ValueError("Invalid passenger mesh")
    files.append(dict(
        source="assets/sources/head.mesh",
        sourceSha256=digest(ASSETS / "sources" / "head.mesh"),
        origin="MakeHuman adult head subset, see assets/sources/README.md",
        usage="CC0-1.0", vertices=vertices, triangles=triangles,
        export="public/models/passenger.bin.gz", **measure(face),
    ))
    baked = directory / "valley.bin.gz"
    if len(gzip.decompress(baked.read_bytes())) != 512 * 64 * 4 + 256 * 256:
        raise ValueError("Invalid reflected horizon or cloud mask")
    inputs = ["src/world/layout.ts", "src/simulation/random.ts",
              "src/simulation/relief.ts", "src/simulation/field.ts"]
    files.append(
        dict(
            source="assets/scripts/bake.ts",
            sourceSha256=digest(SCRIPTS / "bake.ts"),
            inputs={name: digest(GAME / name) for name in inputs},
            origin="Seeded Gutland height field, trees, farm and sunrise",
            usage="Project-owned artwork",
            export="public/valley.bin.gz",
            **measure(baked),
        )
    )
    for name, script, size, inputs in [
        ("luxembourg", "luxembourg.ts", 288 * 288 * 8 * 8,
         ["src/city/daylight.ts", "src/city/blocks.ts", "src/city/valley.ts",
          "src/city/timetable.ts", "src/simulation/streets.ts",
          "src/simulation/articulation.ts", "src/simulation/random.ts"]),
        ("saloon", "bus/lighting.py", 16 * 108 * 16 * 4, ["assets/blender/bus.blend"]),
    ]:
        path = directory / f"{name}.bin.gz"
        if len(gzip.decompress(path.read_bytes())) != size:
            raise ValueError(f"Invalid {name} lighting volume")
        files.append(dict(
            source=f"assets/scripts/{script}", sourceSha256=digest(SCRIPTS / script),
            inputs={key: digest(GAME / key) for key in inputs},
            origin="Line 10 street blocks and sunlight" if name == "luxembourg" else "Fleet 317 saloon and diffusers",
            usage="Project-owned artwork", export=f"public/{path.name}", **measure(path),
        ))
    sky = "../prototypes/atmosphere/sunrise.webp"
    files.append(
        dict(
            source=sky,
            origin="Generated sky, see ../prototypes/atmosphere/README.md",
            usage="Existing project artwork",
            **measure(GAME / sky),
        )
    )
    files.extend(audio_files(PUBLIC / "audio", AUDIO / "cues.json"))
    return dict(
        version=5,
        audioInputs=audio_inputs(),
        driver=dict(
            origin="https://github.com/makehumancommunity/makehuman",
            revision="a8bc2d54ff0ac92e78ff71431b1023eda42bf482",
            usage="CC0-1.0",
            source="assets/sources/head.mesh",
            sourceSha256=digest(ASSETS / "sources" / "head.mesh"),
        ),
        scripts={str(f.relative_to(SCRIPTS)): digest(f) for f in sorted(SCRIPTS.rglob("*.py"))},
        assets=files,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--audio", action="store_true")
    mode.add_argument("--lighting", action="store_true")
    mode.add_argument("--crossing", action="store_true")
    mode.add_argument("--street", action="store_true")
    mode.add_argument("--generate", action="store_true")
    options = parser.parse_args()
    if not options.check:
        # Each Bun release can bundle a different gzip library, which changes the exported bytes.
        pinned = json.loads((GAME / "package.json").read_text())["packageManager"].removeprefix("bun@")
        installed = subprocess.run(["bun", "--version"], check=True, capture_output=True, text=True).stdout.strip()
        if installed != pinned:
            raise SystemExit(f"Rebuild assets with Bun {pinned}, not {installed}: bunx bun@{pinned} run assets")
    index = ASSETS / "manifest.json"
    blender = (os.getenv("BLENDER") or shutil.which("blender")
               or "/Applications/Blender.app/Contents/MacOS/Blender")
    base = [blender, "--background", "--factory-startup", "--disable-autoexec"]

    def lighting(staging):
        subprocess.run(["bun", SCRIPTS / "luxembourg.ts", staging / "luxembourg.bin.gz"], check=True)
        subprocess.run([*base, ASSETS / "blender/bus.blend", "--python-exit-code", "1",
                        "--python", SCRIPTS / "bus/lighting.py", "--", staging / "saloon.bin.gz"],
                       check=True, env=dict(os.environ, HOME=str(staging), BLENDER_USER_RESOURCES=str(staging)))

    if options.crossing or options.lighting or options.street:
        names = ("luxembourg.bin.gz", "saloon.bin.gz") if options.lighting else CROSSING
        if options.street:
            names += (STREET,)
        with tempfile.TemporaryDirectory() as tmp:
            staging = Path(tmp)
            for name in names:
                (staging / name).parent.mkdir(exist_ok=True)
            if options.lighting:
                lighting(staging)
            else:
                crossing(staging)
                if options.street:
                    street(staging)
            for name in names:
                shutil.copyfile(staging / name, PUBLIC / name)
        result = json.loads(index.read_text())
        result["scripts"]["build.py"] = digest(SCRIPTS / "build.py")
        if options.lighting:
            result["scripts"]["bus/lighting.py"] = digest(SCRIPTS / "bus/lighting.py")
        exports = {f"public/{name}" for name in names}
        old = [a for a in result["assets"] if a.get("export") not in exports]
        fresh = manifest(PUBLIC)
        if old != [a for a in fresh["assets"] if a.get("export") not in exports]:
            raise SystemExit("Unrelated asset changes. Check the full asset build.")
        result["assets"] = fresh["assets"]
        result["scripts"] = dict(sorted(result["scripts"].items()))
        index.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    elif options.audio:
        with tempfile.TemporaryDirectory() as tmp:
            staging = Path(tmp)
            env = dict(os.environ, WOOT_AUDIO_OUTPUT=tmp)
            for part in ("effects", "gutland", "line10", "monsoon"):
                subprocess.run([sys.executable, AUDIO / f"{part}.py"], env=env, check=True)
            cues = staging / "cues.json"
            exports = list(audio_files(staging, cues))
            shutil.copyfile(cues, AUDIO / "cues.json")
            cues.unlink()
            shutil.copytree(staging, PUBLIC / "audio", dirs_exist_ok=True)
        result = json.loads(index.read_text())
        result["audioInputs"] = audio_inputs()
        result["scripts"]["build.py"] = digest(SCRIPTS / "build.py")
        result["assets"] = [asset for asset in result["assets"]
                            if not asset.get("export", "").startswith("public/audio/")] + exports
        index.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    elif not options.check:
        with tempfile.TemporaryDirectory() as tmp:
            env = dict(os.environ, HOME=tmp, BLENDER_USER_RESOURCES=tmp)
            staging = Path(tmp)
            (staging / "models").mkdir()
            (staging / "textures").mkdir()
            for name in VEHICLES:
                scene = ASSETS / "blender" / f"{name}.blend"
                folder = "bangkok" if name in TRAFFIC else name
                if options.generate and folder in ("bus", "ducatij", "bangkok"):
                    generated = staging / f"{name}.blend"
                    subprocess.run([*base, "--python-exit-code", "1", "--python", str(SCRIPTS / folder / "model.py"),
                                    "--", str(generated)], check=True, env=env)
                    shutil.copyfile(generated, scene)
                elif options.generate:
                    subprocess.run(
                        [
                            *base,
                            "--python-exit-code",
                            "1",
                            "--python",
                            str(SCRIPTS / "vehicles.py"),
                            "--",
                            name,
                            str(scene),
                        ],
                        check=True,
                        env=env,
                    )
                subprocess.run(
                    [
                        *base,
                        str(scene),
                        "--python-exit-code",
                        "1",
                        "--python",
                        str(SCRIPTS / (f"{folder}/check.py" if folder in ("bus", "ducatij", "bangkok") else "export.py")),
                        "--",
                        str(Path(tmp) / f"{name}.glb"),
                    ],
                    check=True,
                    env=env,
                )
                glb = (staging / f"{name}.glb").read_bytes()
                (staging / "models" / f"{name}.glb.gz").write_bytes(
                    gzip.compress(glb, compresslevel=9, mtime=0)
                )
            face = staging / "passenger.bin"
            subprocess.run([*base, "--python-exit-code", "1", "--python", str(SCRIPTS / "people.py"),
                            "--", str(face)], check=True, env=env)
            (staging / "models" / "passenger.bin.gz").write_bytes(
                gzip.compress(face.read_bytes(), compresslevel=9, mtime=0)
            )
            for source, image, crop in practice_images(staging):
                subprocess.run(
                    ["cwebp", "-quiet", "-m", "6", "-q", "81", "-crop", *map(str, crop),
                     "-resize", "832", "640", str(GAME / source), "-o", str(image)],
                    check=True,
                )
            for name in BANGKOK:
                source = ASSETS / "textures" / f"{name}.png"
                dest = staging / "textures" / f"{name}.webp"
                subprocess.run(["cwebp", "-quiet", "-m", "6", "-q", "87", str(source), "-o", str(dest)],
                               check=True)
            for name, (key, channel, _, size, quality) in TEXTURES.items():
                source = ASSETS / "textures" / f"{key}_{channel}_1k.jpg"
                dest = staging / "textures" / f"{name}.webp"
                subprocess.run(
                    [
                        "cwebp",
                        "-quiet",
                        "-m",
                        "6",
                        "-q",
                        str(quality),
                        "-resize",
                        str(size),
                        str(size),
                        str(source),
                        "-o",
                        str(dest),
                    ],
                    check=True,
                )
            subprocess.run(
                ["bun", str(SCRIPTS / "bake.ts"), str(staging / "valley.bin.gz")],
                check=True,
            )
            lighting(staging)
            crossing(staging)
            street(staging)
            result = manifest(staging)
            for name in ("valley.bin.gz", "luxembourg.bin.gz", "saloon.bin.gz"):
                shutil.copyfile(staging / name, PUBLIC / name)
            for folder in ("models", "textures"):
                shutil.copytree(staging / folder, PUBLIC / folder, dirs_exist_ok=True)
            index.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    expected = manifest(PUBLIC)
    if json.loads(index.read_text()) != expected:
        raise SystemExit("Stale game assets. Check sources and rebuild with bun run assets.")
    registered = {item["export"] for item in expected["assets"] if "export" in item}
    deployed = {
        str(f.relative_to(GAME))
        for f in (GAME / "public").rglob("*")
        if f.is_file() and f.name != ".DS_Store"
    }
    if registered != deployed:
        raise SystemExit(f"Unexpected public assets: {registered ^ deployed}")
    for asset in expected["assets"]:
        name = asset.get("export", asset["source"])
        print(name, asset.get("triangles", 0), "triangles,", asset["bytes"], "shipped bytes")


if __name__ == "__main__":
    main()
