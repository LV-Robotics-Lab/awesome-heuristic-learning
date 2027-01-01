"""Recount the release and contrast independent experiments by layout, paint and program."""
import argparse
import csv
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
import subprocess
import sys

from inputs import LAYOUTS, MANIFEST, PAINTS, PINS, PROGRAMS, OUT, read, reviewed

T = Path(__file__).resolve().parent
STARTS = [i for group in LAYOUTS.values() for i in group]
MATCH = ("301", "302", "303", "305", "306", "307")
ALL = set(product(STARTS, PAINTS, PROGRAMS))


def key(row):
    return row["layout"], row["paint"], row["edit"]


def history(green):
    # Run only the exact reviewed recount script. -I isolates it from local modules.
    sources = reviewed(green)
    subprocess.run([sys.executable, "-I", str(green / "recount.py")], check=True, stdout=sys.stderr)
    released = list(csv.DictReader(sources["trials.csv"].decode().splitlines()))
    cases = {key(r): r for r in released}
    starts = sorted({i for i, _, _ in cases}, key=int)
    return dict(origin=f'https://github.com/{PINS["repo"]}/tree/{PINS["sha"]}/green-j',
                trials_sha256=PINS["files"]["trials.csv"], cases=len(released),
                layouts={t: [int(i) for i in starts if cases[i, PAINTS[0], "yq"]["task"] == t] for t in LAYOUTS},
                passes=sum(int(r["passed"]) for r in released),
                byProgram={e: [sum(int(cases[i, p, e]["passed"]) for i in starts)
                               for p in PAINTS] for e in PROGRAMS},
                matchingSix=primary(cases, starts, ["actions_sha256", "rgb_sha256",
                                                     "qpos20ms_sha256", "frame_calls"]),
                primaryStepsPerProgram=sum(int(cases[i, p, "301"]["commands"]) for i in starts for p in PAINTS[:2]),
                primaryFramesPerProgram=sum(int(cases[i, p, "301"]["frames"]) for i in starts for p in PAINTS[:2]))


def primary(cases, starts, fields):
    def equal(i, p, f):
        ref = cases[i, p, MATCH[0]][f]
        return all(cases[i, p, e][f] == ref for e in MATCH)
    action = fields[0]
    counts = [len({cases[i, PAINTS[2], e][action] for e in MATCH}) for i in starts]
    return dict(programs=MATCH, primaryPairs=len(starts)*2,
                identicalAcrossSix={f: sum(equal(i, p, f) for i in starts for p in PAINTS[:2])
                                    for f in fields},
                greenActionGroupCounts=counts)


def load(path):
    rows = list(map(json.loads, path.read_text().splitlines()))
    cases = {key(r): r for r in rows}
    assert len(rows) == len(cases) == 324 and set(cases) == ALL
    for k, r in cases.items():
        result = r["result"]
        assert isinstance(result["success"], bool)
        assert 0 < r["steps"] <= 30000 and 0 < len(r["calls"]) <= 100
        assert all(0 <= i <= r["steps"] and c in [0, 1, 2] for i, c in r["calls"])
        for name in ["actions", "rgb", "qpos", "initial"]:
            assert len(bytes.fromhex(r[name])) == 32
        if "error" not in result:
            assert result["frames"] == [sum(c == j for _, c in r["calls"]) for j in range(3)]
            assert result["steps"] == r["steps"]
            if result["success"]:
                assert result["stable"] and result["mm"] < 5 and result["deg"] < 5
                assert result["shifts"] == (2 if k[0] in LAYOUTS["jepa_perturbation"] else 0)
        if "decisions" in r:
            assert len(r["decisions"]) == len(r["calls"])
            assert all(dec[0] == eye and dec[1] > 0 for dec, (_, eye) in zip(r["decisions"], r["calls"]))
    hashes = [{cases[i, p, e]["initial"] for p in PAINTS for e in PROGRAMS} for i in STARTS]
    assert all(len(group) == 1 for group in hashes) and len(set.union(*hashes)) == 12
    return cases


def summarize(cases, path):
    def scores(edit, starts):
        return [sum(cases[i, p, edit]["result"]["success"] for i in starts) for p in PAINTS]
    return dict(cases=len(cases), passes=sum(r["result"]["success"] for r in cases.values()),
                byProgram={e: scores(e, STARTS) for e in PROGRAMS},
                byTask={t: {e: scores(e, ids) for e in PROGRAMS} for t, ids in LAYOUTS.items()},
                matchingSix=primary(cases, STARTS, ["actions", "rgb", "qpos", "calls"]),
                primaryStepsPerProgram={e: sum(cases[i, p, e]["steps"] for i in STARTS for p in PAINTS[:2])
                                        for e in MATCH},
                primaryFramesPerProgram={e: sum(len(cases[i, p, e]["calls"]) for i in STARTS for p in PAINTS[:2])
                                         for e in MATCH},
                totalSteps=sum(r["steps"] for r in cases.values()),
                totalFrames=sum(len(r["calls"]) for r in cases.values()),
                timeouts=sum(r["result"].get("error") == "timeout" for r in cases.values()),
                evidence=path.name, sha256=sha256(path.read_bytes()).hexdigest())


