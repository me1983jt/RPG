# York NPC integration — Alpha 32 (staging, 2026-11-29)

Status: 32 NPC source files and 32 dialogue files prepared; static checks passed. **0/32 scripts compiled and 0/32 NPCs runtime-tested.** Do not install this as a playable patch yet.

## Source bundle
The complete staging ZIP is named `York-32-NPC-compile-ready-source-pack.zip` (created in the ChatGPT project workspace). It includes:
- `scripts/source/yn01.ssl` through `yn32.ssl`
- `text/english/dialog/yn01.msg` through `yn32.msg`
- `scripts/scripts.lst.PROPOSED`
- `compile_all.py` and `static-validation.json`

## Build process
1. Supply a Fallout 2-compatible SSLC executable and matching `define.h`, `command.h` headers.
2. Run `python compile_all.py --sslc /path/to/sslc --headers /path/to/headers`.
3. Fix compilation errors and verify 32 nonempty `.int` outputs.
4. Validate script IDs, prototype PIDs/FIDs, dialogue lookups, and map object bindings.
5. Test one NPC in an isolated York map, including conversation and save/load, before installing the others.
6. Only then pack mod-owned resources into `patch001.dat`; never modify `master.dat` or `critter.dat`.
7. Update the Android patch checksum if required, and test loading before any APK release.

## Current constraints
The script compiler and headers have not been supplied. The five original York maps are unchanged. No APK was built. The source ZIP is not a compiled or playable mod.
