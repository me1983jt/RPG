"""Build the loose art files for a York Village clapboard playtest."""

import argparse
from pathlib import Path
import re

from export_york_wall_frm import export
from fit_york_wall_faces import WALLS


def build(source_list, source_frames, palette, masters, output):
    original = source_list.read_bytes()
    rows = original.splitlines()
    names = [re.split(rb"[ ,;\t]", row, maxsplit=1)[0].lower() for row in rows]
    newline = b"\r\n" if b"\r\n" in original else b"\n"
    additions = {}
    for source_id, york_id, _ in WALLS:
        if source_id >= len(names) or not re.fullmatch(rb"[a-z0-9_~.-]{1,8}\.frm", names[source_id]):
            raise ValueError(f"Missing or invalid original FRM name at wall index {source_id}.")
        name = f"mfy{york_id}.frm"
        encoded = name.encode("ascii")
        if york_id < len(rows) and names[york_id] != encoded:
            raise ValueError(f"Wall index {york_id} is occupied in the supplied list.")
        if encoded in names and names.index(encoded) != york_id:
            raise ValueError(f"{name} is already assigned to another wall index.")
        additions[name] = export(
            source_frames / names[source_id].decode("ascii"),
            masters / f"york-wall-{york_id}.png",
            palette,
        )
        while len(rows) <= york_id:
            rows.append(b"")
        rows[york_id] = encoded

    output.mkdir()
    walls = output / "art" / "walls"
    walls.mkdir(parents=True)
    (walls / "walls.lst").write_bytes(newline.join(rows) + newline)
    for name, data in additions.items():
        (walls / name).write_bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_list", type=Path)
    parser.add_argument("source_frames", type=Path)
    parser.add_argument("palette", type=Path)
    parser.add_argument("masters", type=Path)
    parser.add_argument("output", type=Path, help="New directory to stage as a loose patch tree")
    args = parser.parse_args()
    try:
        build(args.source_list, args.source_frames, args.palette, args.masters, args.output)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