def compare(a, b):
    mismatch = {}
    fields = {
        "initial": lambda r: r["initial"],
        "verdict": lambda r: r["result"]["success"],
        "steps": lambda r: r["steps"],
        "frameCounts": lambda r: r["result"].get("frames"),
        "cameraOrder": lambda r: [eye for _, eye in r["calls"]],
        "cameraSchedule": lambda r: r["calls"],
        "shifts": lambda r: r["result"].get("shifts"),
        "stable": lambda r: r["result"].get("stable"),
        "actions": lambda r: r["actions"],
        "rgb": lambda r: r["rgb"],
        "qpos": lambda r: r["qpos"]
    }
    for name, field in fields.items():
        mismatch[name] = [k for k in a if field(a[k]) != field(b[k])]
    worst = {}
    for k in ("steps", "mm", "deg"):
        def value(r):
            return r["steps"] if k == "steps" else r["result"].get(k)
        diff = {i: abs(value(a[i])-value(b[i])) for i in a if value(a[i]) is not None and value(b[i]) is not None}
        high = max(diff, key=diff.get)
        worst[k] = dict(n=len(diff), maximum=diff[high], case=high, native=value(a[high]), browser=value(b[high]))
    return dict(sameCount={name: len(a)-len(l) for name, l in mismatch.items()},
                differentVerdicts=mismatch["verdict"], differentFrameCounts=mismatch["frameCounts"],
                maxAbsoluteDifference=worst)


def baseline(rgb, trial, native, web):
    # These are YQ's own 1,593-byte entry on the original blue paint, not
    # Satori trials. The entry expands to the pinned compact.py used here.
    chunks = {
        "pairs-0-70.jsonl": "b69e8c2de7bcbd7f858ec0d5fc8488308207c1b2a06e340419c24aaae59db059",
        "pairs-70-140.jsonl": "a9e626acdf4315445d4b8a9b3b9f3334624f11776870c461516b243574e4533e",
        "pairs-140-210.jsonl": "10bc6fa5a0d5d4f5133b35d90cc406e07da93ca434ee8c562175ea424e5643e8"
    }
    published = {}
    for file, digest in chunks.items():
        raw = read(rgb / "results/match" / file, digest)
        for item in map(json.loads, raw.splitlines()):
            i = item["index"]
            if i in STARTS:
                assert str(item["seed"]) == trial[str(i)]["seed"]
                published[i] = item["entry"]
    result = {"sha256": chunks, "layouts": STARTS}
    for label, runs in [("native", native), ("browser", web)]:
        tests = [runs[i, "JEPA", "yq"]["result"] for i in STARTS]
        same = {k: sum(x.get(k) == published[i][k] for i, x in zip(STARTS, tests))
                for k in ("success", "stable", "steps", "frames", "shifts")}
        delta = [x.get("steps", 0) - published[i]["steps"] for i, x in zip(STARTS, tests)]
        result[label] = dict(sameCount=same, stepDelta=delta, maxAbsoluteSteps=max(map(abs, delta)))
    return result


def main():
    if not __debug__:
        raise ValueError("Run without -O")
    parser = argparse.ArgumentParser()
    parser.add_argument("green", type=Path)
    parser.add_argument("--rgb", type=Path, help="Also compare the original blue YQ cases to the YQ release")
    parser.add_argument("--native", type=Path, default=T / "native.jsonl")
    parser.add_argument("--browser", type=Path, default=T / "browser.jsonl")
    args = parser.parse_args()
    study = history(args.green)
    a, b = load(args.native), load(args.browser)
    native = summarize(a, args.native)
    web = summarize(b, args.browser)
    audit = compare(a, b)
    trial = json.loads((OUT / "files.json").read_text())
    record = dict(paintOrder=PAINTS, published=study,
                  independent=dict(sourceManifestSHA256=MANIFEST, layouts=LAYOUTS,
                                   seeds={i: trial[str(i)]["seed"] for i in STARTS},
                                   selection="First six standard records per task, zero-based JEPA RGB indices.",
                                   native=native, browser=web, paired=audit))
    if args.rgb:
        record["publishedYQBaseline"] = baseline(args.rgb, trial, a, b)
    print(json.dumps(record, indent=2, ensure_ascii=False, allow_nan=False))


if __name__ == "__main__":
    main()
