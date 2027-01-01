"""Check the original Python policies on observations in all 11 released NPZs."""
import argparse
import json
import runpy
from pathlib import Path

import numpy as np


def run(root, work, source):
    out = {}
    for name in source:
        if not name.endswith(".npz"):
            continue
        key = Path(name).stem
        gait = key.split("_")[0]
        policy = "freeze/nominal/policy.py" if gait == "F3" else "experiments/runs/"+gait+".py"
        ns = {}
        exec(compile((root / policy).read_text(), policy, "exec"), ns)
        p = ns["Policy"]()
        with np.load(root / name, allow_pickle=False) as saved:
            data = {k: saved[k] for k in ("time","qpos","qvel","ctrl","support")}
            n = len(data["time"])-1
            values = []
            for i in range(n):
                obs = {k:data[k][i].copy() for k in ("qpos","qvel","ctrl")}
                obs.update(time=float(data["time"][i]), support=json.loads(data["support"][i]))
                values.append(float(np.max(np.abs(p.act(obs)-data["ctrl"][i+1]))))
            delta = np.asarray(values)
            states = np.fromfile(work/(key+".f64"),dtype="<f8").reshape(-1,94)
            pairs = min(len(states),n+1)
            contact_diff = np.max(np.abs(states[:pairs,84:89]-saved["force"][:pairs]),axis=1)
            pose_diff = np.max(np.abs(states[:pairs,1:30]-data["qpos"][:pairs]),axis=1)
            def first(a,tol):
                ticks = np.flatnonzero(a>tol)
                return int(ticks[0]) if len(ticks) else None
            out[key] = dict(commands=n, exact=int((delta==0).sum()),
                within_1e_12=int((delta<=1e-12).sum()), max_rad=float(delta.max()),
                paired_samples=pairs, native_first_pose_above_1e_8=first(pose_diff,1e-8),
                native_first_force_above_1N=first(contact_diff,1),
                native_max_abs_normal_N=float(contact_diff.max()))
    return out


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path)
    p.add_argument("work",type=Path)
    p.add_argument("output",type=Path)
    args=p.parse_args()
    base=runpy.run_path(str(Path(__file__).with_name("reference.py")))
    base["verify"](args.source.resolve())
    out=run(args.source.resolve(),args.work,base["SOURCE"])
    args.output.write_text(json.dumps(out,indent=2,allow_nan=False)+"\n")
    print(len(out), sum(t["commands"] for t in out.values()), max(t["max_rad"] for t in out.values()))
