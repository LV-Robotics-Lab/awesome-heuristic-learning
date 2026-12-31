"""One process. Run the locked authors' coffee and warehouse experiments."""
from pathlib import Path
import argparse
import csv
import os
import sys
import json
import hashlib
from tempfile import TemporaryDirectory

for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "MKL_NUM_THREADS", "BLIS_NUM_THREADS"):
    os.environ[name] = "1"
sys.dont_write_bytecode = True
from obtain import verify, MANIFEST


def reference(root):
    result = {}
    with (root / "heuristic-results/trials.csv").open() as f:
        for row in csv.DictReader(f):
            key = f"{row['variant']}-{row['seed']}"
            result[key] = dict(verified=row["verified"]=="True",clean=row["clean"]=="True",
                               peak=float(row["peak_sampled_normal_N"]),
                               tilt=float(row["tilt_deg"]),loss=row["early_loss"]=="True",
                               overlap=row["fingers_at_landing"]=="True",split=row["split"],
                               start=row["initial_sha256"],prefix=row["prefix_sha256"])
    p = root / "results/warehouse_discovery"
    for pair in json.loads((p/"paired.json").read_text()):
        for mode in ("tactile","load_grip"):
            row = pair[mode]
            result[f"{mode}-{pair['seed']}"]=dict(
                verified=row["verified"],gaps=row["unsupported_steps"],first=pair["first_delta_step"],split="pilot")
    with (p / "repeat.csv").open() as f:
        for row in csv.DictReader(f):
            for mode,k in (("tactile","baseline"),("load_grip","load_grip")):
                result[f"{mode}-{row['seed']}"]=dict(
                    verified=row[k]=="True",gaps=int(row[k+"_gaps"]),first=int(row["first_delta_step"]),split="repeat")
    assert len(result) == 84
    return result


def digest(a):
    return hashlib.sha256(a.tobytes()).hexdigest()


def coffee(tmp, mode, seed):
    from heuristic import controller
    from scene import model
    from core.v1_record import run
    from core.v1_audit import verify as independent
    import heuristic_report as report

    path = tmp/"runs"/"heuristic"/mode/f"{seed:02d}"
    cfg = controller(mode)
    info = run(path, seed=seed, moving=seed%2==0, cfg=cfg)
    (path/"metadata.json").write_text(json.dumps(dict(config=cfg,simulator_sha256="fresh")))
    audit=independent(path)
    report.ROOT=tmp
    row=report.read(model("coffee"),mode,seed)
    assert audit["verified"]==row["verified"]==info["verified"]
    return path,dict(verified=row["verified"],clean=row["clean"],loss=row["early_loss"],
                     retouch=row["retouch"],overlap=row["fingers_at_landing"],
                     start=row["initial_sha256"],prefix=row["prefix_sha256"],
                     peak=row["peak_sampled_normal_N"],tilt=row["tilt_deg"],
                     gapMM=row["base_at_last_contact_mm"],spills=row["spills"],
                     lift=row["lift_mm"],double=audit["loaded_overlap_frames"])


def carton(tmp, mode, seed):
    from scripts.warehouse_discovery import candidate,run
    path = tmp/"runs"/"warehouse"/mode/str(seed)
    info = candidate(path,seed) if mode=="load_grip" else run(path,seed,"tactile")
    return path,dict(verified=info["verified"],standing=info["standing"],free=info["unassisted"],
                     gaps=int(info["unsupported_steps"]),lift=float(info["lift_mm"]),
                     margin=float(info["final_margin_mm"]),shelf=bool(info["released_on_shelf"]),
                     opposed=int(info["opposing_lift_steps"]),mass=float(info["mass_kg"]))


def run(root,out,requested,checkpoints):
    import numpy as np
    import scipy
    import mujoco as mj
    assert (sys.version_info[:2],mj.__version__,np.__version__,scipy.__version__)==((3,12),"3.3.2","2.5.5","1.18.1")
    result=reference(root)
    if not requested:
        requested=list(result)
    if checkpoints:
        checkpoints.mkdir(exist_ok=True,parents=True)
    out.parent.mkdir(exist_ok=True,parents=True)
    rows=json.loads(out.read_text()) if out.is_file() else {}
    indices={}
    with TemporaryDirectory() as t:
        stage=Path(t)
        # The authors' model() writes an MJB cache in its tree. Give it a private,
        # freshly created copy of just the verified inputs. Meshes stay read-only.
        for key in json.loads(MANIFEST.read_text())["code"]["files"]:
            p=stage/key
            p.parent.mkdir(exist_ok=True,parents=True)
            p.write_bytes((root/key).read_bytes())
        (stage/"upstream").symlink_to(root/"upstream",target_is_directory=True)
        os.chdir(stage)
        sys.path.insert(0,str(stage))
        for key in requested:
            if key in rows:continue
            published=result[key]
            mode,num=key.split("-")
            is_cup=mode in ("original","seated","gentle")
            with TemporaryDirectory(dir=stage) as case:
                folder,row=(coffee if is_cup else carton)(Path(case),mode,int(num))
                with np.load(folder/"trajectories.npz",allow_pickle=False) as tr:
                    ctrl,state=tr["ctrl"],tr["qpos"]
                    if not is_cup and mode=="load_grip":row["first"]=int(np.flatnonzero(tr["grip_delta"]>0)[0])
                    if not is_cup:
                        first=published["first"]//10
                        row["prefix"]=digest(np.column_stack([tr[k][:first]for k in ("qpos","qvel","ctrl","sensors")]))
                    row.update(controls=digest(ctrl),qpos=digest(state),samples=len(state))
                    assert len(state)==(337 if is_cup else 438)
                    if checkpoints:
                        np.savez(checkpoints/(key+".npz"),ctrl=ctrl,qpos=state)
            rows[key]=dict(source=published,native=row)
            tmp=out.with_suffix(".tmp")
            tmp.write_text(json.dumps(rows,sort_keys=True,indent=1,allow_nan=False,default=lambda x:x.item())+"\n")
            tmp.replace(out)
            print(len(rows),key,"source",published['verified'],"native",row['verified'],
                  "gaps",row.get("gaps"),"peak",row.get("peak"),flush=True)
        os.chdir(root)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--cases",nargs="*")
    p.add_argument("--checkpoints",type=Path)
    a=p.parse_args()
    verify(a.source.resolve())
    run(a.source.resolve(),a.output.resolve(),a.cases,a.checkpoints.resolve() if a.checkpoints else None)
