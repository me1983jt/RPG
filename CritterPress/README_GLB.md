# Rigged 3D models (GLB) + on-device FRM rendering in Critter Press

> **color.pal is not bundled.** Import it in the app (More → Import color.pal) from your own Fallout 2 copy. It is stored only on that device. For the Python pipeline, set `COLOR_PAL`.

> The six extra body types (heavyset, elder, child, armored frame) are in `app/public/models/` alongside the original four (male/female civilian and plain bases). All ten use the same `CivRig` skeleton.

## What is here
| File | What | Size |
|---|---|---|
| out/MF3DCV.glb | Male civilian, bigger olive hood (approved look) | 2.0 MB |
| out/MFCIVF.glb | Female civilian (approved look) | 2.8 MB |
| out/MFBASM.glb | Plain base male, neutral grey shirt/trousers, for re-dressing later | 2.2 MB |
| out/MFBASF.glb | Plain base female, neutral grey shirt/jeans, for re-dressing later | 2.3 MB |
| app/public/models/fo2_render_setup.json | The Blender pipeline's iso camera, lights, anchor, post settings (glTF Y-up) | |
| (not shipped) fo2_timing.json | We do not ship vanilla-derived offset tables. fps/frames come from each GLB's clip extras; frame offsets default to zero (walk uses per-facing clips). | |

All ten use the same skeleton: `CivRig`, the MPFB2 "game_engine" rig with 53 bones (pelvis, spine_01-03, neck_01, head,
clavicle/upperarm/lowerarm/hand + fingers, thigh/calf/foot/ball). Clips made for one model play on the others.

### Clip naming (FO2 action codes)
- `AA`, `AB`, ... is the clip for that code. Frame i of the FRM sits at time i/10 s (`key_fps` = 10).
- `AB_NE`, `AB_E`, `AB_SE`, `AB_SW`, `AB_W`, `AB_NW` are per-facing versions. The walk's foot lock cancels the engine's
  per-facing frame offsets, so each facing has its own baked pose. When `<CODE>_<DIR>` exists the renderer uses it,
  otherwise it uses `<CODE>`. Only moving clips (walk, run, weapon walks) need per-facing versions.
- Scene extras `fo2` (JSON) hold the frames and fps per clip, plus `offsets: vanilla|zero`. With no shipped timing table, offsets default to zero unless a clip is marked `vanilla` *and* a local (user-supplied) timing file is present.

### Materials
Every material is baked (Cycles, diffuse colour) into one base-colour texture per mesh, on that mesh's own UVs
(JPEG 512-1024). Hair and eyebrows are PNG with alpha (alpha-clip). Plain-colour parts (cap, hood, hat, scarf) are
colour factors. This makes a re-skin a texture swap: replace `material.map` on a mesh in three.js, or re-bake in Blender.

