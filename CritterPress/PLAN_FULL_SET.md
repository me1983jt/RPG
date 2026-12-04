# Plan: one shared rig with every FO2 action, re-skinned from a picture, rendered in Critter Press

## Already built for this
- The same `CivRig` (53 bones) on every model. Clips are named by FO2 code (`AA`, `AT`, `HJ`, `BA`...), with optional
  `<CODE>_<DIR>` per-facing versions. The renderer finds any 2-letter clip and makes its FRM. Timing for all 126
  vanilla codes is in `fo2_timing.json`.
- Materials are one base-colour texture per mesh, so a picture re-skin is a texture or colour swap before rendering.
  The picture becomes clothing colour on the 3D model, never paint over 2D frames.

## Still to build
1. **An animation library GLB** (`MF_ANIMS.glb`): the rig plus every clip, with no mesh. Each model is exported with its
   own copy of the clips (baked per body, so feet stay planted for that leg length). The library is what the clips are
   authored and kept in.
2. **Weapon props**: one mesh per weapon set D-M, parented to `hand_r` (`prop_D` ... `prop_M`). The renderer shows only
   the prop for the set being rendered, because Fallout bakes the weapon into the sprite. Source: CC0 packs
   (Quaternius / Kenney / Poly Pizza CC0 only) or simple modelled ones.
3. **On-device re-skin**:
   - Ship UV class masks per garment (coat/shirt/jeans/boots/cap/hair). These already exist for MF3DCV as
     tex/cs05_cls.npy.
   - Port `picture_colours()` and `recolor.py` to TS, then tint each class region of the baked texture to the
     picture's colours.
   - Retexture before rendering.
   - Re-shaping clothes, such as a longer coat or a hood, stays a Blender job.

## Which source covers which codes
CMU = CMU mocap database (free for commercial use, credit requested). "Hand" = keyframed in Blender with the
civlib IK helpers. That's quick for short, readable poses.

| Codes | What | Source |
|---|---|---|
| AA stand (vanilla: 12-frame idle) | idle sway | CMU standing/idle trial if one fits; else hand (breathing + weight shift) |
| AB walk | done | CMU 08_01 |
| AT run | run | CMU subject 09 (run trials), retargeted like the walk, per-facing clips |
| AQ punch, AR kick | unarmed attacks | CMU boxing / martial-arts trials (check the subject index for the exact trial); else hand |
| AS throw | throw | CMU throwing trial if one fits; else hand |
| AK pick up, AL use | hands to the ground / waist | hand (IK hands to target) |
| AN dodge, AO hit front, AP hit back | 6-8 frame reactions | hand |
| AE climb ladder | climb | hand (IK hands/feet to rungs) |
| CH, CJ get up from back / front | get-ups | CMU get-up trial if one fits; else hand |
| D-M x A stand, B walk | weapon idle/walk | walk = CMU 08_01 legs + hand-posed arms holding the prop (layered); stand = hand |
| D-M x C take out, D put away | draw / holster | hand |
| D,E,F,G x E/F/G/M parry, thrust, swing, (throw) | melee | hand (CMU only if a usable swing exists) |
| H-M x H aim, I unaim, J single, K burst, L continuous | firearms | hand (few poses, recoil on the fire frames) |
| BA fall back, BB fall front | knockdowns | hand, or Blender rigid-body ragdoll baked to the rig |
| BD big hole, BE charred, BF chunks, BG autofire dance, BH electrify, BI sliced, BJ burned, BK/BL/BM to nothing, BN fire dance, BO/BP blood | deaths | hand motion + per-death effects (mesh swap/cut, char texture, particles to dust). These are the slowest |
| R* | dead, last frame | rendered from the last frame of the matching B* clip (free) |
| AC/AD/AF/AG-AJ | jump/fall/stairs | not in vanilla HMJMPS (the engine doesn't use them for humans); skip |

## Rough time (agent work, not counting Justin's review)
- Animation library + per-facing export for moving clips + prop slots in renderer/exporter: 2-3 h
- Unarmed AA idle, AT, AK, AL, AN, AO, AP, AQ, AR, AS, AE, CH, CJ: 6-9 h
- Weapon sets D-M (82 codes, many share templates: stand/walk/draw/holster per set, aim/fire per gun type) + 10 props: 12-18 h
- Deaths BA-BP (14) + R*: 8-12 h (effects deaths are the long tail)
- On-device picture re-skin: 3-4 h
- **Total: about 30-45 h of build time**, best done in batches with a GIF check after each batch (unarmed -> pistol set ->
  other weapons -> deaths).
- Rendering the full set: 126 codes, 6,432 frames over 6 facings.
  - Box (headless Chrome, software GL): about 0.15 s per frame, so about 16 min.
  - Mid-range Android phone (estimate only, not tested): about 0.1-0.3 s per frame, so 11-32 min per character.
  - Blender/Cycles on the box: about 3 s per frame (walk_hood6: 48 frames in 139 s), so about 5.4 h. The on-device path is about 20x faster.
