# Maine Frozen Wasteland — resume here, 2026-12-04 evening

## Authoritative checkpoint
Use directory coastal/ on this artwork checkpoint, based on alpha32-york-playable at c1d3d6f. Do not restart, reimport v30 over newer work, or recreate completed systems. v30 was fully imported at 1645011; archive SHA256 b8dfb9abde6b71dc0caa60a0415631a81e0e31463f26aa0c34ee740f3ff49047. Recovery branch archive/pre-cleanup-2026-12-04 must remain intact. Read README.md, READ-FIRST.txt and historical backup notes. Work independently; no Grok. Actual source changes, not repeated plans or mockups.

## UI integration progress

The activity log has now been moved out of the continuous interface bar into a separate 200x60 floating window. It uses the packaged painted log panel and keeps the existing message history, automatic scroll behavior, and tap-to-scroll callbacks. Its text is inset inside the artwork and the window follows the interface bar's existing hide/show lifecycle. Removed the old inset log frame from the shared bar. The local shell lacked `javac` and SDL headers, so validation ran on the configured GitHub Actions toolchain. Android visual/touch verification remains required.

Live HP, AP, XP and armor class are now rendered in a separate 150x74 floating vitals panel to the left of the log. Its values and meters refresh from current character/combat state. The two cards sit beside the existing collapsible navigation cluster above the legacy interaction controls; the rest of the old bottom bar is still present.

Checkpoint `47048cae29c16e47cd17c14227ec12dcd4fc7945`: GitHub Actions run `47448971617` passed full preflight, ARM64 debug APK build, APK signature verification and tester-data staging. Artifact `15902350200` contains `MFW-Coastal-debug.apk` plus matching `patch001.dat`, `ddraw.ini` and `SHA256SUMS`; downloaded artifact digest `b9d4c284e41d0e87b75275361756f3d397add26316af753de6c439bb79801064` and all included file checksums were verified. The current `MFW-Coastal-Android-test-v2.zip` Library file contains this build. Android device launch, UI appearance and touch behavior remain untested.

The first integration pass uses the original painted normal, pressed and disabled faces for the shared menu buttons and HUD shortcuts. Main Menu uses the painted normal and pressed faces. The active item panel uses the same art while preserving the native item and ammo overlay. The HUD shortcuts are now a single collapsible stack on the left. Tapping the live minimap opens the existing local map and follows the same enabled state as the Map button.

The HUD now shows live HP, AP, XP and armor class in an independent painted panel, plus the independent scrollable activity-log panel above the game world. Existing interaction buttons and ammo count remain in their native input locations; the AP lamp strip has not yet been replaced.

The painted window and modal frames now cover the tabbed character editor, Character Setup, normal inventory, the options and preferences windows, journal, save/load and common confirmations. Character tabs use the selected face. Dialogue Trade, Review and Party controls use labeled painted faces with their existing callbacks.

The HUD shows up to four recruited companions on the current elevation with their standing sprites and live health. Tapping a card starts the existing conversation for that actor. The minimap shows location, date, and time. The local map uses the painted frame and a labeled detail toggle.

Remaining work includes floating the active-equipment and contextual-action panels, direct companion inventory access, the remaining menu layouts and state bindings, replacing the AP lamp strip and other legacy graphics, and Android touch and gameplay verification. Keep this branch as a source checkpoint until the tester package contains the complete UI pass.

## UI artwork checkpoint

Use the [December 4 final-game HUD reference](maine/art/ui/reference-hud.png) as the visual target. The screenshot establishes both the winter-world look and the UI layout. This checkpoint advances the interface artwork. Resume terrain work after the UI pass, per the existing priority.

The [artwork overview](maine/art/ui/artwork-overview.png) shows what is actually packaged. Every asset is stored as an individual 2x RGBA8 file in the Android assets directory. There are 55 verified-size assets covering floating HUD panels, minimap frame, companion frame, three meters and an empty track, window and modal shells, the wood heading, two control shapes in all four states, icons and two full backdrops. See the [asset manifest and screen mapping](maine/art/ui/README.md). Character portraits, equipment sprites, controls' labels, the map and navigation markers draw from gameplay state.

Main Menu and Field Skills load their new painted backgrounds on Android through SDL's bundled-asset support. The backdrop falls back to the existing material renderer when loading fails. Masked native button rectangles and the compositor's native-pixel check keep controls and labels visible. Pressed, selected and disabled textures are included as static assets. They still need event-state binding across the menus.

