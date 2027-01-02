"""Run the four upstream programs on the official test set at every integer offset.
python native.py /path/to/tiny-shift-mnist /tmp/grid-results
"""
import csv
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np


ROOT = Path(__file__).resolve().parents[2] / "docs/lab/tiny-shift-mnist"
SIZES = [358, 339, 299, 260]
UPSTREAM, DEST = [Path(p).resolve() for p in sys.argv[1:]]
DEST.mkdir(exist_ok=True, parents=True)
sys.path.insert(0, str(UPSTREAM))
import audit  # checks compressed inputs and program hashes

x, y = audit.dataset()
assert np.dtype(int).itemsize == 8 and len(y) == 10000
names = [f"phase{n}.py" for n in SIZES]
for n, name in zip(SIZES, names):
    data = (ROOT / name).read_bytes()
    assert data == (UPSTREAM / name).read_bytes() and len(data) == n
with (UPSTREAM / "results/positions.csv").open() as stream:
    ref = {(r["file"], int(r["dy"]), int(r["dx"])): r for r in csv.DictReader(stream)}
total = x.sum((1, 2))
intact = np.empty((9, 9, len(y)), bool)
labels = np.empty((len(SIZES), 9, 9, len(y)), "u1")
order = sorted([(j, i) for j in range(-4, 5) for i in range(-4, 5)],
               key=lambda p: max(map(abs, p)))
for k, (dy, dx) in enumerate(order):
    m = audit.shift(x, dy, dx)
    mask = intact[dy + 4, dx + 4] = m.sum((1, 2)) == total
    for pos, name in enumerate(names):
        file = DEST / f"{name}_{dy}_{dx}.bin"
        if not file.exists() or file.stat().st_size != len(y):
            p = audit.literal(list(audit.FILES).index(name[:-3]), m)
            p.tofile(file)
        p = np.fromfile(file, "u1")
        labels[pos, dy+4, dx+4] = p
        row = ref[name, dy, dx]
        assert np.sum(y == p) == int(row["correct"]), (name, dy, dx, (y == p).sum(), row)
        assert mask.sum() == int(row["no_foreground_lost"])
        assert np.sum(mask & (p != labels[pos, 4, 4])) == int(row["prediction_changes_when_intact"])
    print(k + 1, dy, dx, (labels[:, dy+4, dx+4] == y).sum(1), flush=True)
np.savez(DEST / "grid.npz", labels=labels, intact=intact, y=y)
out = {"numpy": np.__version__, "python": sys.version.split()[0], "type": "literal",
       "intactNonzero": int(intact.sum() - len(y)), "results": {}}
for name, p in zip(names, labels):
    correct = p == y
    out["results"][name] = {
        "sourceSha256": sha256((ROOT / name).read_bytes()).hexdigest(),
        "clean": int(correct[4, 4].sum()),
        "min": int(correct.sum(-1).min()),
        "allCorrect": int(correct.all((0, 1)).sum()),
        "sum": int(correct.sum()), "images": int(p.size),
        "intactChanges": int((intact & (p != p[4, 4])).sum()),
        "perPosition": correct.sum(-1).tolist(),
        "gridSha256": sha256(p.tobytes()).hexdigest(),
        "centerSha256": sha256(p[4, 4].tobytes()).hexdigest(),
    }
(DEST / "native.json").write_text(json.dumps(out, indent=2) + "\n")
