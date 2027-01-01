"""Match fresh Gymnasium flights to the pinned archive, including both repair tests."""
import argparse
import csv
import gzip
import json
from collections import Counter
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("study", type=Path, help="Path to selected/menu in the study")
parser.add_argument("panel", type=Path)
parser.add_argument("suffix", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()


def load(path, free=False):
    rows = {}
    with (gzip.open if path.suffix == ".gz" else open)(path, "rt", newline="") as f:
        for row in csv.DictReader(f):
            k = (int(row["seed"]), row["branch_code"] if free else int(row.get("mask", row.get("version"))))
            assert k not in rows, (path, k)
            rows[k] = row
    return rows


def check(reference, rows):
    assert rows.keys() == reference.keys()
    error = 0.
    for k, r in rows.items():
        ref = reference[k]
        for field in ("steps", "land", "solved", "terminated", "truncated"):
            assert int(r[field]) == int(ref[field]), (k, field)
        delta = abs(float(r["return"]) - float(ref.get("score", ref.get("return"))))
        assert delta < 1e-8, (k, delta)
        error = max(error, delta)
    return {"matched": len(rows), "largestScoreError": error}


ref = load(args.study / "episodes.csv.gz")
extra = load(args.study / "repairs.csv.gz")
assert len(ref) == 19 * 1024 and len(extra) == 2 * 1024
assert not ref.keys() & extra.keys()
rows = load(args.panel)
assert set(rows) == {(s, i) for s in range(72000, 73024) for i in range(21)}
panel = check(ref | extra, rows)
paths = load(args.suffix, free=True)
suffix = check(load(args.study / "repro/example_72050.csv", free=True), paths)
codes = set()
for (seed, code), row in paths.items():
    assert seed == 72050 and row["version"] == "free" and not int(row["land"])
    assert int(row["first_predicate"]) == 117 and int(row["steps"]) == 117 + len(code)
    assert set(code) <= set("0123")
    codes.add(code)
assert all(code[:i] not in codes for code in codes for i in range(len(code)))
width = max(map(len, codes))
assert sum(4 ** (width - len(c)) for c in codes) == 4 ** width
suffix["byLength"] = dict(Counter(map(len, codes)))
one = [(rows[s, 15], rows[s, 19]) for s in range(72000, 73024) if int(rows[s, 15]["first_U"]) >= 0]
pulse = {
    "triggered": len(one),
    "straighter": sum(abs(float(a["tilt_after_first_U"])) > abs(float(b["tilt_after_first_U"])) for a, b in one),
    "gained": sum(int(a["land"]) < int(b["land"]) for a,b in one),
    "lost": sum(int(a["land"]) > int(b["land"]) for a,b in one),
}
out = dict(panel=panel, freeAt117=suffix, reverseFirstJet=pulse)
verified = json.loads(Path(__file__).with_name("switching.json").read_text())["verified"]
with (args.study / "repro/menu_cases.csv").open() as f:
    source = list(csv.DictReader(f))
for r in source:
    v = verified[r["seed"]]
    assert v["leaves"] == int(r["leaves"]) and abs(v["best"] - float(r["best_return"])) < 1e-8
out["publishedFailureTrees"] = dict(matched=len(source), leaves=sum(int(r["leaves"]) for r in source))
misses = {str(s) for s in range(72000, 73024) if not any(int(rows[s, i]["land"]) for i in range(16))}
assert verified.keys() <= misses
out["fixedMisses"] = len(misses)
out["boundedSearchOpen"] = sorted(map(int, misses - verified.keys()))
print(out)
args.output.write_text(json.dumps(out, sort_keys=True, indent=2) + "\n")
