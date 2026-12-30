# Replay sources

Each video plays one recorded camera observation per turn at four turns per second. The map inset comes from the same turn. Each poster shows a selected frame from its video. The recorded action belongs to the house visible before that action executes.

| Replay | Model directory | Run directory | Instance | Poster turn |
| --- | --- | --- | --- | --- |
| The two-bedroom search | `claude_opus55` | `N1M19_explicit_hard_multimodal_recent50_retr_full` | `exp_0006` | 79 |
| Room for holiday cooking | `qwen38_27b` | `N1M19_implicit_medium_multimodal_recent50_both_full` | `imp_0004` | 21 |
| A near-miss decision | `gemma4_31b` | `N1M19_explicit_hard_multimodal_recent50_both_full` | `exp_0004` | 31 |
| Four bedrooms and a washing machine | `gpt61_sol` | `N1M19_explicit_easy_multimodal_recent50_both_full` | `exp_0002` | 24 |
| A kitchen for Sunday meal prep | `qwen3vl8b` | `N1M19_implicit_easy_text_recent50_both_full` | `imp_0003` | 22 |
| A big kitchen in a compact home | `glm46v_flash` | `N1M19_explicit_medium_multimodal_recent50_both_full` | `exp_0008` | 15 |
| A home for weekend bread workshops | `glm46v_fp8` | `N1M19_implicit_hard_text_recent50_retr_full` | `imp_0024` | 40 |
| The 490-square-meter search | `qwen38_flash_next_fp8` | `N1M19_explicit_medium_multimodal_recent50_both_full` | `exp_0003` | 19 |
| Room for a twenty-person book club | `gemma4_26b_a4b` | `N1M19_implicit_medium_zeroshot_sketch_full` | `imp_0023` | 95 |
| One bedroom for a board-game host | `qwen35_9b` | `N1M19_implicit_hard_multimodal_recent50_both_full` | `imp_0007` | 18 |
| Seven requirements, no memory | `claude_opus55` | `N1M19_explicit_hard_zeroshot_full` | `exp_0024` | 40 |
| Seven requirements, with memory | `claude_opus55` | `N1M19_explicit_hard_multimodal_recent50_both_full` | `exp_0024` | 50 |
| A near miss, no memory | `qwen38_27b` | `N1M19_explicit_hard_zeroshot_full` | `exp_0004` | 20 |
| A near miss, with memory | `qwen38_27b` | `N1M19_explicit_hard_multimodal_recent50_both_full` | `exp_0004` | 24 |
| Bread workshops, no memory | `qwen38_27b` | `N1M19_implicit_hard_zeroshot_full` | `imp_0024` | 30 |
| Bread workshops, with memory | `qwen38_27b` | `N1M19_implicit_hard_multimodal_recent50_both_full` | `imp_0024` | 16 |

The image archives contain paired `turn_NNNN_ego.jpg` and `turn_NNNN_map.jpg` frames. The accompanying trajectory archives provide actions and house labels in `interaction.json` and outcomes in `results.jsonl`. Requirements come from the matching instance in `benchmark.zip`. [Released dataset](https://huggingface.co/datasets/bx6d/dunphybench-agent-runs)

The six pair recordings were chosen from `results.jsonl`: hard-tier instances where the no-memory run picked a wrong house and the multimodal-memory run with both tools found the right one. Agent lines in `runs.js` are each run's `observation` on arriving at a house and its final `thoughts`, shortened.

To regenerate the videos, posters, and browser manifest, run `python scripts/replays.py /path/to/dunphy_data` (add `--reuse` to keep existing videos) from the website repository with Pillow installed and FFmpeg available on PATH.
