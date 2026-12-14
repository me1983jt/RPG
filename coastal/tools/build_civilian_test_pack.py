"""Stage a Critter Press civilian export as the male player sprite."""

import argparse
from pathlib import Path
import re
import struct
from zipfile import BadZipFile, ZipFile

from build_startup_indexes import encode_indexes, read_indexes

HEADER = struct.Struct(">IHHH12h6II")
FRAME = struct.Struct(">HHIhh")
# Maine's supported actions, with frames per direction, FPS and action frame.
REQUIRED = {}
for entry in """
    AA:12/8/0 AB:8/10/0 AE:8/8/7 AK:9/8/4 AL:11/8/8 AN:8/10/1 AO:6/10/0 AP:6/10/0 AQ:11/10/3 AR:17/10/6 AS:12/10/4 AT:10/20/0
    BA:10/8/0 BB:6/8/0 BD:22/10/0 BE:11/8/0 BF:22/10/0 BG:19/10/0 BH:14/8/0 BI:12/10/0 BJ:11/10/0 BK:26/10/0 BL:19/12/0 BM:11/7/0 BN:9/10/0 BO:4/0/0 BP:4/10/0
    CH:11/8/0 CJ:17/8/0
    RA:1/10/0 RB:1/10/0 RD:1/10/0 RE:1/10/0 RF:1/10/0 RG:1/10/0 RH:1/10/0 RI:1/10/0 RJ:1/10/0 RK:1/10/0 RL:1/10/0 RM:1/10/0 RO:1/0/0 RP:1/10/0
    DA:12/10/0 DB:8/10/0 DC:5/8/0 DD:5/8/0 DE:9/10/4 DF:10/10/5 DG:12/10/5 DM:12/10/4
    EA:12/8/0 EB:8/10/0 EC:9/8/0 ED:8/8/0 EE:8/10/2 EF:10/10/4 EG:12/10/7
    HA:9/8/0 HB:8/10/0 HC:6/8/0 HD:10/8/0 HE:9/10/1 HH:4/10/0 HI:3/10/0 HJ:5/10/1
    JA:15/8/0 JB:8/10/0 JC:9/8/0 JD:9/8/0 JE:8/10/2 JH:5/10/0 JI:6/10/2 JJ:4/10/0 JK:8/10/0
""".split():
    code, timing = entry.split(":")
    REQUIRED[code] = tuple(map(int, timing.split("/")))


def verify_frm(name, data):
    if len(data) < HEADER.size:
        raise ValueError(f"{name}: truncated header.")
    version, fps, action_frame, count, *fields = HEADER.unpack_from(data)
    action = name[6:8]
    if version != 4 or count < 1 or fields[-1] != len(data) - HEADER.size:
        raise ValueError(f"{name}: invalid version, frame count, or data length.")
    if (count, fps, action_frame) != REQUIRED[action]:
        raise ValueError(f"{name}: timing differs from the Maine action reference.")
    for offset in fields[12:18]:
        pos = HEADER.size + offset
        for _ in range(count):
            if pos + FRAME.size > len(data):
                raise ValueError(f"{name}: truncated frame header.")
            width, height, size, _, _ = FRAME.unpack_from(data, pos)
            pos += FRAME.size
            if not width or not height or size != width * height or pos + size > len(data):
                raise ValueError(f"{name}: invalid frame dimensions.")
            if max(data[pos:pos + size]) >= 228:
                raise ValueError(f"{name}: reserved palette index in frame.")
            pos += size


def read_export(path):
    sprites = {}
    with ZipFile(path) as archive:
        for info in archive.infolist():
            name = Path(info.filename).name.upper()
            if not re.fullmatch(r"MF3DCV[A-Z]{2}\.FRM", name):
                continue
            if name[6:8] not in REQUIRED:
                continue
            if name in sprites:
                raise ValueError(f"Duplicate export file: {name}.")
            data = archive.read(info)
            verify_frm(name, data)
            sprites[name] = data
    missing = [f"MF3DCV{code}.FRM" for code in REQUIRED if f"MF3DCV{code}.FRM" not in sprites]
    if missing:
        raise ValueError("Missing required Maine actions: " + ", ".join(missing))
    return sprites


def stage(export_zip, output):
    sprites = read_export(export_zip)
    entries = {f"art\\critters\\{name.lower()}": data for name, data in sprites.items()}
    entries["art\\critters\\mf3dcv-start.test"] = b"MF3DCV civilian starter playtest\n"
    output.mkdir()
    archive = output / "maine-civilian-test.dat"
    archive.write_bytes(encode_indexes(entries))
    if read_indexes(archive, entries.keys(), max_entry_size=max(map(len, entries.values()))) != entries:
        raise ValueError("Civilian test archive failed verification.")
    return len(sprites)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("export_zip", "output"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    try:
        count = stage(args.export_zip, args.output)
    except (BadZipFile, OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Staged {count} actions. Start a fresh male character in your isolated test install.")
