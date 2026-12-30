"""Rebuild the website replays from the released trajectory and image archives.

Run with Python 3.10+, Pillow, and FFmpeg with libx264 on PATH:
    python scripts/replays.py ../dunphy_data
"""
import argparse
import json
import subprocess
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from PIL import Image, ImageOps


@dataclass(frozen=True)
class Episode:
    slug: str
    title: str
    model_dir: str
    model: str
    run: str
    instance: str
    poster_turn: int
    pair: str = ""


EPISODES = [
    Episode("two-bedrooms", "The two-bedroom search", "claude_opus55", "Claude Opus 5.5",
            "N1M19_explicit_hard_multimodal_recent50_retr_full", "exp_0006", 79),
    Episode("holiday-kitchen", "Room for holiday cooking", "qwen38_27b", "Qwen3.8-27B",
            "N1M19_implicit_medium_multimodal_recent50_both_full", "imp_0004", 21),
    Episode("near-miss", "A near-miss decision", "gemma4_31b", "Gemma-4-31B",
            "N1M19_explicit_hard_multimodal_recent50_both_full", "exp_0004", 31),
    Episode("four-bedrooms", "Four bedrooms and a washing machine", "gpt61_sol", "GPT-6.1 Sol",
            "N1M19_explicit_easy_multimodal_recent50_both_full", "exp_0002", 24),
    Episode("meal-prep", "A kitchen for Sunday meal prep", "qwen3vl8b", "Qwen3-VL-8B",
            "N1M19_implicit_easy_text_recent50_both_full", "imp_0003", 22),
    Episode("compact-layout", "A big kitchen in a compact home", "glm46v_flash", "GLM-4.6V-Flash",
            "N1M19_explicit_medium_multimodal_recent50_both_full", "exp_0008", 15),
    Episode("bread-workshop", "A home for weekend bread workshops", "glm46v_fp8", "GLM-4.6V (FP8)",
            "N1M19_implicit_hard_text_recent50_retr_full", "imp_0024", 40),
    Episode("floor-area", "The 490-square-meter search", "qwen38_flash_next_fp8", "Qwen3.8-Flash-Next (FP8)",
            "N1M19_explicit_medium_multimodal_recent50_both_full", "exp_0003", 19),
    Episode("book-club", "Room for a twenty-person book club", "gemma4_26b_a4b", "Gemma-4-26B-A4B",
            "N1M19_implicit_medium_zeroshot_sketch_full", "imp_0023", 95),
    Episode("game-night", "One bedroom for a board-game host", "qwen35_9b", "Qwen3.5-9B",
            "N1M19_implicit_hard_multimodal_recent50_both_full", "imp_0007", 18),
    # Pairs: the same instance and model, without and with memory.
    Episode("opus-blind", "Seven requirements, no memory", "claude_opus55", "Claude Opus 5.5",
            "N1M19_explicit_hard_zeroshot_full", "exp_0024", 40, "opus"),
    Episode("opus-memory", "Seven requirements, with memory", "claude_opus55", "Claude Opus 5.5",
            "N1M19_explicit_hard_multimodal_recent50_both_full", "exp_0024", 50, "opus"),
    Episode("qwen-blind", "A near miss, no memory", "qwen38_27b", "Qwen3.8-27B",
            "N1M19_explicit_hard_zeroshot_full", "exp_0004", 20, "qwen"),
    Episode("qwen-memory", "A near miss, with memory", "qwen38_27b", "Qwen3.8-27B",
            "N1M19_explicit_hard_multimodal_recent50_both_full", "exp_0004", 24, "qwen"),
    Episode("bread-blind", "Bread workshops, no memory", "qwen38_27b", "Qwen3.8-27B",
            "N1M19_implicit_hard_zeroshot_full", "imp_0024", 30, "bread"),
    Episode("bread-memory", "Bread workshops, with memory", "qwen38_27b", "Qwen3.8-27B",
            "N1M19_implicit_hard_multimodal_recent50_both_full", "imp_0024", 16, "bread"),
]
FPS = 4
CAMERA_SIZE = (640, 480)
OUT = Path(__file__).resolve().parents[1] / "assets" / "runs"
MOTION = {
    "MoveAhead": "Move forward", "MoveBack": "Move back",
    "MoveLeft": "Step left", "MoveRight": "Step right",
    "RotateLeft": "Turn left", "RotateRight": "Turn right",
    "LookUp": "Look up", "LookDown": "Look down",
}


def house(label):
    return label.removeprefix("Env ")


def action_label(turn):
    action = turn["parsed"]
    detail = action["action_detail"]
    kind = action["action_type"]
    if kind == "SwitchEnvAction":
        dest = turn["execution"].get("new_env_label")
        return f"Switch to house {house(dest)}" if dest else "Switch house"
    if kind == "SubmitAction":
        return f"Submit house {house(detail)}"
    if kind == "ToolCallAction":
        return {"sketchpad": "Update sketchpad", "retriever": "Search memory"}[detail]
    if kind == "NavigateAction":
        label = MOTION.get(detail, detail)
        if not turn["execution"]["success"]:
            label += " (blocked)"
        return label
    if kind == "parse_error":
        return "Unparsed response"
    raise ValueError(f"Unknown recorded action {kind}")


def clip(text, limit=170):
    """First sentences of an agent's own line, cut at a sentence end where possible."""
    text = " ".join(str(text or "").split())
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("; "))
    return cut[:end + 1] if end > 60 else cut.rsplit(" ", 1)[0] + "…"


