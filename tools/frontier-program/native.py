"""Validate the observer, rewards and draft attribution against the released v13 records."""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import statistics
import sys


HERE = Path(__file__).resolve().parent
DEPLOYED = HERE.parents[1] / "docs/lab/frontier-program"
sys.path.insert(0, str(DEPLOYED))
import observe


def run(release, target):
    replay = (release / "results/v13/replay.json").read_bytes()
    pin = json.loads((HERE / "inputs.json").read_text())
    assert hashlib.sha256(replay).hexdigest() == pin["files"]["results/v13/replay.json"]
    scores = json.loads(replay)["scores"]["frontier-program"]
    report = {
        "revision": pin["revision"], "native": platform.python_version(),
        "observer": hashlib.sha256((DEPLOYED / "observe.py").read_bytes()).hexdigest(),
        "sources": {}, "episodes": 0, "rejected": 0,
    }
    for key, text in observe.PROGRAMS.items():
        print(key[:7], end=" ", flush=True)
        published = scores[key]
        results = report["sources"][key] = {}
        if "error" in published["public"]:
            actual = json.loads(observe.audit(key, 0, 1))
            results.update(actual)
            assert published["public"]["error"] == "dev.py: error: " + actual["error"]["message"]
            assert not published["episodes"] and not any(p["episodes"] for p in published["panels"])
            assert not published["held"]
            print("rejected", actual["error"]["line"], actual["error"]["kind"])
            report["rejected"] += 1
            continue
        results["panels"] = []
        start = 0
        for i, count in enumerate([12] + [60] * 6):
            observed = json.loads(observe.audit(key, start, count))
            rows = observed["rows"]
            reward = statistics.fmean(r["reward"] for r in rows)
            if i == 0:
                public = {m: statistics.fmean(r[m] for r in rows) for m in ("coverage", "auc", "reward")}
                assert public == published["public"]
            elif i == 1:
                assert rows == published["episodes"]
                assert round(reward, 12) == published["held"]
            else:
                transfer = published["panels"][i - 2]
                assert [r["reward"] for r in rows] == transfer["episodes"]
                assert round(reward, 12) == transfer["reward"]
            results["panels"].append({
                "start": start, "count": count, "reward": reward,
                "moves": sum(r["moves"] for r in rows), "decisions": sum(r["decisions"] for r in rows),
                "digest": observed["digest"],
            })
            report["episodes"] += count
            start += count
        print("public, held and five transfer sets matched")
    assert report["episodes"] == 5952 and report["rejected"] == 8
    target.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    print(target, report["episodes"], "episodes,", report["rejected"], "rejections")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("release", type=Path)
    p.add_argument("--output", type=Path, default=HERE / "native.json")
    args = p.parse_args()
    run(args.release, args.output)
