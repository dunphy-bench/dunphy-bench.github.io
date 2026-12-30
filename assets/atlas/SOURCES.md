# House atlas

The 3D world follows one complete 192-turn Claude Opus 5.5 visit to twenty candidate houses: hard-tier explicit session `exp_0006`, multimodal Recent-50 memory with the retriever. `*-photo.jpg` and `*-map.jpg` are the original paired JPEGs from `claude_opus55/images/explicit_hard.zip`. Labels, turn ranges and camera poses come from the trajectory; requirement outcomes (`met`) come from `test_1018/N1M19_explicit.json` in `benchmark.zip`. [Dunphy release](https://huggingface.co/datasets/bx6d/n1m19-test1018-memory-tool-sweep)

`scenes.json` holds original ProcTHOR-10K geometry: floor polygons, walls, openings, object poses, and object bounding boxes from the ProcTHOR asset database. The generator checks room counts, extents and floor area against the release’s cached feature vectors. ProcTHOR-10K by Matt Deitke and colleagues, Apache License 2.0. [Source revision](https://github.com/allenai/procthor-10k/tree/439193522244720b86d8c81cde2e51e3a4d150cf) · [License](LICENSE-ProcTHOR.txt)

Furniture shapes, furniture colours and most wall colours are schematic. Twenty-one floor colours are based on medians measured in recorded frames of these houses, some adjusted for lighting; the rest follow the material name.

## Coordinates

Metres, centred on each house, x right and z down on the recorded map (Unity z negated). Headings are clockwise degrees from map-up. `trail` has one `[x, z, heading]` per recorded turn: use `trail[turn - startTurn]`. Walls are `[x0, z0, x1, z1, normalX, normalZ, bottom, top, colour, exterior]`, openings `[kind, x0, z0, x1, z1, bottom, top]`, objects `[type, x, y, z, heading, width, height, depth]` with the position at the box centre.

## Rebuild

`train.jsonl.gz` from the pinned revision (SHA-256 `ee3c4aa14b4d8f0895fecfb5fdaca59395427ca1018b2f9aeeedbc61e5824587`) and `procthor/databases/asset-database.json` from [allenai/procthor](https://github.com/allenai/procthor).

```sh
python scripts/build_scenes.py /path/to/dunphy_data /path/to/train.jsonl.gz /path/to/asset-database.json
```
