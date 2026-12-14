"""Check whether a York wall FRM fits the original frame and mask."""

import argparse
from pathlib import Path
import struct


HEADER = struct.Struct(">IHHH12h6II")
FRAME = struct.Struct(">HHIhh")


def read_frame(path):
    data = path.read_bytes()
    if len(data) < HEADER.size:
        raise ValueError(f"{path}: incomplete FRM header")
    version, fps, action, count, *fields = HEADER.unpack_from(data)
    offsets, size = fields[12:18], fields[18]
    if version != 4 or count != 1 or size != len(data) - HEADER.size:
        raise ValueError(f"{path}: expected a complete single-frame version 4 wall FRM")

    directions = []
    for offset in offsets:
        start = HEADER.size + offset
        if start + FRAME.size > len(data):
            raise ValueError(f"{path}: frame offset extends past the file")
        width, height, length, x, y = FRAME.unpack_from(data, start)
        start += FRAME.size
        if not width or not height or length != width * height or start + length > len(data):
            raise ValueError(f"{path}: invalid frame dimensions or pixel count")
        directions.append(((width, height, x, y), data[start:start + length]))
    return (fps, action, tuple(fields[:12])), directions


def check(original, replacement):
    original_header, original_frames = read_frame(original)
    replacement_header, replacement_frames = read_frame(replacement)
    if original_header != replacement_header:
        raise ValueError("Timing or per-direction offsets changed.")
    for direction, ((geometry, pixels), (new_geometry, new_pixels)) in enumerate(
            zip(original_frames, replacement_frames)):
        if geometry != new_geometry:
            raise ValueError(f"Direction {direction}: dimensions or frame offsets changed.")
        if any((old == 0) != (new == 0) for old, new in zip(pixels, new_pixels)):
            raise ValueError(f"Direction {direction}: transparency mask changed.")
        if any(index >= 229 for index in new_pixels):
            raise ValueError(f"Direction {direction}: replacement uses animated palette indices.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("replacement", type=Path)
    args = parser.parse_args()
    try:
        check(args.original, args.replacement)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print("Wall FRM passed geometry, timing, transparency and palette checks.")


if __name__ == "__main__":
    main()
