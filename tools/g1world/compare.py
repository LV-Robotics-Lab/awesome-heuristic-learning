"""Compare fresh joint states and motor targets at each archive timestamp."""
import argparse
import csv
import hashlib
import json
import os
from collections import defaultdict
from pathlib import Path
from statistics import median

for var in ("OPENBLAS_NUM_THREADS","OMP_NUM_THREADS","VECLIB_MAXIMUM_THREADS","MKL_NUM_THREADS","BLIS_NUM_THREADS"):
    os.environ[var]="1"

import numpy as np


def sha(arr):
    return hashlib.sha256(arr.tobytes()).hexdigest()


def compare(args):
    native=json.loads(args.native.read_text())
    fields=[]
    rows=[]
    stats={}
    ui={}
    pairs=defaultdict(list)
    versions={}
    for name,item in native.items():
        path=args.browser/(name+".json")
        if args.partial and not path.is_file():
            continue
        w=json.loads(path.read_text())
        browser=w["final"]
        source=item["source"]
        ref=item["native"]
        if versions:
            assert w["versions"]==versions
        versions=w["versions"]
        mode,number=name.split("-")
        cup="peak" in source
        seed=int(number)
        assert (w["seed"],w["mode"])==(seed,mode)
        n=browser["samples"]
        nq,nu=w["nq"],w["nu"]
        assert (n,nq,nu)==((337,235,31) if cup else (438,68,43))
        binary=np.fromfile(path.with_suffix(".bin"),dtype="<f8")
        q=binary[:n*nq].reshape(n,nq)
        u=binary[n*nq:].reshape(n,nu)
        assert sha(q)==browser["qpos"] and sha(u)==browser["controls"]
        with np.load(args.states/(name+".npz"),allow_pickle=False) as orig:
            assert sha(orig["qpos"])==ref["qpos"] and sha(orig["ctrl"])==ref["controls"]
            dq=np.abs(q-orig["qpos"])
            du=np.abs(u-orig["ctrl"])
        assert np.isfinite(dq).all() and np.isfinite(du).all()
        ix=32 if cup else nq-7
        xyz=1000*np.linalg.norm(dq[:,ix:ix+3],axis=1)
        test=source["split"]
        key=test+"/"+mode
        row=dict(split=test,mode=mode,seed=seed)
        metric="peak" if cup else "gaps"
        for field in ["verified","peak","clean","loss","overlap","tilt","gapMM","double","spills","gaps","first","standing","shelf","free","margin","lift","opposed"]:
            for prefix,data in [("published",source),("native",ref),("chrome",browser)]:
                if field in data and not (field=="first" and mode=="tactile"):
                    row[prefix+"_"+field]=data[field]
        row.update(states=n,max_abs_qpos=dq.max().item(),max_abs_ctrl=du.max().item(),
                   max_object_distance_mm=xyz.max().item(),initial_max_abs_qpos=dq[0].max().item(),
                   chrome_gap_steps=" ".join(map(str,browser["gapIndices"])))
        row["native_prefix_sha256"]=ref["prefix"]
        if cup:
            row.update(published_start_sha256=source["start"],native_start_sha256=ref["start"],
                       published_prefix_sha256=source["prefix"])
        for tag,data in [("native",ref),("chrome",browser)]:
            for field in ("qpos","controls"):
                row[tag+"_"+field+"_sha256"]=data[field]
        # Paired starts. For coffee the first change is after 0.4 s of Place.
        # For load-sensitive squeeze use the same complete 10-step bins as the archive.
        pre=source["first"]//10 if not cup else args.cup[seed]
        assert pre>0
        row["prefix_samples"]=pre
        row["chrome_qpos_ctrl_prefix_sha256"]=sha(np.column_stack([q[:pre],u[:pre]]))
        pairs[("cup" if cup else "carton",seed)].append(row)
        rows.append(row)
        ui[name]=[[int(d["verified"]),d[metric]] for d in (source,ref,browser)]
        st=stats.setdefault(key,dict(count=0,published=0,native=0,chrome=0,values=[[],[],[]],
                                     mismatches=[],metric_mismatches=[]))
        st["count"]+=1
        for j,(tag,d) in enumerate([("published",source),("native",ref),("chrome",browser)]):
            st[tag]+=int(d["verified"])
            st["values"][j].append(d[metric])
        if len({d["verified"] for d in (source,ref,browser)})!=1:
            st["mismatches"].append(seed)
        if len({d[metric] for d in (source,ref,browser)})!=1:
            st["metric_mismatches"].append(seed)
    if not rows:
        raise ValueError("No complete runs")
    rows.sort(key=lambda r:(r["seed"],["original","seated","gentle","tactile","load_grip"].index(r["mode"])))
    for row in rows:
        for field in row:
            if field not in fields:fields.append(field)
    def save(path,data):
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(json.dumps(data,indent=1,sort_keys=True,allow_nan=False)+"\n")
    def consistent(group,key):
        return len({row[key] for row in group})==1
    checks={}
    for work in ("cup","carton"):
        runs=[r for r in rows if ("published_peak" in r)==(work=="cup")]
        if not runs:continue
        trials=[p for (w,n),p in pairs.items() if w==work and len(p)>1]
        fields2=["max_abs_qpos","max_abs_ctrl","initial_max_abs_qpos","max_object_distance_mm"]
        checks[work]=dict(runs=len(runs),paired=len(trials),
            native_paired_prefix=sum(consistent(p,"native_prefix_sha256") for p in trials),
            chrome_paired_qpos_ctrl=sum(consistent(p,"chrome_qpos_ctrl_prefix_sha256") for p in trials),
            timestamps=sum(r["states"] for r in runs),
            same_verdict=sum(r["published_verified"]==r["native_verified"]==r["chrome_verified"] for r in runs),
            maximum={f:max(r[f] for r in runs) for f in fields2})
        if work=="cup":
            checks[work].update(published_native_initial=sum(r["published_start_sha256"]==r["native_start_sha256"] for r in runs),
                published_native_prefix=sum(r["published_prefix_sha256"]==r["native_prefix_sha256"] for r in runs),
                same_peak=sum(r["published_peak"]==r["native_peak"]==r["chrome_peak"] for r in runs),
                same_overlap=sum(r["published_overlap"]==r["native_overlap"]==r["chrome_overlap"] for r in runs))
        else:
            checks[work].update(same_support_count=sum(r["published_gaps"]==r["native_gaps"]==r["chrome_gaps"] for r in runs))
    for key,st in stats.items():
        is_cup="development" in key or "held-out" in key
        aggregate=median if is_cup else sum
        st["median_peak_N" if is_cup else "sum_gaps"]=[aggregate(a) for a in st.pop("values")]
    if not args.partial:
        assert len(rows)==84 and len(pairs)==38
        assert all(len(p)==(3 if n<=8 else 2) for (_,n),p in pairs.items())
    args.out.mkdir(parents=True,exist_ok=True)
    with (args.out/"compare.csv").open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=fields,lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    save(args.out/"summary.json",dict(versions=versions,checks=checks,groups=stats))
    if args.ui:
        assert not args.partial
        args.ui.write_text(json.dumps(ui,sort_keys=True,separators=(",",":"))+"\n")
    print(json.dumps(checks,indent=2))


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for key in ["source","native","states","browser","out"]:
        p.add_argument(key,type=Path)
    p.add_argument("--partial",action="store_true")
    p.add_argument("--ui",type=Path)
    args=p.parse_args()
    from obtain import MANIFEST
    archive="heuristic-results/trials.csv"
    path=args.source/archive
    assert hashlib.sha256(path.read_bytes()).hexdigest()==json.loads(MANIFEST.read_text())["code"]["files"][archive]["sha256"]
    with path.open() as f:
        args.cup={int(r["seed"]):int(r["prefix_frames"]) for r in csv.DictReader(f)}
    compare(args)
