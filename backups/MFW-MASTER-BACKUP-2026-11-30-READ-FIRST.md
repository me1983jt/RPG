# Maine Frozen Wasteland — master backup and AI handoff (2026-11-30)

**Complete project ZIP:** https://drive.google.com/file/d/1mP_MOjv-zZOZ_dtQBd5K5zXc6fse58yX/view?usp=drivesdk

**SHA-256:** `1e33d0d9238ac813e286084aac2176c91e5459e7ca746c669c31cba11a5aaf3c`

This GitHub file is a recovery pointer. The complete ZIP is stored on Google Drive, **not** uploaded as a binary file to this repository.

## Instructions for another AI
1. Download and verify the ZIP hash.
2. Read `00-READ-FIRST.md` and all numbered handoff documents.
3. Resume from `latest-source-v116/` and preserve all 54 archived build ZIPs.
4. Preserve the original Fallout 2 CE Android APK as a compatibility reference.
5. Run tests, then integrate with the actual CE source (https://github.com/alexbatalov/fallout2-ce).
6. First objective: fix York map loading and produce an Android-tested playable York demo, initially without NPCs or quests if necessary.
7. Do not mistake browser prototypes, standalone C++ tests, placeholder native maps, or staged NPCs for in-game verified content.

## Status at backup
- v116 source and 54 local historical build ZIPs included.
- 93 NPC placements staged; 0 verified for native engine spawning.
- Old Orchard Beach `oob1.map` and `oob2.map` are placeholder map-body clones.
- No Maine Frozen Wasteland playable APK built or tested.
- User's UI style: olive drab, rusty gunmetal, worn wood, rough functional post-apocalyptic.
- Paused: crafting/recipes, random events, advanced weather, HD sprites, standalone engine conversion, hunger/thirst, fatigue/sleep, temperature/exposure, additional York side quests. Preserve code but do not expand these.

The ZIP contains town-building procedures, feature ledger, test commands, changelog, blockers, and restore guide. Consult it rather than recreating prior work.
