"""Run upstream physics and take the observed metrics without assuming all dishes passed."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
from pack import check as check_sources

HERE = Path(__file__).resolve().parent
for k in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS",
          "VECLIB_MAXIMUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[k] = "1"
os.environ.update(HB_LEFT_STACK=".07095", HB_LEDGE_Z=".585", HB_REAR_Z=".537", FOAM_E=".035")

def inside(x, y, z):
    return bool(.139 <= x <= .597 and .182 <= y <= .451 and .525 <= z < .85)

def derive(src, run):
    import numpy as np
    import scipy
    import mujoco
    sys.path.insert(0, str(src/"src"))
    import full_clean as clean
    import full_record as fr
    with np.load(run/"state.npz") as state, np.load(run/"contacts.npz") as log:
        q, v, u, markers = (state[k] for k in ("q", "v", "control", "markers"))
        z, flags = log["dish"], log["touches"]
        assert len(u)==fr.END==22008 and u.shape[1]==69
        dt = fr.DT
        time = np.arange(len(u))
        rows = []
        for j in range(fr.DISHES):
            start = markers[j+1]
            pos = q[:, 69+7*j:72+7*j]
            dish = z[:,j]
            opposing = (dish[:,2]>.1) & (dish[:,3]>.1)
            grip = np.flatnonzero((time>=start) & opposing & (dish[:,0]-dish[:,1]<1e-6) &
                                  (pos[:-1,2] > pos[start,2]+.003))
            first = int(grip[0]) if len(grip) else None
            sep = None
            if first is not None:
                gaps = np.convolve((flags[first:,j]==0).astype(int), np.ones(10,dtype=int), 'valid')
                if (gaps==10).any():
                    sep = int(first+np.flatnonzero(gaps==10)[0])
            later = int(np.count_nonzero(flags[sep:,j])) if sep is not None else None
            hits = log[f"spots{j}"]
            soil = clean.texture()
            dose = np.zeros_like(soil)
            active = hits[hits[:,0] < (sep if sep is not None else len(u))]
            for sample in active:
                clean.application(dose,dt,*sample[1:])
            residual = soil*np.exp(-dose/12)
            rows.append(dict(plate=j+1, start=int(start), grip=first, release=sep, later=later,
                             rear=inside(*pos[-1]), last=pos[-1].tolist(), strikes=len(active),
                             removal=float(100*(1-residual.sum()/soil.sum())),
                             visible=int((residual*255>=.5).sum())))
        sha = lambda a: hashlib.sha256(a.astype("<f8").tobytes()).hexdigest()
        meta = dict(python=platform.python_version(), machine=platform.machine(),
                    numpy=np.__version__, scipy=scipy.__version__, mujoco=mujoco.__version__)
        replay = json.loads((run/"replay.json").read_bytes())
        checks = {k:replay[k] for k in ["q_error","v_error","uncommanded_force_max","warnings"]}
        return dict(environment=meta, checks=checks, steps=len(u), rear=sum(a["rear"] for a in rows),
                    sha256=dict(qpos=sha(q),qvel=sha(v),torques=sha(u)),rows=rows)

def web_summary(report):
    rows=[{key:r[key] for key in ("plate","grip","release","later","visible")} for r in report["rows"]]
    return dict(environment=report["environment"],steps=report["steps"],rear=report["rear"],
                rows=rows,controls=report["controls"])

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("src", type=Path)
    parser.add_argument("run", type=Path)
    parser.add_argument("--measured", action="store_true", help="Reuse complete original record and replay outputs")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--controls", action="store_true", help="Also measure the three first-dish interventions")
    parser.add_argument("--reference",type=Path,help="Optional compact measured table for the site")
    args = parser.parse_args()
    src, run = args.src.resolve(), args.run.resolve()
    check_sources(src)
    if not args.measured:
        run.mkdir(parents=True)
        shutil.copyfile(src/"inputs/commands.json",run/"commands.json")
        for mode in ["record", "replay"] + (["controls"] if args.controls else []):
            subprocess.run([sys.executable,"-B",src/"src/full_record.py",run,mode],cwd=src,check=True)
    report = derive(src, run)
    if (run/"controls.json").exists():
        report["controls"] = json.loads((run/"controls.json").read_bytes())
    args.output.write_text(json.dumps(report,indent=2)+"\n")
    if args.reference:
        args.reference.write_text(json.dumps(web_summary(report),separators=(",",":"))+"\n")
    print("Steps",report["steps"],"rear",report["rear"],"checks",report["checks"])
