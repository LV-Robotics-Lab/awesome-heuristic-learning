"""Join the native, pinned and browser score matrices only after prediction."""
import argparse
import csv
import json
from pathlib import Path
import numpy as np
from prepare import LOCK, SPLITS

METRICS = ["pocket","full","lite"]


def changed(mask):
    return [[int(i)+1,int(j)+1] for i,j in np.argwhere(mask)]


def model(a, truth):
    decisions = a.argmin(-1)
    gap = np.diff(np.sort(a,axis=-1)[...,:2],axis=-1)[...,0]
    correct = decisions == truth
    result = dict(hits=int(correct.sum(axis=(0,1))) if correct.ndim==2 else int(correct.sum()))
    return decisions, gap, correct, result


def analyze(sc, gold, out):
    d, gap, hit, summary = model(sc,gold)
    if out == "pocket":
        accepted = gap >= 2
        summary["kept"] = int(accepted.sum())
        summary["correct_kept"] = int((hit & accepted).sum())
        summary["flagged"] = int((~accepted).sum())
    return summary


def compare(a, b, out):
    delta=np.abs(a-b)
    z=np.unravel_index(delta.argmax(), delta.shape)
    order=lambda v:np.argsort(v,axis=-1,kind="stable")
    oa,ob=order(a),order(b)
    result=dict(costs=int(delta.size),equal_costs=int(np.count_nonzero(a==b)),
                max_abs=float(delta.max()),mean_abs=float(delta.mean()),
                median_abs=float(np.median(delta)),p99_abs=float(np.quantile(delta,0.99)),
                worst=[int(x)+1 for x in z],changed_top=changed(oa[...,0]!=ob[...,0]),
                full_order_equal=int(np.all(oa==ob,axis=-1).sum()))
    if out=="pocket":
        keep=lambda u:np.diff(np.sort(u,axis=-1)[...,:2],axis=-1)[...,0]>=2
        result["changed_flags"]=changed(keep(a)!=keep(b))
    return result


def report(work, runs, output, trace):
    records=[json.loads(row) for row in runs.read_text().splitlines()]
    first=records[0]
    keys=("browser","python","numpy","cv2","skimage")
    versions={key:first[key] for key in keys}
    mode=first.get("powers","numpy")
    assert mode in ("numpy","arm64") and all(row.get("powers","numpy")==mode for row in records)
    assert all({k:r[k] for k in keys}==versions for r in records)
    metrics=dict(commit=LOCK["revision"],omniglot=LOCK["omniglot"],
                 native=json.loads((work/"versions.json").read_bytes()),
                 chrome=versions, power_mode=mode, suites={})
    if trace:
        checks={c["tally"]["suite"]:c for c in map(json.loads,trace.read_text().splitlines())}
    output.mkdir(exist_ok=True,parents=True)
    with (output/"queries.csv").open("w",newline="") as f:
        writer=csv.writer(f,lineterminator="\n")
        writer.writerow(["split","episode","query","truth"]+
            [path+"_"+k for path in ["archive","native","browser"]
            for k in [*METRICS,"pocket_gap","keep"]])
        for split,n in SPLITS.items():
            rows=[r for r in records if r["suite"]==split]
            if not rows:
                continue
            assert [r["episode"] for r in rows]==list(range(1,len(rows)+1))
            block=np.load(work/(split+".npz"),allow_pickle=False)
            archive=block["archived"][:len(rows)]
            native=block["native"][:len(rows)]
            browser=np.array([r["costs"] for r in rows],float)
            truth=block["truth"][:len(rows)]
            assert browser.shape==archive.shape==native.shape==(len(rows),3,20,20)
            assert all(np.isfinite(d).all() for d in [archive,native,browser])
            entry=dict(queries=int(truth.size),
                       plain_cpp_pairs=sum(r.get("plain_pairs",0) for r in rows),
                       changed_site_arrays=sum(r["points_changed"] for r in rows),
                       stage_max={k:max(r["maxima"][k] for r in rows) for k in rows[0]["maxima"]})
            metrics["suites"][split]=entry
            if trace:
                run=checks[split]
                assert run["browser"]==versions["browser"]
                assert run.get("powers","numpy")==mode
                assert len(run["all"])==len(rows)
                for e,q,m in run["all"]:
                    np.testing.assert_array_equal(m,browser[e-1,:,q-1,:])
                entry["trace"]=run["tally"]
            streams=[archive,native,browser]
            for ix,method in enumerate(METRICS):
                a,b,c=[values[:,ix] for values in streams]
                entry[method]=dict(archive=analyze(a,truth,method),native=analyze(b,truth,method),
                    chrome=analyze(c,truth,method),native_vs_archive=compare(b,a,method),
                    chrome_vs_native=compare(c,b,method),chrome_vs_archive=compare(c,a,method))
            for ep,q in np.ndindex(truth.shape):
                rec=[split,ep+1,q+1,int(truth[ep,q])+1]
                for values in streams:
                    x=values[ep,:,q]
                    gap=np.diff(np.sort(x[0])[:2])[0]
                    rec.extend([*[int(i)+1 for i in x.argmin(1)],float(gap),int(gap>=2)])
                writer.writerow(rec)
    (output/"results.json").write_text(json.dumps(metrics,indent=2)+"\n")


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("work",type=Path)
    p.add_argument("runs",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--trace",type=Path)
    a=p.parse_args()
    report(a.work,a.runs,a.output,a.trace)
