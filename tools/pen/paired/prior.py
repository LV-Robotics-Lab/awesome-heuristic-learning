"""Cross-check against the gallery's prior 365 B Mac and Wasm sweeps.

Only use the archived 16 mm observed-phase runs and the adjusted grip's
17.6 mm runs. Rows with extra timing shifts do not belong to this comparison.
"""
from argparse import ArgumentParser
import csv
from hashlib import sha256
import json
from pathlib import Path


def load(path, keep=lambda row: True):
    with path.open() as f:
        items = [r for r in csv.DictReader(f) if keep(r)]
    rows = {int(r["seed"]): r for r in items}
    assert len(rows) == len(items)
    return rows


def check(name, rows, paths):
    thick = name == "adjusted"
    digests = {p.name: sha256(p.read_bytes()).hexdigest() for p in paths}
    if thick:
        web = host = load(paths[0], lambda r: r["grip"] == name)
    else:
        web, host = map(load, paths)
    assert set(web) == set(host)
    expected = range(845230, 845358) if name != "1024" else range(1845230, 1846254)
    assert set(web) == set(expected)
    result = {}
    for platform, prior in (("chrome", web), ("native", host)):
        outcome, turns, timing, identity = [], [], [], []
        for seed, old in prior.items():
            current = rows[seed]
            assert int(current["changed_rows"]) == 0
            if thick:
                channel = "" if platform == "chrome" else "native_"
                tick, seconds = int(old["tick"]), float(old["seconds"])
                passed = int(old[channel + "pass"])
                score = old[channel + "turns"]
            else:
                tick, seconds = int(web[seed]["observed_tick"]), float(web[seed]["observed_seconds"])
                if platform == "native":
                    passed = int(old["observed_pass"])
                else:
                    passed = int(old["observed_outcome"] == "Pass")
                score = old["observed_turns"]
            if int(current["python_start"]) != tick:
                identity.append(seed)
            if int(current[platform + "_passed"]) != passed:
                outcome.append(seed)
            if f"{float(current[platform + '_turns']):.2f}" != f"{float(score):.2f}":
                turns.append(seed)
            frames = int(current[platform + "_floor"] or 12000)
            if platform == "chrome" and frames != round(200 * seconds):
                timing.append(seed)
        result[platform] = {
            "startTickChanges": identity, "passChanges": outcome, "twoDecimalChanges": turns,
        }
        if platform == "chrome":
            result[platform]["firstFloorOrTimeoutChanges"] = timing
    return dict(releases=len(web), sources=digests, compared=result)


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("new", type=Path, help="noesis.csv produced by compare.py")
    p.add_argument("--archive", type=Path, default=Path(__file__).resolve().parents[1])
    args = p.parse_args()
    archive = args.archive
    small, big = [load(args.new, lambda r: r["mm"] == k and r["set"] != "extra")
                  for k in ("16", "17.6")]
    records = {}
    for key, rows, files in [
        ("128", small, ["selection.csv", "native.csv"]),
        ("1024", small, ["validation.csv", "native-validation.csv"]),
        ("adjusted", big, ["grips.csv"]),
    ]:
        records[key] = check(key, rows, [archive / path for path in files])
    print(json.dumps(records, indent=2))
