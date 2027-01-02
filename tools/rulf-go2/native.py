"""Run the Rulf policy and judge from scratch on one CPU. No checkpoints, video or saved actions."""
import argparse
import gzip
import json
import os
from pathlib import Path
import platform
import sys
import time

for key in ("OMP_NUM_THREADS","MKL_NUM_THREADS","OPENBLAS_NUM_THREADS","VECLIB_MAXIMUM_THREADS"):
    os.environ[key]="1"
sys.path.insert(0,str(Path(__file__).resolve().parent))
from pack import SHA, SCENES, DRIVES, encode, get_data, verify


def scenes(root, all_rows):
    for name, scene in SCENES.items():
        x=get_data(root,"data/"+scene+".json")
        arms=get_data(root,"verification/expected.json")[scene]["arms"]
        for k,v in (("keep",0),("3",3),("4",4),("wait",5),("early",4),
                    ("R35",4 if name=="A" else 0),("later",4 if name=="A" else 0)):
            ref=arms[str(v)] if name!="C" or k!="later" else None
            yield {"scene":name,"mode":k},x,ref
    # Directly simulate each arm even if the archived policy reused a path.
    for cohort in ("target","natural"):
        with gzip.open(root/"archive37"/(cohort+".jsonl.gz"),"rt") as stream:
            for line in stream:
                row=json.loads(line)
                if not all_rows and row["i"] not in (396,397,2176,2177,2280,2281):
                    continue
                for mode in DRIVES:
                    yield dict(scene="pair",row=row["i"],mode=mode),row["scene"],row["results"][mode]


def launch(job,scene,params):
    import decision,go2,sim_policy,extend
    mode=job["mode"]
    if mode in DRIVES:
        return sim_policy.run(scene,variant=mode)
    if mode=="later":
        return extend.pair(scene,params,go2.read("rules/later.json"),go2.T+4)["candidate"]
    if mode=="R35":
        return go2.sim.run(scene,params,extend.frozen,t=go2.T)
    def callback(tick,state,gyro):
        if tick==go2.T and mode!="early":
            return decision.ACTIONS[mode]
        return decision.early(state,gyro)[2][0]
    return go2.sim.run(scene,params,callback,t=go2.T)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("--full",action="store_true")
    parser.add_argument("--resume",action="store_true")
    parser.add_argument("--frames",type=Path)
    args=parser.parse_args()
    if not __debug__:
        raise ValueError("Do not disable assertions")
    src=args.checkout.resolve()
    verify(src)
    sys.path.insert(0,str(src))
    import go2, mujoco as mj,numpy as np
    assert mj.__version__=="3.15.0" and np.__version__=="2.2.6"
    params=dict(go2.read("data/v10.json"),patch=go2.read("data/selected.json"))
    if args.frames:args.frames.mkdir(parents=True,exist_ok=True)
    expected=dict(commit=SHA,full=args.full,python=platform.python_version(),
                  platform=platform.machine(),mujoco=mj.__version__,numpy=np.__version__)
    path=args.out
    mark=path.with_suffix(".meta")
    previous={}
    if args.resume:
        assert json.loads(mark.read_text())==expected
        for line in path.read_bytes().splitlines():
            row=json.loads(line)
            previous[encode(row["job"])]=row
    else:
        mark.write_bytes(encode(expected))
    n=diff=observable=0
    begin=time.monotonic()
    step=mj.mj_step
    def record(m,d):
        step(m,d)
        frames.append(np.concatenate((d.qpos,d.qvel,d.ctrl,[d.xfrc_applied[1,1],d.time],d.sensordata[36:43])))
    with path.open("ab" if args.resume else "xb") as f:
        for job,scene,reference in scenes(src,args.full):
            if encode(job) in previous:continue
            frames=[]
            # Store optional diagnostic series for a small number of scenes.
            # They are read solely by the test harness, never by the gallery.
            save=args.frames and (job["scene"]!="pair" or job["row"] in (396,397,2176,2177,2280,2281))
            if save:mj.mj_step=record
            try:y=launch(job,scene,params)
            finally:mj.mj_step=step
            if save:
                key=str(job.get("row",job["scene"]))+"-"+job["mode"]
                np.asarray(frames[-y["steps"]:]).tofile(args.frames/(key+".f64"))
            out=dict(job=job, **{k:y[k] for k in ("passed","failure","steps","metrics","history","windows")})
            out["decisions"]=[[x["at"],x["action"]] for x in y["override"]]
            out["same"]=None
            if reference is not None:
                mismatch=[k for k in ("passed","failure","steps","metrics","history") if
                          k in reference and reference[k]!=out[k]]
                out["same"]=not mismatch
                if mismatch:out["mismatch"]=mismatch
                diff+=int(bool(mismatch))
                observable+=int(any(k!="history" for k in mismatch))
            if job==dict(scene="C",mode="later"):
                assert y["metrics"]["forward_mm"]==681 and y["metrics"]["recover_mrad"]==243 and not y["passed"]
            f.write(encode(out)+b"\n")
            f.flush()
            n+=1
            if n%120==0 or n==21:print(n,"runs",diff,"differences",observable,"observable",round(time.monotonic()-begin,1),"s",flush=True)
    print(n,"runs finished",diff,"differences",observable,"observable",flush=True)


if __name__=="__main__":
    main()