Validation for this checkpoint: all 17 portable C++ tests, three world/data audits, the 55-artwork manifest, and Java DAT/importer checks passed. The Linux engine compiled and linked. Android launch, touch, final visuals and gameplay still need device verification.

Next integration pass: apply the controls and original window frames to character selection/creation, More Options, character record, inventory, dialogue, trading, journal, companions, local and world maps, settings, save/load and confirmations. Implement the floating HUD and one collapsible left navigation cluster. Keep the top-right minimap interactive using live geometry. Match the screenshot's independent companion cards with live recruited actors, portrait, current health and inventory access. Reuse existing actions and button focus. Verify Begin Journey, save/load, all menus, touch and Back on Android before replacing the classic fallback paths or publishing a tester APK.

## Current priority: finish original UI artwork, then implement all interfaces
User approved a realistic hand-painted isometric winter Maine reference, worn brown oxidized metal, chipped olive paint, restrained wood accents, ivory lettering, depth, soft shadows, irregular weathering. No flat solid surfaces, obvious repeating patterns, square buttons or legacy red indicator buttons. Raised rounded/clipped controls with normal, pressed, selected and disabled states. Original layouts rather than recolored Fallout screens. Preserve all existing gameplay functions and mobile touch usability.
Approved final HUD concept generation reference 3c1f50e2-8993-4f91-83ec-086ad0447074; menu concept collage 64b2d7b9-233c-465d-afbe-f364dd520a53 (reference identifiers only; images not verified in repo; retrieve original chat images, do not treat collage as shipped UI). Existing README links earlier reference images. The collage includes unsupported condition/settings: omit them.
HUD: independent floating bottom panels for HP/AP/XP, log, existing active equipment and contextual controls, no continuous connected bar, no unimplemented quick slots. Bottom-right individual companion portrait panels ONLY for recruited companions, each with health and existing inventory/menu access; no player portrait, empty placeholders or common frame. Compact top-right full-color minimap with location/day/time/temperature (informational only), no duplicate navigation or separate location banner. Collapsible navigation, tap minimap opens local map. Actual geometry/exploration and terrain colors: roads brown/charcoal, buildings gray/brown, forest olive, water slate blue, snow pale gray, unexplored dark, ivory directional marker. Larger local/world maps consistent.
All screens: main menu, character selection/creation, attributes/skills/traits, More Options (age/gender/derived stats/save/load/export/reset), character record, Field Skills, inventory/equipment, dialogue, trading, journal/quests, companion controls, local/world map, settings/preferences, save/load, confirmation popups and HUD. Replace redundant classic creation screen only after feature parity. Preserve event mappings, input focus, back/cancel, text entry, save compatibility and native fallback.
Asset deliverable: individual 32-bit RGBA assets with transparency, exact logical and physical dimensions, states, filenames, manifest and packaging. Separate text from artwork for dynamic labels. Do not claim concept screenshots are final assets. The reusable UI artwork kit is packaged. Use the manifest and mapping below when wiring and testing every screen. Do not expand terrain work until UI complete.

## Recent actual commits (not all tested)
4318c1c true-color UI independent of world enhanced scaling, [Maine] TrueColorUI.
679066e reusable true-color material panel and host test.
fb00255 interface.cc top trim; Actions 47418577480 passed preflight/ARM64 build/tester files.
71ab8b0 Field Skills frame; 926c068 masked panels; 9f5285e Field Skills full background protects title/buttons. Actions 47419891430 passed preflight and APK.
23c4a6e artwork RGBA support; 5aa56b3 tests; 38477fd rawArtwork byte validation; 28b3a26 tests; e995e0d loadArtwork exact byte validation; cb6467c optional Field Skills artwork path. See maine/art/ui/README.md: field-skills.rgba 828x564 physical / 414x282 logical, 1867968 bytes, RGBA8 top-down straight alpha. That commit shipped the loader only. The artwork checkpoint above adds the packaged file.
eceb46d minimap discovered scenery and warm indexed colors; 513392a masked frame; 1648cb2 RGBA interior. Current map is NOT actual full terrain cartography: only seen walls/scenery and marker. Verify artwork signature, buffer pitch, wood material symbol and hash usage compile; verify layer overlap, fallback and performance. hd-ui put erases transparent cells within submitted rectangle; register frame before separate interior.
b3c8b2f material-ui.h multiscale patina and directional shading.
dc79f76 mainmenu.cc masked true-color background, protects navigation/title/footer.
529fe37 menu-button.h embossed text and pressed displacement.
The latest floating-vitals code was compiled and packaged by the CI run recorded above. Earlier integrations still need Android device verification; do not treat an APK build as proof of visual layout or touch behavior.
Core files engine/src/maine/{material-ui.h,true-color-ui.h,hd-ui.h,menu-button.h}, engine/src/{svga.cc,interface.cc,mainmenu.cc,skilldex.cc,character_editor.cc,options.cc}. Existing UI renderer supports 2x RGBA window-local layers, indexed fallback and native-pixel checks; current per-frame texture allocations may need optimization. Existing menus partially converted, not full redesign. Keep source/asset changes and tests together.

