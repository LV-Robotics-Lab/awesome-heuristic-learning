"""Verify the published CSV and compare observed execution to plain bench.run.

Supply a checkout of Angrycain/heuristic-learning-jepa at the commit in pins.json.
This script reads exactly seven reviewed Python files. No subprocess or network.
"""
import argparse
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
ADAPTER = HERE.parents[1] / "docs/lab/word-switch"
PINS = json.loads((ADAPTER / "pins.json").read_text())


def checked(base, name, group):
    data = (base / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != PINS[group][name]:
        raise ValueError("Digest mismatch for " + name)
    return data


def archive(base):
    frozen = json.loads(checked(base, "frozen.json", "reference"))
    text = checked(base, "holdout.csv", "reference").decode()
    rows, starts = {}, {}
    counts = {p: dict.fromkeys(frozen["modes"], 0) for p in frozen["policies"]}
    for r in csv.DictReader(text.splitlines()):
        p, m, s = r["policy"], r["mode"], int(r["seed"])
        key = p, m, s
        assert frozen["first_seed"] <= s < frozen["first_seed"]+frozen["n"]
        assert key not in rows and r["split"] == "test" and int(r["moves"]) <= frozen["limit"]
        group = (s, m if m in ("combo", "tilt") else "shared")
        assert r["start"] == starts.setdefault(group, r["start"])
        counts[p][m] += int(r["ok"])
        rows[key] = r
    assert len(rows) == 9600 and len(starts) == len(set(starts.values())) == 1200
    return rows, dict(trials=len(rows), seeds=frozen["n"], initial_digests=len(starts),
                      versions=frozen["versions"], successes=counts)


def run(base, out):
    with TemporaryDirectory() as work:
        src = Path(work)
        for key in PINS["files"]:
            (src / key).write_bytes(checked(base, key, "files"))
        assert checked(ADAPTER, "observe.py", "adapters")
        sys.path[:0] = [str(src), str(ADAPTER)]
        import bench
        import observe
        assert Path(bench.__file__).parent == src
        rows, report = archive(base)
        suite = []
        for trial in json.loads((HERE / "trials.json").read_text()):
            args = observe.arguments(trial)
            plain, trace = bench.run(*args, trace=True)
            events = []
            def save(event, image):
                events.append(event)
            stop = observe.traced(trial, save)
            assert plain == stop["result"] and trace["history"] == stop["history"]
            events.append(stop)
            actual = {k: str(v) for k, v in plain.items()}
            reference = rows.get((args[0], args[1], args[2])) if args[3] == "test" else None
            difference = [k for k in plain if actual[k] != reference[k]] if reference else None
            assert events[-1]["tick"] == 40 + 551 * plain["moves"] + 100
            rgb = [e["digest"] for e in events if e["kind"] == "rgb"]
            # All 117 qpos entries at every stop, including each 30 Hz frame
            # and the exact endpoints of arm phases, retained only for comparison.
            suite.append(dict(input=trial, result=plain, archive_differences=difference,
                              history=trace["history"], rgb=rgb,
                              stops=[[e["file"], e["pos"], e["kind"], e["owner"], e["tick"]]
                                     for e in events],
                              q=[e["q"] for e in events]))
            print(plain["policy"], plain["mode"], plain["seed"], plain["final"], plain["moves"],
                  "moves,", len(events), "stops, CSV", difference)
        native = json.loads(observe.describe())
    with gzip.open(out, "xt", compresslevel=1, encoding="utf8") as file:
        json.dump(dict(upstream=PINS["sha"], archive=report, native=native, suite=suite),
                  file, allow_nan=False, separators=(",", ":"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    run(args.source, args.output)
