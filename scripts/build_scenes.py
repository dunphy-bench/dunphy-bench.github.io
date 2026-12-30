"""Build assets/atlas/scenes.json: the 20 candidate houses of session exp_0006 as metric 3D scenes.

python scripts/build_scenes.py DUNPHY_DATA PROCTHOR_TRAIN_GZ ASSET_DATABASE_JSON

Every wall, opening, object box, requirement outcome and agent pose comes from the sources.
Coordinates are metres, centred on each house, x right and z towards the viewer (Unity z is negated).
"""

import argparse
from collections import Counter
import gzip
import json
from math import hypot
from pathlib import Path
from zipfile import ZipFile

MODEL = "claude_opus55"
INSTANCE = "exp_0006"
SESSION = f"{MODEL}/N1M19_explicit_hard_multimodal_recent50_retr_full/{INSTANCE}"
OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "atlas"
# An informative recorded camera turn in houses where the agent paused to explore.
VIEW_TURNS = {"E": 10, "H": 45, "N": 130, "P": 156, "S": 189}
ROOM = {"Bathroom": "bathroom", "Bedroom": "bedroom", "LivingRoom": "living", "Kitchen": "kitchen"}

# Median floor colours measured in recorded first-person frames of these houses.
MEASURED = {
    "WoodFloorsCrossREDGlossy": "#947661", "WoodFineDarkFloorsRedNRM": "#815b55", "GreyFloor 1": "#7d828e",
    "GreyFloor": "#b5b8c3", "DarkWoodSmooth2": "#3b3f51", "OrangeCabinet": "#f0a04c", "WoodFloorsCrossRED": "#b77f6a",
    "LightWoodCounters4": "#9b7c74", "WhiteWood": "#c6c7cd", "WornWood": "#7d6e6c", "WoodGrain_Brown": "#8f8783",
    "TexturesCom_WoodFine0038_1_seamless_S_dark": "#a8755f", "TexturesCom_WoodFine0050_1_seamless_S_white": "#c4dbd7",
    "PureBlack_Wood": "#313648", "TexturesCom_WoodFine0031_1_seamless_S": "#97817a", "WoodGrain_Tan": "#c6aa9f",
    "BedroomFloor1": "#c0a3a4", "LightWoodCounters 1": "#a09a88", "WoodFloorsCross": "#cb9e7f",
    "WhiteWood1": "#dfe1ee", "RobinEgg": "#599cbb",
}
# Schematic colours for finishes that no sampled frame shows, matched on the material name.
BY_NAME = [
    ("white", "#e3e0da"), ("cream", "#e6d6b8"), ("pale", "#d9c3a5"), ("black", "#33343c"), ("dark", "#5a4440"),
    ("grey", "#a7abb3"), ("orange", "#dd9552"), ("red", "#a5644f"), ("light", "#cfae87"), ("rich", "#96653f"),
    ("brown", "#8a6650"), ("tan", "#c8a988"), ("wicker", "#c9a877"), ("wood", "#b98a62"),
]
WALL_BY_NAME = [
    ("white", "#eeece6"), ("eggshell", "#ece2cf"), ("yellow", "#ead08a"), ("orangedry", "#e2a877"), ("redwall", "#b9564b"),
    ("red", "#a9604f"), ("brickwhite", "#e6e3dc"), ("subway", "#e6e9e8"), ("turquoise", "#79bdb8"), ("tan", "#d8c2a2"),
    ("beige", "#dfcfb4"), ("cream", "#e6dcc6"), ("brown", "#a98a72"), ("dark", "#5d6067"), ("grey", "#aeb3b8"),
    ("glass", "#9fc3c4"), ("marble", "#dcd9d4"), ("concrete", "#b5b5b1"), ("tile", "#d3d8d6"), ("pvc", "#e4e6e4"),
    ("brick", "#b07a63"), ("fireplace", "#9c7a68"), ("fabric", "#b7aea0"),
]


def named(name, table, default):
    low = name.lower().replace(" ", "")
    return next((color for key, color in table if key in low), default)


def floor_color(name):
    return MEASURED.get(name) or named(name, BY_NAME, "#c9b093")


