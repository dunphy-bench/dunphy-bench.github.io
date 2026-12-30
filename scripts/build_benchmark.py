"""Write assets/benchmark.js from the release: tier matrices, requirement examples and predicates.

    python scripts/build_benchmark.py /path/to/dunphy_data
"""
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
data = Path(sys.argv[1])
ROOM = {"LivingRoom": "living room", "Bedroom": "bedroom", "Kitchen": "kitchen", "Bathroom": "bathroom"}
room = lambda r: ROOM.get(r, r)


def plural(word, k):
    return word if k == 1 else word + ("es" if word.endswith(("s", "sh", "ch")) else "s")


def material(m):
    return re.sub(r"^TexturesCom_|_seamless_S", "", m)


def predicate(p):
    """A requirement's simulator predicate, in words."""
    t, a = p["type"], p["params"]
    rt = room(a.get("room_type", ""))
    k = a.get("k")
    return {
        "num_rooms_of_type_eq": lambda: f"exactly {k} {plural(rt, k)}",
        "num_rooms_of_type_gte": lambda: f"at least {k} {plural(rt, k)}",
        "total_floor_area_gte": lambda: f"total floor area of at least {a.get('threshold_m2', 0):g} m²",
        "room_area_gte": lambda: f"{rt} of at least {a.get('threshold_m2', 0):g} m²",
        "max_room_area_gte": lambda: f"largest {rt} of at least {a.get('threshold_m2', 0):g} m²",
        "room_has_window": lambda: f"a window in the {rt}",
        "total_windows_gte": lambda: f"at least {k} {plural('window', k)} in the house",
        "windows_in_room_gte": lambda: f"at least {k} {plural('window', k)} in the {plural(rt, 2)}",
        "has_object_type": lambda: f"a {a['object_type']}",
        "has_object_in_room": lambda: f"a {a['object_type']} in the {rt}",
        "object_count_gte": lambda: f"at least {k} {plural(a['object_type'], k)}",
        "rooms_adjacent": lambda: f"{room(a['room_type_1'])} connected to {room(a['room_type_2'])}",
        "room_has_n_connections_gte": lambda: f"{rt} with at least {k} door connections",
        "bedroom_not_adjacent_to": lambda: f"no bedroom next to the {rt}",
        "total_room_count_gte": lambda: f"at least {k} rooms",
        "floor_material_in_room": lambda: f"{material(a['material'])} floor in the {rt}",
        "wall_material_in_room": lambda: f"{material(a['material'])} walls" + (f" in the {rt}" if rt else ""),
        "ceiling_material": lambda: f"{material(a['material'])} ceiling",
    }[t]()


with ZipFile(data / "benchmark.zip") as z:
    tracks = {t: json.loads(z.read(f"test_1018/N1M19_{t}.json")) for t in ("explicit", "implicit")}


def pool_order(track, tier, instance):
    """House order of one recorded session, so labels A-T match what an agent saw."""
    with ZipFile(data / "claude_opus55" / "trajectories.zip") as z:
        name = next(n for n in z.namelist() if f"_{track}_{tier}_" in n and n.endswith(f"/{instance}/interaction.json"))
        return [e["env_id"] for e in json.loads(z.read(name))["env_pool"]]


case = next(i for i in tracks["explicit"] if i["instance_id"] == "exp_0006")
reqs = [r["id"] for r in case["requirements"]]
envs = {e["env_id"]: e for e in case["environments"]}
tiers = {}
for tier in ("easy", "medium", "hard"):
    order = pool_order("explicit", tier, "exp_0006")
    rows = []
    for label, env in zip("ABCDEFGHIJKLMNOPQRST", order):
        e = envs[env]
        assert e["is_golden"] or e["distractor_tier"] == tier
        rows.append([label, [int(r in e["satisfied_requirements"]) for r in reqs], int(e["is_golden"])])
    assert sum(r[2] for r in rows) == 1 and len(rows) == 20
    tiers[tier] = rows
hard_check = json.loads((ROOT / "assets/atlas/scenes.json").read_text())["houses"]
assert [h["met"] for h in hard_check] == [r[1] for r in tiers["hard"]], "scene and benchmark disagree"

out = {
    "instance": "exp_0006",
    "requirements": [{"text": r["text"], "category": r["category"], "predicate": predicate(r["predicate"])} for r in case["requirements"]],
    "tiers": tiers,
    "implicit": [{"text": r["text"], "category": r["category"], "predicate": predicate(r["implied_predicate"])}
                 for r in next(i for i in tracks["implicit"] if i["instance_id"] == "imp_0001")["requirements"]],
    "implicitInstance": "imp_0001",
    "predicateTypes": len({(r.get("predicate") or r["implied_predicate"])["type"] for t in tracks.values() for i in t for r in i["requirements"]}),
}
(ROOT / "assets" / "benchmark.js").write_text("window.DUNPHY_BENCH = " + json.dumps(out, ensure_ascii=False) + ";\n", encoding="utf-8")
print(out["predicateTypes"], "predicate types;", {t: [r[0] for r in rows if r[2]] for t, rows in tiers.items()})
for r in out["implicit"]: print(" ", r["category"], "|", r["text"][:70], "->", r["predicate"])
