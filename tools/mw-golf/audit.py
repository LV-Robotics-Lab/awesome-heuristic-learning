"""Check a browser report against the published table and native records.

This reads no web pages and runs no simulation. Give the same checkout and
reference directory used by compare.mjs. The optional output directory defaults
to the report next to this file.
"""
import argparse
import csv
from hashlib import sha256
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LAB = ROOT.parents[1] / "docs/lab/mw-golf"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("records", type=Path)
    p.add_argument("output", type=Path, nargs="?", default=ROOT)
    args = p.parse_args()
    raw = (args.checkout / "results/verified.json").read_bytes()
    assert sha256(raw).hexdigest() == "7ff05bdfe20f33136e506e65f902711664a3c26df6540def76a3b3b5f925ad98"
    author = {k: v for k, v in json.loads(raw).items() if k.startswith("mw-")}
    meta = json.loads((LAB / "fixtures.js").read_text().split("fixtures=")[-1].strip()[:-1])
    report = json.loads((args.output / "checks.json").read_text())
    profiles = json.loads((args.output / "profiles.json").read_text())
    assert meta["rev"] == report["revision"] == "27be6f38f7f6bae18d95d5cf1020db3eb769c311"
    assert set(report["tasks"]) == set(profiles) == set(meta["models"]) == set(author)
    assert report["seedFirst"] == 300000 and report["seedLast"] == 300499
    with (args.output / "results.csv").open(newline="") as f:
        entries = list(csv.DictReader(f))
    assert len(entries) == 5000
    for task, original in author.items():
        rows = [{key: float(v) for key, v in values.items() if key != "task"}
                for values in entries if values["task"] == task]
        assert [r["seed"] for r in rows] == list(range(300000, 300500))
        assert all(math.isfinite(x) for r in rows for x in r.values())
        threshold = meta["models"][task]["limit"] * 1000
        checks = report["tasks"][task]
        calls = profiles[task]
        assert calls[0][:2] == ["o", "tick"] and calls[-1][0] == "success"
        solving = next(line[2] for line in calls if line[0] == "physics")
        assert any(c["path"].endswith(" › mj_step") and c["n"] == 5 for c in solving)
        for r in rows:
            seed = int(r["seed"])
            native = json.loads((args.records / task / f"{seed}.json").read_text())["result"]
            assert r["author_ok"] == (seed not in original["failed"])
            assert r["native_ok"] == native["success"] and r["native_steps"] == native["steps"]
            assert r["shared"] == min(r["native_steps"], r["chrome_steps"])
            for column in ("native", "chrome"):
                steps, success = r[column + "_steps"], r[column + "_ok"]
                assert steps.is_integer() and 1 <= steps <= 500 and success in (0, 1)
                assert success or steps == 500
                # CSV values use eight significant decimal digits.
                gap = r[column + "_gap_mm"]
                assert abs(gap-threshold) < .00001 or success == (gap <= threshold)
            assert r["visits"] == len(calls) * r["chrome_steps"]
            if r["first_contact"] > 0:
                assert r["first_contact"] <= r["chrome_steps"] and r["first_geom"] >= 0
                assert r["first_distance_mm"] <= 1.000001
            else:
                assert r["first_contact"] == r["first_geom"] == -1 and r["first_distance_mm"] == 0
            for start, count in (("first_diff", "diff_actions"), ("first_choice_diff", "choice_diff_count")):
                assert 0 <= r[start] <= r["shared"] and 0 <= r[count] <= r["shared"]
                assert bool(r[start]) == bool(r[count])
        assert checks["n"] == len(rows)
        assert checks["contactTrials"] == sum(r["first_contact"] > 0 for r in rows)
        assert checks["author"] == original["success"] and checks["authorMeanSteps"] == original["mean_steps"]
        for prefix in ("author", "native", "chrome"):
            fails = [int(r["seed"]) for r in rows if not r[prefix + "_ok"]]
            assert checks[prefix + "Failed"] == fails
            assert checks[prefix] == len(rows) - len(fails)
        for key, attr in (("nativeDecisions", "native_steps"), ("chromeDecisions", "chrome_steps"),
                          ("differentActions", "diff_actions"), ("traceVisits", "visits"),
                          ("differentChoices", "choice_diff_count"), ("shared", "shared"),
                          ("sameInputRawDifferent", "fixed_raw_mismatch"),
                          ("sameInputActionDifferent", "fixed_clip_mismatch")):
            assert checks[key] == sum(r[attr] for r in rows)
        for key, attr in (("maxFirstQpos", "first_qpos"), ("maxAction", "max_action"),
                          ("maxObs", "max_obs"), ("maxQpos", "max_qpos"),
                          ("maxGapDeltaMM", "max_score_mm"), ("sameInputRawMax", "fixed_raw_max"),
                          ("sameInputActionMax", "fixed_clip_max")):
            assert math.isclose(checks[key], max(r[attr] for r in rows), rel_tol=6e-8)
        assert checks["sameStop"] == sum(r["native_steps"] == r["chrome_steps"] for r in rows)
        assert checks["nativeChromeDifferent"] == [int(r["seed"]) for r in rows if r["native_ok"] != r["chrome_ok"]]
        assert checks["authorNativeDifferent"] == [int(r["seed"]) for r in rows if r["author_ok"] != r["native_ok"]]
        print(task, checks["author"], checks["native"], checks["chrome"], "same step", checks["sameStop"])
    print(len(entries), "rows checked")


if __name__ == "__main__":
    main()
