# MFSKEL skeleton FRMs + Critter Press GLB clips (Maine Frozen Wasteland)

Wireframe skeleton FRMs (bones, joint markers, simple weapon outline) built on one reusable skeleton, **CivRig**
(MPFB2 "game_engine" rig, 53 bones), with the same iso camera as the Critter Press body GLBs. Each FRM is one action with
all 6 directions (order NE, E, SE, SW, W, NW). Base name `MFSKEL` + FO2 code. Original work; vanilla Fallout 2 was used only
for timing numbers, frame counts, frame offsets and codes (no vanilla pixels, palette or .dat content is in this folder).
Built Dec 10, 2026. **Nothing here has been tested in game.**

Contact sheets: `MFSKEL_contact_sheet_E/SE.png` (batch 1), `MFSKEL_deaths_contact_sheet_E/SE.png` (batch 2),
`MFSKEL_weapons_contact_sheet_E/SE.png` (batch 3).

## Codes per batch (75 FRMs)
**Batch 1: unarmed + long gun**
- Unarmed (A): AA stand, AB walk, AT run, AK pick up, AL use, AN dodge, AQ punch, AR kick, AS throw, AE climb ladder.
- Shared by every weapon family (the engine always uses the A/B/C letters for these): AO / AP hit front / back,
  BA / BB fall back / front, RA / RB dead (last frame of BA / BB), CH prone to standing, CJ back to standing.
- J long gun (engine shotgun slot, letter J; the Moosehead rifle, proto 532, uses anim code 7 = J): JA stand, JB walk, JC take out,
  JD put away, JE dodge, JH aim, JI lower, JJ fire single, JK burst.

**Batch 2: special deaths (shared by all families)**
- BD big hole, BE charred, BF chunks of flesh, BG dancing autofire, BH electrify, BI sliced in half, BJ burned to nothing,
  BK electrified to nothing, BL exploded, BM melted, BN fire dance, BO / BP fall back / front with blood.
- Dead bodies: RD RE RF RG RH RI RJ RK RL RM RO RP (each = the last frame of its B* code).

**Batch 3: one-hand weapons**
- H pistol (anim code 5): HA stand, HB walk, HC take out, HD put away, HE dodge, HH aim, HI lower, HJ fire single.
- D knife (anim code 1): DA, DB, DC, DD, DE dodge, DF thrust, DG swing, DM throw (Throwing Knife).
- E club / crowbar (anim code 2): EA, EB, EC, ED, EE dodge, EF thrust, EG swing.
- Knife and club share one body motion (only the weapon outline, grip angle and a wider club swing differ). The pistol walk /
  dodge and all melee walks / dodges reuse the batch-1 walk and dodge bodies; DM reuses the batch-1 throw.

## Skipped, and why
- **Reload:** the engine has no reload animation (interface reload only plays a sound), so none was built.
- **BC / RC (bad landing):** vanilla only has it on hfcmbt, not on the human HMJMPS base.
- **RN:** vanilla has none and the engine never asks for it.
- **HK (pistol burst):** none of the Maine pistols burst and vanilla HMJMPS has no HK.
- **F sledge, G spear, I SMG, K energy rifle, L minigun, M launcher:** skipped per the gun audit. In the Maine maps G is on
  3 items, F on 1, and I only on one York Casino NPC's "14mm Pistol" (swap that item for a 9mm Pistol, code 5). K/L/M are not
  in Maine content. Existing game support for these letters was not removed. If the vanilla areas ever become reachable
  (city.txt still lists them), all of D to M would be needed.

## Known gaps
- **Alias art:** BH, BJ, BK, BN, RH, RJ, RK load from the critter's alias art, not its own. They only show in game if the MFSKEL
  `critters.lst` entry's alias points at MFSKEL itself. MFSKEL has no `critters.lst` entry yet.
- **Batch-1 frame-0 offset:** batch 1 compensated the cumulative offsets without frame 0's offset (batches 2 and 3 include it, as the
  engine does). Batch-1 clips whose frame-0 offset is not (0,0) may sit a few px off in game (for example BA). Batch 1's BB, RB and CH
  frame 0 also use the old face-down pose, which sits slightly under the ground (knees/palms up to ~7 cm).
- **GLB effects:** blood, fire, sparks, pools, ash and debris are in the FRMs only, not in the GLBs
  (`scene.extras.fo2.clips[code].fx_2d_only` lists them).
- **BI** (sliced in half) moves the upper body off the pelvis, so the GLB mesh stretches across the waist. Critter Press needs a cut or hide.
- Vanilla R* frames do not always sit where their B* ends; if the engine re-centres the dead body there may be a jump.
- Pistol aim uses a wrist bend: in the GLB the pistol bone points straight ahead, but the hand bone is not bent, so the hand mesh may sit
  ~10-15 deg off the barrel in HH/HJ.
- Weapon props in the GLBs are simple boxes, not final art.
- Only the base male (MFBASM) and MFBSHM match the FRM joints exactly; the other bodies have their own proportions (up to ~16 px,
  the kid MFBSKD up to ~23 px, from the base-male joints). That is expected. The non-standard bodies were not visually checked.
- One 6-direction .FRM is shipped where vanilla uses .FR0-.FR5; the engine falls back to the plain file (not tested in game).
- **Nothing was tested in Fallout 2 CE.**

## How Critter Press should use the GLB clips (app/public/models/*.glb)
- Every GLB has the same clip set: batch 1 + batch 2 + batch 3 (75 FO2 codes), each animation named by its FO2 code (`AA`, `JH`, `BD`, `HJ` ...).
- Moving clips also have per-facing versions named `<CODE>_<DIR>` with DIR = NE, E, SE, SW, W, NW: `AB_*`, `AT_*`, `JB_*`, `HB_*`, `DB_*`, `EB_*`.
  Use the per-facing clip for each direction (the walk foot-lock matches that direction's vanilla frame offsets); the plain code = the E facing.
- Clip time = frame / fps. `scene.extras.fo2.clips[code]` gives frames, fps, action_frame, per_direction, and for batch-3 clips the
  weapon name, `weapon_bone` and the reuse note. Frame offsets are vanilla.
- Weapon bones: `weapon` (rifle, J clips), `weapon_h` (pistol), `weapon_d` (knife), `weapon_e` (club). Each has its own prop mesh
  (Rifle, Pistol, Knife, Club) and is scaled to ~0 in every clip that does not hold it (also while holstered and after a knife throw).
  Sample at whole frames; between a hidden and a shown key the prop scales in linearly.
- Credits: MakeHuman / MPFB2 assets CC0; walks/run from CMU mocap 08_01 and 35_17 ("The data used in this project was obtained from
  mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."); everything else hand-keyed / original.
