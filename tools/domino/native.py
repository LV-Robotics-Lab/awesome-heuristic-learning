"""Compile the three stock arenas, or evaluate both actions on every held-out layout."""
import argparse
import csv
import gzip
import json
import sys
import tempfile
from hashlib import sha256
from pathlib import Path

import mujoco as mj
import numpy as np

PIN = "7600e2a88e75a5a5bbb952c4e8a658ba9919d612"
HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] / "docs/lab/domino"
SOURCES = {
    "base.py": "ab1be188380732d1d12e3858b4fb2414c396606cf14e63f36742e6b4e9cfa392",
    "sim.py": "0ec79d65714bafb9116087e482f37a98f3afacc69a53de5fe095ae52dd58ff96",
    "evolve/final.py": "2514820376e4e1cdcffa0c746b9477248474a00ce3da85eb0be946f15656c3f8",
}
HEAD = ["seed", "i", "angle", "ok0", "last0", "count0", "steps0", "ok1", "last1", "count1", "steps1"]


def build(base):
    SITE.mkdir(parents=True, exist_ok=True)
    maps = {}
    with tempfile.TemporaryDirectory() as tmp:
        for n, mu in [(14, .62), (20, .47), (20, .77)]:
            key = f"{n}-{round(100*mu)}"
            model = base.model(n, .003, mu)
            path = Path(tmp) / f"{key}.mjb"
            mj.mj_saveModel(model, str(path))
            binary = path.read_bytes()
            (SITE / (key + ".bin")).write_bytes(gzip.compress(binary, mtime=0))
            maps[key] = sha256(binary).hexdigest()
    data = dict(repo="manifrold/domino-467b", sha=PIN, sources=SOURCES, models=maps)
    (SITE / "manifest.js").write_text("export default " + json.dumps(data, indent=2) + ";\n")


def evaluate(sim, act, source, file):
    with file.open("w") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(HEAD)
        for tag in ("example", "new", "shift2"):
            if tag == "example":
                rows = [{"seed": 50006}]
            else:
                rows = list(csv.DictReader((source / f"evolve/{tag}-paired.csv").read_text().splitlines()))
            assert len(rows) == {"example": 1, "new": 1000, "shift2": 256}[tag]
            for row in rows:
                j = int(row["seed"])
                i, angle = act(*sim.layout(j))
                pair = [sim.run((j, -1, 0.))[3:], sim.run((j, i, angle))[3:]]
                writer.writerow([j, i, angle, *pair[0], *pair[1]])
                if tag != "example":
                    assert i == int(row["final_index"]) and abs(angle - float(row["final_yaw"])) < 1e-12
                if j % 50 == 0:
                    out.flush()
            print(tag, len(rows), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source", type=Path)
    p.add_argument("--build", action="store_true")
    p.add_argument("--out", type=Path)
    args = p.parse_args()
    root = args.source.resolve()
    assert (mj.__version__, np.__version__) == ("3.15.0", "2.2.6")
    for name, digest in SOURCES.items():
        assert sha256((root / name).read_bytes()).hexdigest() == digest
    sys.path.insert(0, str(root))
    import base
    import sim
    from evolve.final import act
    if args.build:
        build(base)
    if args.out:
        evaluate(sim, act, root, args.out)
