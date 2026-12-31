"""Reconcile the supplied browser summary with the per-seed and manual-trial tables."""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from package import checked, ENTRY, FIRST, IP


def fields(path):
    with path.open(newline="") as f:
        return [{k: float(v) for k, v in row.items()} for row in csv.DictReader(f)]


def audit(upstream, data):
    original, board = checked(upstream)
    if (IP / "tantansir.py.txt").read_bytes() != original[ENTRY]:
        raise ValueError("Policy bytes differ")
    release = (IP / "release.json").read_bytes()
    if hashlib.sha256(release).hexdigest() not in (IP / "runtime.js").read_text():
        raise ValueError("Unexpected browser manifest")
    checks = json.loads((data / "checks.json").read_bytes())
    rows = fields(data / "results.csv")
    totals = checks["comparison"]
    assert checks["board"] == board
    assert len(rows) == totals["starts"] == 500
    assert [r["seed"] for r in rows] == list(range(FIRST, FIRST + 500))
    assert totals["first"] == FIRST and totals["last"] == FIRST + 499
    for r in rows:
        assert all(map(math.isfinite, r.values()))
        assert r["visits"] == 11 * r["chrome_steps"] + 3
        assert r["shared"] == min(r["native_steps"], r["chrome_steps"])
        for system in ["native", "chrome"]:
            assert r[system + "_ok"] == (r[system + "_return"] >= 950)
        for key in ["raw", "action", "obs", "half", "angle", "force", "fixed_raw", "fixed_action"]:
            count, first, peak = (r[key + "_" + k] for k in ("different", "first", "max"))
            assert 0 <= count <= r["shared"] and (count > 0) == (first > 0) == (peak > 0)
    for k in ("visits", "shared", "status_changed", "native_steps", "chrome_steps", "native_ok",
              "chrome_ok", "native_return", "chrome_return"):
        assert totals[k] == sum(r[k] for r in rows)
    for k in rows[0]:
        if k.endswith("_max") or "_peak_" in k:
            assert totals[k] == max(r[k] for r in rows)
        if k.endswith("_different"):
            assert totals[k] == sum(r[k] for r in rows)
    for k, name in [("ok", "outcomes"), ("steps", "stops"), ("return", "returns")]:
        assert totals[name + "_same"] == sum(r["native_" + k] == r["chrome_" + k] for r in rows)
    assert totals["native_ok"] == board["success"]
    assert totals["native_steps"] == board["mean_steps"] * board["n"]
    assert totals["fixed_action_different"] == 0 and totals["reset_max"] == 0
    assert totals["status_changed"] == 0 and totals["angle_max"] < 2e-9
    profile = json.loads((data / "profiles.json").read_bytes())
    for phase in ["1", "2"]:
        assert len(profile[phase]) == 11
        for key, file, line, stack in profile[phase]:
            assert stack[0] == "episode"
            if key in {"tick1", "tick2"}:
                assert stack[-1] == "mj_step" and "physical.tick(" in (IP / file).read_text().splitlines()[line-1]
    trials = fields(data / "trials.csv")
    assert len(trials) == 14 and len({(r["seed"], r["decision"], r["manual_command"]) for r in trials}) == 14
    cuts = {}
    for r in trials:
        assert all(map(math.isfinite, r.values()))
        assert r["native_steps"] == r["chrome_steps"]
        assert r["native_success"] == r["chrome_success"]
        assert r["native_return"] == r["chrome_return"] == r["chrome_steps"] - r["terminated"]
        assert r["chrome_success"] == (r["chrome_return"] >= 950)
        assert r["terminated"] == (abs(r["chrome_end_angle"]) > .2)
        if r["seed"] == FIRST and r["manual_command"] == -3:
            cuts[r["decision"]] = r["chrome_return"]
    assert cuts[850] == 949 and cuts[851] == 950
    print("Verified", len(rows), "scored starts,", int(totals["shared"]), "shared decisions,",
          len(trials), "separate trials")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("checkout", type=Path)
    p.add_argument("--data", type=Path, default=HERE)
    args = p.parse_args()
    audit(args.checkout, args.data)
