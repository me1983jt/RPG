"""Fit a York RGBA master to an original FRM using the installed palette."""

import argparse
from functools import lru_cache
from pathlib import Path

from PIL import Image

from check_york_wall_frm import FRAME, HEADER, read_frame


def export(original, master, palette_path):
    _, frames = read_frame(original)
    data = bytearray(original.read_bytes())
    offsets = HEADER.unpack_from(data)[16:22]
    raw_palette = palette_path.read_bytes()[:768]
    if len(raw_palette) != 768:
        raise ValueError("Incomplete color.pal.")
    palette = []
    for index in range(1, 229):
        channels = raw_palette[index * 3:index * 3 + 3]
        if max(channels) <= 63:
            palette.append((index, tuple(channel << 2 for channel in channels)))
    if not palette:
        raise ValueError("No usable static colors in color.pal.")

    @lru_cache(maxsize=None)
    def nearest(red, green, blue):
        return min(palette, key=lambda entry: (
            (red - entry[1][0]) ** 2
            + (green - entry[1][1]) ** 2
            + (blue - entry[1][2]) ** 2
        ))[0]

    with Image.open(master) as image:
        rgba = image.convert("RGBA")
    mask = bytes(map(bool, rgba.getchannel("A").tobytes()))
    for (width, height, _, _), original_pixels in frames:
        if rgba.size != (width, height) or mask != bytes(map(bool, original_pixels)):
            raise ValueError("Master dimensions or transparency differ from the original FRM.")

    pixels = bytes(nearest(r, g, b) if a else 0 for r, g, b, a in rgba.getdata())
    for offset in set(offsets):
        start = HEADER.size + offset + FRAME.size
        data[start:start + len(pixels)] = pixels
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("original", "master", "palette", "output"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    try:
        data = export(args.original, args.master, args.palette)
        with args.output.open("xb") as output:
            output.write(data)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
