# DunphyBench project website

A static research site for *DunphyBench: Toward Long-Horizon Embodied Decision-Making with Multimodal Memory Management*. It follows the paper's argument in six numbered chapters, each with one interactive figure. A section rail on the left keeps them in reach.

| Chapter | Interactive piece |
| --- | --- |
| 01 Task | The 20 real houses of `exp_0006` in 3D. Click a house (or its row) and its judgments fill a house-by-requirement grid. |
| 02 Benchmark | Verifiable requirements with their predicates; implicit statements that reveal the predicate they imply; the same golden house against easy, medium and hard distractors. |
| 03 Finding | Fine-Grained Decision Accuracy (hard tier) per model with people as reference, by track; accuracy by tier; a heat map of all 120 configurations. |
| 04 Diagnosis | What memory buys, tool gains by memory setting, the window sweep, where the deciding evidence was, the 96% oracle, and three synced no-memory and memory pairs. |
| 05 MeMento | Select, integrate, organize; a memory row of evidence-state tokens you can change; results against baselines, across backbones, and ablations. |
| 06 Recordings | A player with session lane and the agent's own lines, and a filterable table of all 16 recordings. |

Earlier URLs (`atlas.html`, `challenge.html`, `replays.html`, `results.html`, `study.html`) forward to their chapters.

## Where the numbers come from

- Computed in the browser from `assets/results_by_cell.csv` (via `assets/results.js`): every model accuracy, the hard-tier means and best settings, tier curves, the heat map, memory and tool gains. They reproduce the paper's figures (for example 50.0 and 45.2 mean, 60.0 and 56.0 best on the hard tier).
- Copied from the paper: people (95.0, 91.7, 98.3), the R and M scaling, the window sweep, where the evidence was, the oracle 96.0, and all MeMento tables.
- `assets/benchmark.js` (built from `benchmark.zip`): requirements, predicates and the three tier matrices of `exp_0006`.

## Code layout

- `index.html`, `style.css`: the page and its only stylesheet.
- `app.js`: all chapter figures, session lanes, pairs and the player. Reads `assets/runs/runs.js`, `assets/results.js` and `assets/benchmark.js`.
- `hero.js` + `houses3d.js`: the opening scene and its judgment grid (the grid also works without WebGL). Houses are built from `assets/atlas/scenes.json`; furniture is schematic, scaled to each asset's real bounding box.
- `assets/vendor/three.min.js`: three.js r187, tree-shaken to the classes used (MIT, license alongside). It has no `PointLight` or `Clock`.

Without WebGL the opening shows `assets/poster.webp`. Motion is off under `prefers-reduced-motion`.

## Rebuilding the data

```sh
# videos, posters and assets/runs/runs.js (Pillow + FFmpeg with libx264); --reuse keeps existing videos
python scripts/replays.py /path/to/dunphy_data --reuse
# assets/results.js and assets/results_by_cell.csv
python scripts/build_results.py /path/to/dunphy_data/results_by_cell.csv
# assets/benchmark.js
python scripts/build_benchmark.py /path/to/dunphy_data
```

`scripts/replays.py` lists every recording (model, run, instance, poster turn, pair key) and reads single entries from the release zips without extracting them.

## Local preview

```sh
python3 -m http.server 8000
```

## GitHub Pages

Push to `main` and choose **GitHub Actions** under **Settings → Pages**. All URLs are relative.

## Sources

- Houses: [atlas sources](assets/atlas/SOURCES.md). ProcTHOR-10K, Apache License 2.0.
- Recordings: [replay sources](assets/runs/SOURCES.md) and `scripts/replays.py`.
- Results: `assets/results_by_cell.csv`, the per-cell release of the [dataset](https://huggingface.co/datasets/bx6d/dunphybench-agent-runs).
- Human, scaling, window, evidence and MeMento numbers: the manuscript.
- Chakra Petch, self-hosted under the SIL Open Font License (`assets/fonts/`).
