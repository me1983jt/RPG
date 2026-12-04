# Critter Press (GLB / on-device FRM)

This folder is the Critter Press app on the `critter-press-glb` branch: pick a rigged 3D model, preview it, and press one button to write a full set of Fallout 2 `.FRM` files on the device (three.js). No Blender needed for stand and walk on the bundled models.

The rest of this GitHub repo (the Maine Frozen Wasteland game, Android build, maps, `MaineData.java`) is left alone on this branch except for this folder.

## Layout

```
CritterPress/
  README.md              This file
  README_GLB.md          How the rigged models and on-device renderer work
  PLAN_FULL_SET.md       Plan for the remaining 126 Fallout actions
  LICENSES/              MakeHuman CC0, CMU mocap credit, three.js MIT
  pipeline/              Blender + FRM scripts (computer side)
  app/                   Vite + React + three.js + Capacitor Android project
    public/models/       Bundled .glb files (2.0–2.8 MB each)
```

## Bundled models (all complete, original / CC0-based, same CivRig skeleton)

| Code | What | Size |
|---|---|---|
| MF3DCV | Male civilian, bigger olive hood | 2.0 MB |
| MFCIVF | Female civilian | 2.7 MB |
| MFBASM | Plain base male | 2.2 MB |
| MFBASF | Plain base female | 2.2 MB |
| MFBSHM | Heavyset male (plain) | 2.2 MB |
| MFBSHF | Heavyset female (plain) | 2.2 MB |
| MFBSEM | Elder male (plain) | 2.2 MB |
| MFBSEF | Elder female (plain) | 2.3 MB |
| MFBSKD | Child (plain) | 2.2 MB |
| MFBSAR | Armored frame (plain) | 2.8 MB |

Each model currently has stand (AA) and walk (AB). More actions will share this skeleton.

## color.pal is not bundled

Fallout 2's `color.pal` is a game file. Import it yourself:

1. Open the app, tap **More**.
2. Tap **Import color.pal** and choose `color.pal` from your own Fallout 2 copy (GOG, etc.).
3. It is remembered on that device only (localStorage). **Make FRMs** stays disabled until it is imported.

The Python pipeline needs the same file via the `COLOR_PAL` environment variable. See `pipeline/README.md` and `app/public/palette/README.txt`.

This branch also does **not** include vanilla FRMs, `fo2_timing.json` offset tables copied from vanilla headers, sample/seed/library sprites, API keys, APKs, or `node_modules`.

## Run the app (web)

```
cd CritterPress/app
npm install
npm run dev
```

Then open the URL Vite prints (default http://localhost:5173). Landscape / fullscreen is supported in the app chrome.

Production web build:

```
cd CritterPress/app
npm install
npm run build
npm run preview
```

## Android debug APK

Needs Node, the Android SDK, and a Java JDK. From `CritterPress/app`:

```
cd CritterPress/app
npm install
npm run build:android
```

That runs `npm run build`, `npx cap sync android`, then `./gradlew assembleDebug` in `app/android/`. The debug APK is written under `android/app/build/outputs/apk/` (not committed).

You can also step it:

```
cd CritterPress/app
npm install
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

Set `sdk.dir` in a local, untracked `android/local.properties` (or use `ANDROID_HOME` / Android Studio). Do not commit `local.properties`, keystores, or APKs.

## Adding a model or an action

See `README_GLB.md` and `pipeline/README.md`. Short version: build on the `CivRig` MPFB2 game_engine rig, export with `pipeline/export_glb.py`, drop the `.glb` in `app/public/models/`, add a line to `BUNDLED` in `app/src/components/model-home.tsx`.
