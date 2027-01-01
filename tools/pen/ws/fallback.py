"""Measure, and report separately, a forced software FMA replay subset."""
import json
from pathlib import Path
import sys


def read(path):
    rows = {}
    for r in map(json.loads, Path(path).read_text().splitlines()):
        key = (r["seed"], r["variant"])
        assert key not in rows
        rows[key] = r
    return rows


def main():
    regular, software = (read(path) for path in sys.argv[1:3])
    rows = []
    for key, b in sorted(software.items()):
        a = regular[key]
        assert a["fused"] and not b["fused"] and a.keys() == b.keys()
        diffs = [k for k in sorted(a) if k not in ("seconds", "fused") and a[k] != b[k]]
        rows.append({"seed": key[0], "program": key[1], "differentFields": diffs})
    print(json.dumps({"runs": len(rows), "same": sum(not r["differentFields"] for r in rows),
                      "checks": rows}, indent=2))


if __name__ == "__main__":
    main()
