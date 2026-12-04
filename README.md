# Maine Frozen Wasteland

The active Android source is in [coastal/](coastal/). The complete v30 checkpoint was imported in `1645011` under that directory. Its files were checked against the original archive with SHA-256 `b8dfb9abde6b71dc0caa60a0415631a81e0e31463f26aa0c34ee740f3ff49047`.

Read the [current handoff](coastal/HANDOFF-LATEST.md) and [cumulative notes](coastal/READ-FIRST.txt) before editing. From the repository root, run `cd coastal && python3 tests/preflight.py` with Python, g++ and a JDK installed. The [coastal Android workflow](.github/workflows/maine-coastal.yml) runs that preflight before compiling an ARM64 debug APK and stages the matching game data.

On Dec 4 the imported source matched the archive byte for byte. GitHub Actions run 47392747953 passed the full preflight, including the Java importer tests. It stopped before compiling because the runner lacked sdkmanager. The workflow now installs Android command-line tools explicitly. Android compilation and device behavior still need verification. Test Begin Journey through character creation, touch controls, coastal travel, visible NPCs and greetings, flooring and save/load with a fresh character.

The recovery branch is [archive/pre-cleanup-2026-12-04](https://github.com/me1983jt/RPG/tree/archive/pre-cleanup-2026-12-04). The [v30](backups/MFW-LATEST-V30-READ-FIRST.md) and [v29](backups/MFW-LATEST-V29-READ-FIRST.md) backup notes describe the state before import.
