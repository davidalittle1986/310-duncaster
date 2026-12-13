# 3D viewer geometry tools (local only — not linked from the site)

`extract_plan.py` reads the architect's vector PDF (kept in iCloud `Arch Drawings/`, never committed)
and writes `data/floor-1.json` and `data/floor-2.json` for `viewer.html`.

```
python3 -m venv ~/duncaster-venv
~/duncaster-venv/bin/pip install pymupdf numpy scipy opencv-python-headless shapely
~/duncaster-venv/bin/python tools/extract_plan.py --debug /tmp/duncaster-debug
```

How it reads the plan (scale 1/4" = 1'-0", 18 PDF points per foot, both pages share one origin):
- 75% gray solid fill -> interior walls; 50% gray hatch -> exterior walls; black 1.42pt strips -> walls
- gaps between collinear wall pieces -> openings; thin parallel glass lines -> window, swing arcs -> door

Hand corrections live in `overrides.json` (all in viewer feet: x east, y south):
- `fixOpenings`: change/remove a detected opening by its midpoint (`type`, `sill`, `head`)
- `stairs`, `rails`, `voids`, `cabinets`, `finishes`, `extraSlabs` (veranda, porch), `start` (walk start)

Room names/positions come from `rooms.json` (copied from `js/config.js`); `frame` = fly-to extents.
`--debug` writes overlay PNGs of the extracted walls/openings on top of the drawing.

# Design page (design.html) build tools

Node tools live outside iCloud (no node_modules here), once:
```
mkdir -p ~/.cache/duncaster-tools && cd ~/.cache/duncaster-tools && npm init -y && npm i @gltf-transform/cli@4 ktx2-encoder sharp playwright-core
```
- `build_assets.mjs` — after each Blender export (`export_glb.py` writes `data/design/house.glb` + `lightmaps/`): makes
  `data/design/web/` (meshopt + gzip model with 128 px KTX2 textures, full-size KTX2 textures, lightmap atlas pages + `lm.json`).
- `make_normals.py` — normal maps for the fabric / oak tiles (`*_n.jpg`); run with the openhouse-3d venv.
- `bump.py` — stamps `design.html` and writes `js/design/assets.js` (content hashes, so the service worker can cache forever).
- `smoke_test.mjs` — headless Chrome at iPhone size: 2D, 3D, full textures, furniture bakes, Photo, service worker, budgets.
  Uses `smoke_scheme.json`, never the live database.
- `install_hooks.sh` — pre-commit runs `bump.py`; pre-push runs the smoke test (`SKIP_SMOKE=1 git push` to skip).