def wall_color(material):
    color = material.get("color")
    if color:
        # Lift very dark paint so the model stays legible on a white page.
        return "#" + "".join(f"{round(255 * (color[c] * .86 + .14)):02x}" for c in "rgb")
    return named(material["name"], WALL_BY_NAME, "#e2dccf")


def inside(x, z, polygon):
    hit = False
    for a, b in zip(polygon, polygon[-1:] + polygon[:-1]):
        if (a["z"] > z) != (b["z"] > z) and x < (b["x"] - a["x"]) * (z - a["z"]) / (b["z"] - a["z"]) + a["x"]:
            hit = not hit
    return hit


def area(polygon):
    return abs(sum(a["x"] * b["z"] - b["x"] * a["z"] for a, b in zip(polygon, polygon[1:] + polygon[:1]))) / 2


def make_scene(scene, features, observations, boxes):
    points = [p for room in scene["rooms"] for p in room["floorPolygon"]]
    xs, zs = [p["x"] for p in points], [p["z"] for p in points]
    width, depth = max(xs) - min(xs), max(zs) - min(zs)
    cx, cz = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    if Counter(r["roomType"] for r in scene["rooms"]) != features["room_type_counts"]:
        raise ValueError(f"Room count mismatch for {features['house_index']}")
    if max(abs(width - features["bbox"]["width"]), abs(depth - features["bbox"]["depth"])) > .02:
        raise ValueError(f"Floor extent mismatch for {features['house_index']}")
    if abs(sum(area(r["floorPolygon"]) for r in scene["rooms"]) - features["total_floor_area"]) > .2:
        raise ValueError(f"Floor area mismatch for {features['house_index']}")

    def flat(x, z):
        return [round(x - cx, 3), round(cz - z, 3)]

    rooms = [{"kind": ROOM[r["roomType"]], "area": round(area(r["floorPolygon"]), 1),
              "material": r["floorMaterial"]["name"], "color": floor_color(r["floorMaterial"]["name"]),
              "polygon": [flat(p["x"], p["z"]) for p in r["floorPolygon"]]} for r in scene["rooms"]]

    by_id = {w["id"]: w for w in scene["walls"]}
    openings = []
    for kind, items in (("window", scene["windows"]), ("door", scene["doors"])):
        for item in items:
            a, b = by_id[item["wall0"]]["polygon"][:2]
            length = hypot(b["x"] - a["x"], b["z"] - a["z"])
            ux, uz = (b["x"] - a["x"]) / length, (b["z"] - a["z"]) / length
            ends = sorted(p["x"] for p in item["holePolygon"])
            ys = sorted(p["y"] for p in item["holePolygon"])
            openings.append({"kind": kind, "a": (a["x"] + ux * ends[0], a["z"] + uz * ends[0]),
                             "b": (a["x"] + ux * ends[-1], a["z"] + uz * ends[-1]), "y": (ys[0], ys[-1])})

    walls = []
    for wall in scene["walls"]:
        a, b = wall["polygon"][:2]
        height = max(p["y"] for p in wall["polygon"])
        dx, dz = b["x"] - a["x"], b["z"] - a["z"]
        length = hypot(dx, dz)
        if length < 1e-4:
            continue
        ux, uz = dx / length, dz / length
        nx, nz = -uz, ux
        mx, mz = (a["x"] + b["x"]) / 2, (a["z"] + b["z"]) / 2
        outside = "exterior" in wall["id"]
        here = any(inside(mx + nx * .05, mz + nz * .05, r["floorPolygon"]) for r in scene["rooms"]
                   if outside or r["id"] == wall["roomId"])
        if here == outside:
            nx, nz = -nx, -nz
        cuts = []
        for o in openings:
            if max(abs(ux * (p[1] - a["z"]) - uz * (p[0] - a["x"])) for p in (o["a"], o["b"])) > .02:
                continue
            t = sorted((p[0] - a["x"]) * ux + (p[1] - a["z"]) * uz for p in (o["a"], o["b"]))
            if t[1] > .01 and t[0] < length - .01:
                cuts.append((max(0, t[0]), min(length, t[1]), o))
        color = "#f3f1ec" if outside else wall_color(wall["material"])

        def emit(s, e, y0, y1):
            if e - s > .01 and y1 - y0 > .01:
                walls.append([*flat(a["x"] + ux * s, a["z"] + uz * s), *flat(a["x"] + ux * e, a["z"] + uz * e),
                              round(nx, 2), round(-nz, 2), round(y0, 2), round(y1, 2), color, int(outside)])
        left = 0
        for s, e, o in sorted(cuts, key=lambda c: c[0]):
            emit(left, s, 0, height)
            emit(max(left, s), e, 0, o["y"][0])
            emit(max(left, s), e, o["y"][1], height)
            left = max(left, e)
        emit(left, length, 0, height)

    objects = []

    def add(item, top):
        kind, box = boxes[item["assetId"]]
        p = item["position"]
        if top or max(box.values()) > .14:
            x, z = flat(p["x"], p["z"])
            objects.append([kind, x, round(p["y"], 3), z, round(item["rotation"]["y"] % 360, 1),
                            round(box["x"], 2), round(box["y"], 2), round(box["z"], 2)])
        for child in item.get("children", []):
            add(child, False)
    for item in scene["objects"]:
        add(item, True)

    trail = []
    for turn in observations:
        pose = turn["sim"]["agent"]
        trail.append([*flat(pose["x"], pose["z"]), round(pose["rot_y"] % 360)])
    return {"size": [round(width, 2), round(depth, 2)], "area": features["total_floor_area"], "rooms": rooms, "walls": walls,
            "openings": [[o["kind"], *flat(*o["a"]), *flat(*o["b"]), round(o["y"][0], 2), round(o["y"][1], 2)] for o in openings],
            "objects": objects, "trail": trail}