## How the phone app makes FRMs (no server)
`src/lib/fo2-render/renderer.ts` (three.js 0.170):
1. Loads the GLB.
2. Sets up the exact Blender camera: orthographic, 25.4 deg, 448x704 = 56x88 sprite at 8x, the same ground-anchor snap.
3. Sets up the lights: key sun 3.8, fill 1.1, uniform world 0.42 x 0.55 as ambient (x pi, to match Cycles' units),
   and the key light's shadows.
4. Renders each facing with the model turned by the same angle as Blender (yaw = FO2 dir angle + 90 deg).
5. Makes a second pass that catches only the shadow (character invisible, ShadowMaterial ground, shadow sun),
   like Blender's shadow catcher.

`src/lib/fo2-render/post.ts` is a line-by-line port of post3d.py and clean_frm.py, plus frm.py's writer. It:
- downscales 8x8 with premultiplied alpha,
- applies unsharp 0.8 (sigma 0.7, scipy 'reflect'),
- quantizes in Lab with weights 0.8/1.15/1.15 to color.pal indices 1-227 (never 228-255; 0 = transparent),
- fills enclosed 1-2 px holes,
- adds the shadow index at a 0.42 threshold,
- crops each facing around the anchor,
- removes 8-connected specks under 4 px,
- writes the 62-byte big-endian header.

If a phone GPU can't render to float targets, it uses an 8-bit sRGB target instead. That was tested by forcing it
(`?byte=1`): the result is practically the same (dE 2.5 / 3.7, IoU 0.987 / 0.995 against Blender).

## Add a new model
1. Build it in Blender on the `CivRig` game_engine rig (MPFB2: `add_builtin_rig(..., "game_engine")`, rig object named
   `CivRig`). See scripts/build_base.py (about 40 lines).
2. Export it:
   `blender -b MY.blend --python scripts/export_glb.py -- '{"out":"/path/MYNAME.glb","name":"MYNAME"}'`
   This takes about 40 s. It bakes the textures, bakes the clips, and freezes the modifiers and shape keys.
3. In Critter Press, tap **Load .glb**, then **Make FRMs**. To bundle it, copy it into `app/public/models/` and add a line to
   `BUNDLED` in `src/components/model-home.tsx`.

## Add a new animation (e.g. run AT, punch AQ)
1. Write a Blender action module like `scripts/act_stand.py` or `scripts/act_walk_mocap.py`, with `NFRAMES` and
   `pose(ctl, frame, ppm, dir)`. `civlib.Ctl` gives IK feet, `aim()`, `rotate()` and `pelvis()`.
   - Mocap: `python3 scripts/civ3d.py mocap --bvh CLIP.bvh --out clip.cycle.json` extracts a loop-closed cycle from a CMU BVH.
     `act_walk_mocap.py` shows how to retarget it with foot locking against the vanilla offsets. Copy it for run (AT).
   - Hand-keyed: set poses per frame with `ctl.aim/rotate/foot`.
2. Add the clip to `CLIPS` in `glb/scripts/export_glb.py` (code, module, frames, which facings), plus its frames and fps
   in the `fo2` extras. Use fps/frame counts from fallout2-ce (art.cc) or the clip extras; do not commit vanilla-derived offset tables.
3. Re-export the GLBs. The app shows every 2-letter clip it finds as an action and makes an FRM for each one.

## Licences
- Body, skin, eyes, brows, hair, clothes, shoes: MakeHuman system assets / MPFB2, **CC0**.
- Hood, cap, hat, scarf, jacket shell: modelled here (original).
- Walk: **CMU Graphics Lab Motion Capture Database**, subject 08 trial 01. "This data is free for use in research and
  commercial projects worldwide." Requested credit: "The data used in this project was obtained from
  mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."
- three.js: MIT. Blender: GPL (used as a tool only; nothing GPL is shipped in the app).
- Vanilla Fallout 2 files are not included. You supply color.pal at runtime from your own copy. Walk clips use per-facing baked poses so they do not need a shipped offset table. No .dat is touched.

## MF3DCV unarmed review export

The Male civilian tile starts with the 18 unarmed and shared actions for
review. **Render unarmed review set** uses the original MFSKEL references
for frame counts, playback rates, action frames, and per-frame shifts.
RA and RB use the final rendered poses of BA and BB, respectively. The
export uses a wider canvas at the same pixel scale, and rejects clipped
renders and frames with missing transparency or reserved palette entries.
The other models' regular export path remains available.

The bundled MF3DCV GLB at branch parent 5186ec3 already identifies AT as
CMU 35_17 and includes six direction-specific run clips. No new motion
bake was done in this pass. Frame-zero grounding adjustments still need
visual verification. Keep the review export separate from a game patch
until the unarmed art is approved and tested.

**Render full game set** selects the 75 actions represented by the bundled
skeleton references, checks that the chosen GLB has every action, and uses
the references for timing and offsets. For each R-series action it renders
the final pose of the corresponding B-series action. If an action reaches
the canvas edge, the app retries it on a larger canvas at the same scale.
Failed actions are listed under More and in the exported ZIP. An incomplete
ZIP is a review artifact; use a complete, game-tested set for integration.
The unarmed review remains a separate button.
