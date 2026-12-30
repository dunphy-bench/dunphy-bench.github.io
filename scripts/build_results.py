"""Write assets/results.js from the released per-cell results (results_by_cell.csv).

    python scripts/build_results.py ../dunphy_data/results_by_cell.csv
"""
import csv
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "assets" / "results_by_cell.csv"
if source.resolve() != (ROOT / "assets" / "results_by_cell.csv").resolve():
    shutil.copy(source, ROOT / "assets" / "results_by_cell.csv")
rows = list(csv.DictReader(open(source, encoding="utf-8")))
keys = ["model", "memory", "tools", "track", "tier"]
values = {k: sorted({r[k] for r in rows}) for k in keys}
cells = [[values[k].index(r[k]) for k in keys] + [int(r["sessions"]), int(r["correct"])] for r in rows]
text = json.dumps({"keys": keys, "values": values, "cells": cells}, ensure_ascii=False, separators=(",", ":"))
(ROOT / "assets" / "results.js").write_text(f"window.DUNPHY_RESULTS = {text};\n", encoding="utf-8")
print(len(cells), "cells,", sum(c[-1] for c in cells), "correct of", sum(c[-2] for c in cells))
