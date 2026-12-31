"""Compare every available author aggregate and disclosed miss with the replicated CSVs."""
import csv
import hashlib
import json
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
STARTS = list(range(300000, 300500))
TASKS = {"cartpole": 25, "acrobot": 22, "mountaincar": 37, "mountaincar-cont": 20, "pendulum": 29}


def compare(folder):
    raw = (folder / "results/verified.json").read_bytes()
    blob = hashlib.sha1(b"blob %d\0" % len(raw) + raw).hexdigest()
    if blob != "4bbc724fcd785137a733a9fcbc190b19a73474af":
        raise ValueError("Wrong upstream results. Preserve CRLF from commit 27be6f3.")
    study = json.loads(raw)
    for suffix in ("", "-312"):
        version = f"checks{suffix}.json"
        reports = json.loads((HERE / version).read_bytes())["tasks"]
        with (HERE / f"results{suffix}.csv").open(newline="") as f:
            rows = list(csv.DictReader(f))
        assert len(rows) == 2500
        for task, size in TASKS.items():
            group = [x for x in rows if x["task"] == task]
            report = reports[task]
            official = study[task]
            assert official["file"] == f"tasks/{task}.py" and official["bytes"] == size
            assert [int(x["seed"]) for x in group] == STARTS
            assert all(x["native_ok"] == x["chrome_ok"] and x["native_steps"] == x["chrome_steps"]
                       and int(x["fixed_action_diff"]) == 0 and int(x["first_stop"]) == 0
                       and float(x["reset_obs"]) == float(x["reset_state"]) == 0 for x in group)
            assert sum(int(x["visits"]) for x in group) == report["visits"]
            assert sum(int(x["action_diff"]) for x in group) == report["action_diff"]
            for name in ("chrome", "native"):
                steps = [int(x[name + "_steps"]) for x in group]
                ok = [int(x[name + "_ok"]) for x in group]
                ret = [float(x[name + "_return"]) for x in group]
                failed = [seed for seed, success in zip(STARTS, ok) if not success]
                assert sum(ok) == official["success"] == report[name]["ok"]
                assert sum(steps) == report[name]["steps"]
                assert len(group) == official["n"] and sum(ok)/len(group) == official["rate"]
                assert sum(steps)/len(group) == official["mean_steps"]
                assert sum(n*s for n, s in zip(steps, ok))/sum(ok) == official["mean_steps_when_solved"]
                assert failed[:40] == official["failed"] and failed == report[name]["failed"]
                assert math.isclose(sum(ret)/len(ret), report[name]["mean_return"], abs_tol=1e-10, rel_tol=0.)
                if name == "native":
                    assert math.isclose(sum(ret)/len(ret), official["mean_return"], abs_tol=1e-10, rel_tol=0.)
            delta = report["chrome"]["mean_return"] - official["mean_return"]
            print(version, task, sum(ok), "mean return difference", f"{delta:+.9g}",
                  "additional replicated misses", failed[40:])


if __name__ == "__main__":
    compare(Path(sys.argv[1]))
