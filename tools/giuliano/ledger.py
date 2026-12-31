"""Compare full browser and native ledgers by seed. Uses only the standard library."""
import csv
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

here = Path(__file__).resolve().parent
reports = Path(sys.argv[1]) if len(sys.argv) > 1 else here
root = here.parents[1] / "docs" / "lab" / "giuliano"
inputs = ("manifest.js", "index.js", "world.js", "python.js", "../runner.js")


def rows(path):
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def summary(group):
    keys = ("ticks", "images", "refImages", "sameImages", "pushes", "refPushes")
    flags = ("passed", "verdictMatch", "ticksMatch", "commandsMatch", "robotMatch")
    totals = {key: sum(int(x[key]) for x in group) for key in keys}
    for key in flags:
        assert all(x[key] in {"true", "false"} for x in group)
        totals[key] = sum(x[key] == "true" for x in group)
    totals["trials"] = len(group)
    totals["maxStartError"] = max(float(x["maxStartError"]) for x in group)
    return totals


report = json.loads((reports / "holdout.json").read_text())
assert report["implementation"] == hashlib.sha256(b"".join(
    (root / name).read_bytes() for name in inputs
)).hexdigest()
assert report["reference"] == "acacc06f6d6a6689270065eb51cc08f3466db51c7beb3fb477a227a279758a2f"
native = rows(here / "results.csv")
browser = rows(reports / "holdout.csv")
assert len(native) == len(browser) == 5000
by_seed = {r["seed"]: r for r in native}
assert len(by_seed) == len(native)
groups = defaultdict(list)
detail = 0
for item in browser:
    assert item["seed"].startswith("seed-")
    ref = by_seed.pop(item["seed"][5:])
    split = ("regular", "shift")[int(item["shift"])]
    task = item["task"]
    assert (task, split, item["layout"]) == (ref["task"], ref["split"], ref["layout"])
    groups[task + "-" + split].append(item)
    assert ref["native_pass"] == ref["published_pass"] == "1"
    assert ref["native_ticks_match_published"] == "1"
    assert item["passed"] == item["verdictMatch"] == item["ticksMatch"] == "true"
    assert item["ticks"] == ref["native_ticks"]
    assert item["images"] == item["refImages"] == ref["native_frames"]
    assert 0 <= int(item["sameImages"]) <= int(item["images"])
    assert item["pushes"] == item["refPushes"]
    if ref["chrome_pass"]:
        detail += 1
        assert ref["chrome_pass"] == "1"
        assert item["ticks"] == ref["chrome_ticks"]
        assert item["images"] == ref["chrome_frames"]
        assert item["sameImages"] == ref["chrome_frames_match_published"]
        assert (item["robotMatch"] == "true") == (ref["chrome_robot_match_published"] == "1")
        assert (item["commandsMatch"] == "true") == (ref["chrome_tape_match_published"] == "1")
assert detail == 50 and not by_seed
assert len(groups) == 10
for group in groups.values():
    assert sorted(int(x["layout"]) for x in group) == list(range(500))
assert summary(browser) == report["total"]
assert {k: summary(group) for k, group in groups.items()} == report["groups"]
assert not report["verdictDifferences"] and not report["timingDifferences"]
print("5,000 seeds, 10 groups and 50 detailed browser comparisons agree.")
print(report["total"])