def build(data_dir, train_file, asset_file):
    boxes = {a["assetId"]: (kind, a["boundingBox"])
             for kind, items in json.loads(asset_file.read_text()).items() for a in items}
    with ZipFile(data_dir / MODEL / "trajectories.zip") as archive:
        log = json.loads(archive.read(f"{SESSION}/interaction.json"))
    by_env = {entry["env_id"]: entry for entry in log["env_pool"]}
    with ZipFile(data_dir / "benchmark.zip") as archive:
        problem = next(p for p in json.loads(archive.read("test_1018/N1M19_explicit.json")) if p["instance_id"] == INSTANCE)
        features = {e["house_index"]: e for e in json.loads(archive.read("test_1018/cache/feature_vectors_train.json"))}
    selected = {e["house_index"]: e for e in problem["environments"] if e["env_id"] in by_env}
    with gzip.open(train_file, "rt") as stream:
        scenes = {i: json.loads(line) for i, line in enumerate(stream) if i in selected}
    if len(scenes) != 20:
        raise ValueError("Expected source geometry for all 20 candidate houses")
    ids = [r["id"] for r in problem["requirements"]]
    houses = []
    with ZipFile(data_dir / MODEL / "images" / "explicit_hard.zip") as archive:
        for i, truth in selected.items():
            name = by_env[truth["env_id"]]["env_label"].removeprefix("Env ")
            observations = [t for t in log["turns"] if t["env_id"] == truth["env_id"]]
            turns = [t["turn"] for t in observations]
            if turns != list(range(turns[0], turns[-1] + 1)):
                raise ValueError(f"Non-contiguous visit to house {name}")
            view = VIEW_TURNS.get(name, turns[0])
            if set(truth["satisfied_requirements"]) | set(truth["failed_requirements"]) != set(ids):
                raise ValueError(f"Incomplete requirement outcomes for house {name}")
            for key, stream in (("photo", "ego"), ("map", "map")):
                (OUTPUT / f"{name.lower()}-{key}.jpg").write_bytes(
                    archive.read(f"{SESSION}/images/turn_{view:04}_{stream}.jpg"))
            houses.append({"label": name, "startTurn": turns[0], "endTurn": turns[-1], "turn": view,
                           "met": [int(r in truth["satisfied_requirements"]) for r in ids],
                           **make_scene(scenes[i], features[i], observations, boxes)})
    houses.sort(key=lambda h: h["startTurn"])
    out = {"instance": INSTANCE, "requirements": [r["text"] for r in problem["requirements"]], "houses": houses}
    (OUTPUT / "scenes.json").write_text(json.dumps(out, separators=(",", ":")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("data_dir", "train_file", "asset_file"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    build(args.data_dir, args.train_file, args.asset_file)
