"""Build a compact, reviewable table by joining version, plan, task and slot."""
import argparse
from collections import Counter
import csv
from hashlib import sha256
import json
import platform
from pathlib import Path

import mujoco
import numpy as np

from inputs import DIGESTS, FAIL, PINS, jobs

NAMES = ("jepa","disturb","marker","pods","cube")


def read(file):
    logs = {}
    for line in file.read_text().splitlines():
        row = json.loads(line)
        key = tuple(row[f] for f in ("version","plan","task","layout"))
        assert key not in logs
        logs[key] = row
    return logs


def run(up, native_file, folder, actions_file, output):
    native = read(native_file)
    chrome = read(folder/"browser.jsonl")
    cases = list(jobs(up,"all"))
    assert len(cases)==len(native)==len(chrome)==1001
    summary = dict(controllers={v:dict(commit=PINS[v],policy_sha256=DIGESTS[v],
                         bytes=(up/v/"sim/policy.py").stat().st_size) for v in PINS},
                   native=dict(system=platform.system(),machine=platform.machine(),
                         python=platform.python_version(),numpy=np.__version__,mujoco=mujoco.__version__),
                   browser=json.loads((folder/"platform.json").read_bytes()),
                   scope="Published source and holdout for each revision. One extra v2 run on v1 cube #57.",
                   holdouts={},cube57={},paired_actions={})
    allrows = []
    for version in PINS:
        rows = []
        folder_name = "holdout_v2" if version=="v2" else "holdout"
        plan_file = up/version/"results"/folder_name/"plan.json"
        for rev, draw, task, layout, archive in cases:
            if rev!=version:
                continue
            key=(rev,draw,task,layout)
            n,b=native[key]["actual"],chrome[key]["actual"]
            assert chrome[key]["step"]*2==round(b["seconds"]*1000)
            seed=archive["seed"]
            assert seed==n["seed"]==b["seed"]
            paired=draw==rev
            fields = dict(version=rev, set=draw, task=task, slot=layout, seed=seed,
                          published=int(archive["passed"]) if paired else "",
                          native=int(n["passed"]),chrome=int(b["passed"]),
                          published_seconds=archive["seconds"] if paired else "",
                          native_seconds=n["seconds"],chrome_seconds=b["seconds"],
                          native_fields=int(archive==n) if paired else "",
                          chrome_fields=int(archive==b) if paired else "",
                          published_mm=archive.get("max_error_mm","") if paired else "",
                          native_mm=n.get("max_error_mm",""),chrome_mm=b.get("max_error_mm",""),
                          published_dual=archive.get("dual_steps","") if paired else "",
                          native_dual=n.get("dual_steps",""),chrome_dual=b.get("dual_steps",""),
                          native_push=n.get("push_target",""),chrome_push=b.get("push_target",""),
                          native_reason=n.get("reason",""),chrome_reason=b.get("reason",""),
                          browser_steps=chrome[key]["step"])
            allrows.append(fields)
            if paired:
                rows.append(fields)
            if seed==FAIL:
                summary["cube57"][rev]=dict(native=n,browser=b)
                if paired:
                    summary["cube57"][rev]["published"]=archive
        assert len(rows)==500
        report=dict(plan_sha256=sha256(plan_file.read_bytes()).hexdigest(),
                    count=len(rows),by_task={})
        for field in ("published","native","chrome","native_fields","chrome_fields","browser_steps"):
            report[field]=sum(r[field] for r in rows)
        for impl in ("native","chrome"):
            report[impl+"_verdict_matches"]=sum(r[impl]==r["published"] for r in rows)
            report[impl+"_time_matches"]=sum(r[impl+"_seconds"]==r["published_seconds"] for r in rows)
        for task in NAMES:
            data=[r for r in rows if r["task"]==task]
            assert len(data)==100
            report["by_task"][task]={f:sum(r[f] for r in data) for f in ("published","native","chrome","native_fields","chrome_fields")}
        report["max_position_error_delta_mm"]=round(max(abs(r["native_mm"]-r["chrome_mm"]) for r in rows if r["native_mm"]!="" and r["chrome_mm"]!=""),6)
        report["browser_native_verdict_matches"]=sum(r["native"]==r["chrome"] for r in rows)
        report["browser_native_time_matches"]=sum(r["native_seconds"]==r["chrome_seconds"] for r in rows)
        report["browser_native_field_matches"]=sum(native[k]["actual"]==chrome[k]["actual"]
            for k in native if k[0]==k[1]==version)
        report["max_chrome_published_error_delta_mm"]=round(max(abs(r["published_mm"]-r["chrome_mm"])
            for r in rows if r["published_mm"]!="" and r["chrome_mm"]!=""),6)
        report["push_targets"]=dict(Counter(r["chrome_push"] for r in rows if r["chrome_push"]))
        summary["holdouts"][version]=report
    samples=json.loads(actions_file.read_bytes())
    assert len(samples)==14
    summary["paired_actions"] = dict(segments=len(samples),commands=sum(s["commands"] for s in samples),
        max_abs=max(s["max_abs"] for s in samples),exact_commands=sum(s["exact_commands"] for s in samples),
        max_start_error=max(s["max_start_error"] for s in samples),
        matched_phase_item_changes=sum(s["matched_phase_item_changes"] for s in samples),
        operations=sum(s["operations"] for s in samples),source_stops=sum(s["highlighted_ops"] for s in samples),
        runs=samples)
    output.mkdir(parents=True,exist_ok=True)
    with (output/"results.csv").open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(allrows[0]),lineterminator="\n")
        writer.writeheader()
        writer.writerows(allrows)
    (output/"checks.json").write_text(json.dumps(summary,indent=2)+"\n")
    print("Wrote",len(allrows),"trials and",len(samples),"paired action checks")
    for v,record in summary["holdouts"].items():
        print(v,record)
    print("Maximum command error", summary["paired_actions"]["max_abs"])


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for field in ("source","native","browser","actions","output"):
        p.add_argument(field,type=Path)
    a=p.parse_args()
    run(a.source,a.native,a.browser,a.actions,a.output)
