"""Recompute the Python/Chromium differences in BROWSER.md from the paired rows."""
import argparse
import csv
import json
from pathlib import Path
import statistics


def read(path):
    rows = {}
    with Path(path).open(newline="") as f:
        for row in csv.DictReader(f):
            key = row["task"], int(row["seed"]), int(row["round"])
            assert key not in rows
            rows[key] = row
    return rows


def inspect(group, local, chrome):
    p = [local[k] for k in group]
    w = [chrome[k] for k in group]
    def changed(keys):
        return [[int(x["seed"]),int(x["round"])] for x,y in zip(p,w) if any(x[f] != y[f] for f in keys)]
    def errors(name):
        return [abs(float(x[name])-float(y[name])) for x,y in zip(p,w)]
    def wins(runs):
        return [int(a["seed"]) for a,b in zip(runs[::2],runs[1::2]) if float(b["score"])>float(a["score"])]
    def means(runs):
        return [statistics.mean(map(float, (r["score"] for r in runs[i::2]))) for i in (0,1)]
    for runs in (p,w):
        assert all(a["start_sha256"]==b["start_sha256"] for a,b in zip(runs[::2],runs[1::2]))
    native_steps = sum(int(x["steps"]) for x in p)
    seq = errors("score")
    i = seq.index(max(seq))
    return dict(episodes=len(p),native_steps=native_steps,browser_steps=sum(int(x["steps"]) for x in w),
                native_control_exact=sum(int(x["native_input_exact"]) for x in w),
                same_input_matching_sha=len(w)-sum(a["actions_sha256"]!=b["native_input_sha256"] for a,b in zip(p,w)),
                paired_resets_exact=len(p)-len(changed(["start_sha256"])),
                closed_matching_sha=len(p)-len(changed(["actions_sha256"])),
                stop_diffs=changed(["steps","end","limit"]),verdict_diffs=changed(["end","limit"]),
                native_means=means(p),browser_means=means(w),
                native_wins=len(wins(p)),browser_wins=len(wins(w)),
                win_changes=sorted(set(wins(p))^set(wins(w))),
                mean_return_abs=statistics.mean(seq),max_return_abs=max(seq),
                worst=[int(w[i]["seed"]),int(w[i]["round"])],
                max_gym_abs=max(errors("gym_score")),
                maxima={field:max(float(x[field]) for x in w if x[field]) for field in w[0]
                        if field.endswith("_abs") or field=="max_step_delta"})


if __name__ == "__main__":
    here=Path(__file__).resolve().parent
    p=argparse.ArgumentParser()
    p.add_argument("browser",nargs="?",type=Path,default=here/"browser.csv")
    p.add_argument("native",nargs="?",type=Path,default=here/"paired.csv")
    p.add_argument("--partial",action="store_true")
    args=p.parse_args()
    a=read(args.native)
    b=read(args.browser)
    assert set(b)<=set(a) and b
    if not args.partial:
        assert set(a)==set(b) and len(b)==768
    print(json.dumps({name:inspect(sorted(k for k in b if k[0]==name),a,b)
                      for name in dict.fromkeys(k[0] for k in b)},indent=2))
