"""Generate the outcome index used after the local trajectory hash matches.
Pass --partial only for local development while the upstream runs are in flight.
"""
import argparse
from pathlib import Path
import hashlib
import json
import csv
from collections import Counter

here = Path(__file__).resolve().parent
web = here.parents[1]/"docs/lab/g1trail"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("work",type=Path)
parser.add_argument("--partial",action="store_true")
args = parser.parse_args()

def read(name):
    return json.loads((args.work/name).read_text())
meta=read("inputs.json")
catalog={}
rows=[]
for key, info in meta.items():
    if args.partial and not (args.work/(key+".verified")).is_file():continue
    result=read(key+".verified")
    ref=read(key+".gold")
    assert result["same"] and result["sha256"]==ref["sha256"] and ref["count"]==result["steps"], key
    assert result["chunks"]==ref["chunks"] and not ref["warning"],key
    score=ref["score"]
    published=info["source"]
    local={k:score[k] for k in ("reason","seconds","peak_speed","stand","turns",
                              "front","rear","target","onset","front_step","rear_step") if k in score}
    if key[0]!='a':
        assert (score["reason"]=="success")==bool(score["success"])
        local["passed"]=sum(score["phases"].values())
        local["phases"]=len(score["phases"])
    catalog[key]={**info,"judge":local,"steps":ref["count"],"proof":ref["chunks"]}
    rows.append([key,info["seed"],published.get("reason","paired"),published.get("seconds",60),
                 score["reason"],score["seconds"],ref["count"],result["frames"],result["calls"],ref["sha256"],ref["chunks"]])

if not args.partial:
    assert len(rows)==202
    with (here/"checks.csv").open("w",newline="") as f:
        w=csv.writer(f,lineterminator="\n")
        w.writerow(["route","seed","author_result","author_seconds","wasm_result","wasm_seconds","physics_steps","control_cycles","instrumented_visits","qpos_sha256","proof_sha256"])
        w.writerows(rows)
for prefix in ["t","s"]:
    trials=[r for r in rows if r[0][0]==prefix]
    print(prefix,len(trials),Counter(r[4] for r in trials),sum((r[4]=="success")== (r[2]=="success") for r in trials),"same verdict")
print("steps, cycles, visits",*(sum(r[j] for r in rows) for j in range(6,9)))
data={"base":hashlib.sha256((web/"tracks/base.bin").read_bytes()).hexdigest(),
      "pair":read("pair.json"),"courses":catalog}
(web/"courses.json").write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(",",":"))+"\n")