def visits(turns):
    """Contiguous runs of turns spent in one house: [house, first turn, last turn]."""
    out = []
    for t in turns:
        h = house(t["env_label"])
        if out and out[-1][0] == h:
            out[-1][2] = t["turn"]
        else:
            out.append([h, t["turn"], t["turn"]])
    return out


def notes(turns):
    """The agent's own words at each house arrival and at the final decision."""
    picked, seen = [], None
    for t in turns:
        parsed = t["parsed"] or {}
        h = house(t["env_label"])
        last = t is turns[-1]
        if h != seen or last:
            line = parsed.get("thoughts") if last else parsed.get("observation") or parsed.get("thoughts")
            if line:
                picked.append([t["turn"], h, clip(line, 240 if last else 170)])
            seen = h
    return picked


def read_image(archive, name):
    with Image.open(BytesIO(archive.read(name))) as image:
        return image.convert("RGB")


def encode(episode, data_dir, output, reuse=False):
    model_dir = data_dir / episode.model_dir
    run_path = f"{episode.model_dir}/{episode.run}"
    instance_path = f"{run_path}/{episode.instance}"
    with ZipFile(model_dir / "trajectories.zip") as records:
        log = json.loads(records.read(f"{instance_path}/interaction.json"))
        results = map(json.loads, records.read(f"{run_path}/results.jsonl").splitlines())
        result = next(row for row in results if row["instance_id"] == episode.instance)
    track, tier = result["track"], result["tier"]
    with ZipFile(data_dir / "benchmark.zip") as benchmark:
        instances = json.loads(benchmark.read(f"test_1018/N1M19_{track}.json"))
        case = next(item for item in instances if item["instance_id"] == episode.instance)
    turns = log["turns"]
    if len(turns) != result["total_steps"]:
        raise ValueError("Replay and results disagree on turn count")
    filename = f"{episode.slug}.mp4"
    poster = f"{episode.slug}.jpg"
    args = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "640x480", "-r", str(FPS),
        "-i", "pipe:0", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-pix_fmt", "yuv420p", "-threads", "2", "-g", str(FPS * 2),
        "-movflags", "+faststart", str(output / filename),
    ]
    if reuse and (OUT / filename).exists() and (OUT / poster).exists():
        pass
    else:
        render(episode, model_dir, instance_path, track, tier, turns, output, args, poster)
    return describe(episode, log, result, case, turns, filename, poster, track, tier)


def render(episode, model_dir, instance_path, track, tier, turns, output, args, poster):
    with ZipFile(model_dir / "images" / f"{track}_{tier}.zip") as images:
        with subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
            for index, turn in enumerate(turns, start=1):
                if turn["turn"] != index:
                    raise ValueError("Replay turns must be sequential")
                prefix = f"{instance_path}/images/turn_{index:04d}"
                camera = read_image(images, prefix + "_ego.jpg")
                if camera.size != CAMERA_SIZE:
                    raise ValueError(f"Unexpected camera dimensions {camera.size}")
                minimap = read_image(images, prefix + "_map.jpg")
                minimap.thumbnail((128, 128), Image.Resampling.LANCZOS)
                inset = ImageOps.expand(minimap, 2, "#263348")
                camera.paste(inset, (camera.width - inset.width - 12, 12))
                if index == episode.poster_turn:
                    camera.save(output / poster, quality=92, optimize=True)
                encoder.stdin.write(camera.tobytes())
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError(f"Video encoding failed for {episode.slug}")


def describe(episode, log, result, case, turns, filename, poster, track, tier):
    gold = next(env for env in log["env_pool"] if env["env_id"] == result["golden_env_id"])
    tool_names = {"sketchpad": "Sketchpad", "retriever": "Retriever"}
    memory = "No history"
    if log["agent_class"] != "MemorylessAgent":
        config = log["agent_cfg"]
        memory = f"{config['memory_type'].capitalize()} Recent-{config['max_history_turns']}"
    return {
        "slug": episode.slug, "title": episode.title, "model": episode.model,
        "track": track, "tier": tier, "instance": episode.instance,
        "memory": memory,
        "tools": " + ".join(tool_names[t] for t in log["agent_tools"]),
        "steps": len(turns), "housesVisited": result["total_envs_visited"],
        "correct": result["is_correct"], "chosen": house(result["chosen_env_label"]),
        "golden": house(gold["env_label"]), "matched": result["chosen_sat_count"],
        "requirements": [r["text"] for r in case["requirements"]],
        "frames": [{"house": house(t["env_label"]), "action": action_label(t)} for t in turns],
        "visits": visits(turns), "notes": notes(turns), "pair": episode.pair,
        "fps": FPS, "posterTurn": episode.poster_turn,
        "video": f"assets/runs/{filename}", "poster": f"assets/runs/{poster}",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data_dir", type=Path)
    parser.add_argument("--reuse", action="store_true", help="keep videos that already exist")
    options = parser.parse_args()
    data = options.data_dir
    OUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=OUT) as directory:
        staging = Path(directory)
        catalog = [encode(episode, data, staging, options.reuse) for episode in EPISODES]
        manifest = json.dumps(catalog, ensure_ascii=False, indent=2)
        (staging / "runs.js").write_text(f"window.DUNPHY_RUNS = {manifest};\n", encoding="utf-8")
        for artifact in staging.iterdir():
            artifact.replace(OUT / artifact.name)


if __name__ == "__main__":
    main()
