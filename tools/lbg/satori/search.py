"""Recreate the bounded search and write the completed small trees in seed order."""
import argparse
import json
import os
import subprocess
from collections import Counter
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("panel", type=Path)
parser.add_argument("out", type=Path, help="Fresh folder for the search")
args = parser.parse_args()
args.out.mkdir(parents=True, exist_ok=False)
root = Path(__file__).parent.resolve()
results = {}
env = {k:v for k,v in os.environ.items() if k not in {"ORDER","TREES","FULL_HEAP"}}


def collect(stage, limit, ids=None, order="", audit=False):
    target = args.out / (stage+".jsonl")
    cmd = ["node", root / "branches.mjs", args.panel, target, str(limit)]
    if ids is not None:
        starts = args.out / (stage+".txt")
        starts.write_text(" ".join(map(str, sorted(ids))))
        if not ids:
            return
        cmd.append(starts)
    options = dict(env, ORDER=order)
    if audit:
        options["TREES"] = str(args.out / "trees.jsonl")
    subprocess.run(cmd, env=options, check=True)
    for line in target.read_text().splitlines():
        row = json.loads(line)
        seed = row["seed"]
        if audit:
            assert row["status"] == "exhausted" and results[seed]["leaves"] == row["leaves"]
        else:
            assert seed not in results or results[seed]["status"] == "open"
            results[seed] = row
    print(stage, dict(Counter(r["status"] for r in results.values())), flush=True)


def selected(status):
    return [seed for seed,row in results.items() if row["status"] == status]


collect("a", 321)
assert len(results) == 279
collect("b", 4097, selected("open"))
collect("c", 8193, selected("open"), "reverse")
collect("e", 500, selected("open"), "sample")
collect("f", 12000, selected("open"), "sample")
collect("completed", max(r["leaves"] for r in results.values())+1, selected("exhausted"), audit=True)
(args.out / "bounded.json").write_text(json.dumps(results, sort_keys=True, indent=2)+"\n")
(args.out / "open.txt").write_text(" ".join(map(str, sorted(selected("open"))))+"\n")
