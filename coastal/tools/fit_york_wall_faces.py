"""Project the York sheet's siding onto existing wall-frame masks."""

import argparse
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from PIL import Image


# Interior of the York straight wall face, excluding trim, roof cap, and snow.
# Order is upper left, upper right, lower right, lower left.
YORK_SIDING = ((153, 58), (247, 22), (247, 79), (153, 113))
# Original frame, reserved York art ID, and fraction of the siding sample.
WALLS = (
    (395, 2112, 1.0),  # Straight wall
    (396, 2113, 0.5),  # Narrow wall
    (248, 2114, 1.0),  # Corner
    (249, 2115, 1.0),  # Opposite corner
    (393, 2116, 1.0),  # Doorway jamb
    (394, 2117, 1.0),  # Opposite doorway jamb
)


def fit_siding(sheet, template, sample_fraction):
    alpha = template.getchannel("A")
    width, height = template.size
    fitted = Image.new("RGBA", template.size)
    for x in range(width):
        covered = [y for y in range(height) if alpha.getpixel((x, y))]
        if not covered:
            continue
        u = (x + 0.5) / width * sample_fraction
        top = YORK_SIDING[0][1] * (1 - u) + YORK_SIDING[1][1] * u
        bottom = YORK_SIDING[3][1] * (1 - u) + YORK_SIDING[2][1] * u
        sample_x = round(YORK_SIDING[0][0] * (1 - u) + YORK_SIDING[1][0] * u)
        for y in covered:
            v = (y - covered[0] + 0.5) / (covered[-1] - covered[0] + 1)
            sample_y = round(top * (1 - v) + bottom * v)
            fitted.putpixel((x, y), (*sheet.getpixel((sample_x, sample_y)), alpha.getpixel((x, y))))
    return fitted


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheet", type=Path)
    parser.add_argument("wall_pack", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with Image.open(args.sheet) as sheet_image, ZipFile(args.wall_pack) as pack:
        sheet = sheet_image.convert("RGB")
        if sheet.size != (1774, 887):
            parser.error("Use the original Southern Coast house-parts sheet at 1774×887.")
        args.output.mkdir(parents=True, exist_ok=True)
        for wall_id, reserved_id, sample_fraction in WALLS:
            path = f"towns/kittery/png/kittery-{wall_id}.png"
            with Image.open(BytesIO(pack.read(path))) as template_image:
                template = template_image.convert("RGBA")
            result = fit_siding(sheet, template, sample_fraction)
            path = args.output / f"york-wall-{reserved_id}.png"
            result.save(path)
            with Image.open(path) as saved:
                assert saved.size == template.size
                assert saved.getchannel("A").tobytes() == template.getchannel("A").tobytes()
            print(f"{path}: {result.width}×{result.height}, matching mask")


if __name__ == "__main__":
    main()
