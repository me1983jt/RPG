"""Package only prototype records observed during York smoke runs."""

import argparse
from pathlib import Path
import re
import tempfile
import zlib

from audit_asset_trace import SOURCE_MARKER, normalize
from build_startup_indexes import encode_indexes, read_indexes

PROTOTYPE = re.compile(r"proto/(items|critters|scenery|walls|tiles|misc)/[0-9]{8}\.pro")
KINDS = ("items", "critters", "scenery", "walls", "tiles", "misc")


def observed_prototypes(traces, sources):
    archive_names = {path.name.casefold() for path in sources}
    wanted = set()
    for log in traces:
        with log.open(encoding="utf-8", errors="replace") as stream:
            for line in stream:
                if SOURCE_MARKER not in line:
                    continue
                fields = line.rstrip("\r\n").split(SOURCE_MARKER, 1)[1].split("\t", 2)
                if len(fields) != 3:
                    continue
                kind, source, path = fields
                name = normalize(path)
                if (kind == "archive" and normalize(source).rsplit("/", 1)[-1] in archive_names
                        and PROTOTYPE.fullmatch(name)):
                    wanted.add(name.replace("/", "\\"))
    return wanted


def build_pack(traces, sources, output):
    wanted = observed_prototypes(traces, sources)
    if not wanted:
        raise ValueError("No prototype dependency records found in the supplied traces.")
    if any(output.resolve() == path.resolve() for path in (*sources, *traces)):
        raise ValueError("Output must be separate from the input archives and traces.")
    entries = {}
    for archive in sources:
        entries.update(read_indexes(archive, wanted))
    unresolved = wanted - entries.keys()
    if unresolved:
        raise ValueError("Missing prototype records: " + ", ".join(sorted(unresolved)))
    for name, data in entries.items():
        kind = name.split("\\")[1]
        if len(data) < 12 or data[0] != KINDS.index(kind):
            raise ValueError(f"Prototype header disagrees with its category: {name}")

    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as temporary:
        staged = Path(temporary.name)
        try:
            temporary.write(encode_indexes(entries))
            temporary.close()
            if read_indexes(staged, wanted) != entries:
                raise ValueError("Written pack failed verification.")
            staged.replace(output)
        finally:
            staged.unlink(missing_ok=True)
    return len(entries)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("traces", type=Path, nargs="+")
    parser.add_argument("--archive", type=Path, action="append", required=True,
                        help="Source archive, repeat in lowest-to-highest load priority.")
    parser.add_argument("--output", type=Path, default=Path("maine-york-prototypes.dat"))
    args = parser.parse_args()
    try:
        count = build_pack(args.traces, args.archive, args.output)
    except (OSError, ValueError, zlib.error) as error:
        parser.exit(1, f"{error}\n")
    print(f"{args.output}: {count} prototype records verified")


if __name__ == "__main__":
    main()
