# Blender / FRM pipeline (computer side)

These scripts build the rigged GLB models and (on a computer with Blender) can render actions to FRMs.

They do **not** ship Fallout 2 game files. `color.pal` must come from your own copy of the game.

## Required environment

- `COLOR_PAL` — path to your `color.pal` (768-byte Fallout 2 palette). Required by `post3d.py` and `preview3d.py`.
- `MH_ASSETS` — MakeHuman / MPFB2 asset root (for `build_base.py` and texture-path repair in `export_glb.py`).
- `GLB_TEX` — folder of the original grey clothing bake textures (for `build_base.py`).
- `FO2_CIV3D` — optional extra search root for repairing texture paths when exporting a .blend.
- `CIV_MOCAP` — optional path to a cycle JSON; defaults to `mocap/cmu_08_01_walk.cycle.json`.

## Typical commands

Build a plain base body in Blender (headless):

```
blender -b --python pipeline/build_base.py -- '{"gender":1,"out":"/tmp/base_m.blend"}'
```

Export a GLB (textures + AA/AB clips baked in; about 40 seconds):

```
blender -b MY.blend --python pipeline/export_glb.py -- '{"out":"/tmp/MYNAME.glb","name":"MYNAME","setup_json":"/tmp/fo2_render_setup.json"}'
```

Then copy the `.glb` into `app/public/models/` and add a line to `BUNDLED` in `app/src/components/model-home.tsx`.

## Scripts

| File | Role |
|---|---|
| `frm.py` | Read/write Fallout 2 `.FRM` / load a user-supplied palette |
| `post3d.py` | Downscale, sharpen, quantize, encode FRM (needs `COLOR_PAL`) |
| `clean_frm.py` | Remove tiny stray pixels from a finished FRM |
| `render_action.py` | Blender render of one action module to PNGs |
| `export_glb.py` | Bake materials and clips, write a phone-sized GLB |
| `build_base.py` | MakeHuman/MPFB2 plain male or female body on CivRig |
| `civlib.py` | Shared rig helpers, iso camera, lights |
| `act_stand.py` / `act_walk_mocap.py` / `act_walk.py` | Stand and walk clips |
| `mocap_cycle.py` / `mocap_extract.py` | CMU BVH → loop-closed cycle JSON |
| `cmp_browser.py` / `sbs_gif.py` / `preview3d.py` | Compare / preview FRMs (need `COLOR_PAL`) |

Walk motion uses CMU mocap clip 08_01 (see `mocap/` and `../LICENSES/CMU-MOCAP.txt`).