## Validation gates
From coastal/ run python3 tests/preflight.py (Python, g++, JDK); workflow .github/workflows/maine-coastal.yml builds ARM64 debug APK and stages matching data. Inspect actual workflow results; do not report success before verified. Fresh Android character: Begin Journey must enter gameplay, not return to main menu; test character creation all fields, touch, all buttons/tabs/back, inventory, dialogue, maps, companion panels, travel, NPC greetings, save/load and return to York. Verify visual appearance on phone, no red legacy buttons, clipping, repeating textures or flat controls. Preserve recovery branch and update handoff after every meaningful checkpoint.

## Earlier checkpoint retained for history
The following historical notes describe v30 BEFORE the complete source import and later UI work. Their statements about missing source/APK are superseded by README and the current checkpoint above. Preserve technical details and unresolved terrain limitations.

# Maine Frozen Wasteland — v30, 2026-12-04
Start from this complete checkpoint, not v116 or earlier coastal builds. Read READ-FIRST.txt for cumulative history. v30 supersedes v29 Audit Fixes. Preserve Game-Data and population files; no map changes in v29.

## Current state
600 original projected flooring textures embedded in engine/src/maine/floor-library-data.h. Rendering integration in engine/src/tile.cc; classification, snow fields, palette conversion in engine/src/maine/floor-library.h. v29 restricts snow blending to grass family, prioritizes explicit natural materials over generic tile/floor names, recognizes forest and soil terms, and protects roofed natural materials. Nine host flooring tests passed, including new tests/floor-audit-regression.cpp. Run each with g++ -std=c++17 -O1 -Iengine/src tests/NAME.cpp -o /tmp/NAME, then execute. Names: floor-audit-regression, floor-classification, floor-continuity, floor-library, original-floor, regional-floor, road-material, terrain-blend, terrain-coherence.

## Do not redo
Coastal patch contains 967 entries, 69 areas, 217 entrance references, 265 NPC prototypes; scenery passes v18/v19 added 252 objects across 11 districts. OOB connections corrected v17. Preserve all work. 18 coastal districts across York, Kittery, Portland, Biddeford, Wells, Ogunquit, Old Orchard Beach; target York quality with distinct local identity. Buildings within district maps, not separate interiors. UI olive drab, rusty gunmetal, wood, Fallout style. Original asset replacement goal: all Maine-themed art, floors first. Paused systems: crafting, random events, advanced weather, HD upgrades, standalone conversion, hunger/thirst, fatigue, temperature, extra York quests. No Grok.

## Next work / blockers
Original master.dat, color.pal, tiles.lst and reference tile masks needed for reliable full replacement. Roof heuristic is provisional; animated/special/nonstandard tiles retain native art; 120 transition textures not explicitly selected; palette performance and visual seams unverified. Do not blindly replace special tiles or change native masks. Full engine/Android compilation and runtime not verified (missing local SDL/SDK dependencies). Test startup, character creation, travel, save/load, floor rendering and NPC placement on Android before calling playable. Do not claim all flooring replaced. No APK produced. Use fresh saves for testing. GitHub handoff note alone is not a full source upload; verify archive availability and checksum before resuming.

## v30 preflight checkpoint
Supersedes v29. Added per-render memoization of fallback palette matching (not benchmarked on Android), and tests/preflight.py to compile and run all 15 portable C++ tests, registry/prototype/district audits and Java importer tests. Run `python tests/preflight.py` from source root; results in tests/preflight-v30.log. No game-data changes. Android build/runtime, actual NPC spawning, visual flooring and UI still unverified. Obtain v30 archive before editing; GitHub older source is not authoritative.
