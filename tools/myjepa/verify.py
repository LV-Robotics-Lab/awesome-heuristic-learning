"""Check a complete myjepa RGB evaluation against the author's published report."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path


TASKS = ("jepa", "cube", "marker", "buds", "push")
AUTH = "reports/rgb/rgb-test-1798549088498491896"
PIN = "e95d4ab2b841a7b1eec80c48d42be0c1657407fc"


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def require(test, label):
    if not test:
        raise ValueError(label)


def load(path):
    return json.loads(path.read_text())


def check(root, run):
    cfg, report = (root / AUTH / name for name in ("config.json", "summary.json"))
    require(sha(cfg) == "38acd1420069e8dc38d417898745491c91a5a9e74f297d8d6fd3a9434b428402", "Published configuration")
    require(sha(report) == "184f7b88c8b28fe4379951f4658d9f089161209950351686a17be921fefed7fd", "Published summary")
    original, published = load(cfg), load(report)
    config, summary = load(run / "config.json"), load(run / "summary.json")
    for field in ("split", "root", "n", "files", "bytes", "policy", "observation", "mujoco", "numpy", "rig"):
        require(config[field] == original[field], field)
    for name, digest in original["files"].items():
        require(sha(run / name) == digest == sha(root / name), name)
    manifest, logs = run / "manifest.jsonl", run / "results.jsonl"
    require(sha(manifest) == config["manifest"], "Local manifest")
    require(sha(logs) == summary["results"], "Local results")
    totals = Counter()
    errors = {name: Counter() for name in TASKS}
    failures = []
    count = 0
    with manifest.open() as cases, logs.open() as rows:
        for count, (case, row) in enumerate(zip(cases, rows, strict=True), 1):
            scene, outcome = json.loads(case), json.loads(row)
            j, i = divmod(count - 1, len(TASKS))
            task = TASKS[i]
            seed = (config["root"] << 36) | (j << 4) | (i << 1) | 1
            require(scene["task"] == task == outcome["task"], f"Task {count}")
            require(scene["seed"] == seed == outcome["seed"], f"Seed {count}")
            require(type(outcome["ok"]) is bool, f"Outcome {count}")
            totals[task] += outcome["ok"]
            errors[task].update(outcome["errors"])
            if not outcome["ok"]:
                failures.append({"task": task, "trial": j + 1, "errors": outcome["errors"]})
    n = config["n"]
    require(count == n * len(TASKS), "Missing or extra trials")
    results = {}
    for task in TASKS:
        observed = summary["tasks"][task]
        ref = published["tasks"][task]
        for key, value in {"successes": totals[task], "n": n, "rate": totals[task]/n, "errors": dict(errors[task])}.items():
            require(value == observed[key] == ref[key], f"{task} {key}")
        results[task] = {"successes": totals[task], "n": n, "errors": dict(errors[task]),
                         "lower_bound_delta": observed["lower"] - ref["lower"]}
    return {
        "reference": PIN, "root": str(config["root"]),
        "versions": {k: config[k] for k in ("python", "numpy", "mujoco")},
        "successes": sum(totals.values()), "episodes": count, "task_counts_match": True,
        "source_files_match": len(original["files"]),
        "manifest": {"same_bytes": original["manifest"] == config["manifest"],
                     "published": original["manifest"], "local": config["manifest"]},
        "results": {"same_bytes": summary["results"] == published["results"],
                    "published": published["results"], "local": summary["results"]},
        "by_task": results, "local_failures": failures,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("repository", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    print(json.dumps(check(args.repository, args.run), ensure_ascii=False, indent=2))
