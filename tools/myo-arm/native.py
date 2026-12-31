"""Run the unchanged public 50-muscle benchmark with recordings for comparison."""
from pathlib import Path
import argparse
import csv
import importlib.metadata
import hashlib
import json
import os
import platform
import sys
import time
import urllib.request

for key in ["OMP_NUM_THREADS","OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","VECLIB_MAXIMUM_THREADS",
            "BLIS_NUM_THREADS","NUMEXPR_NUM_THREADS"]:
    os.environ[key] = "1"

ROOT = Path(__file__).resolve().parent
LAB = ROOT.parents[1]/"docs"/"lab"/"myo-arm"
PIN = json.loads((ROOT/"source.json").read_text())


def digest(b):
    return hashlib.sha256(b).hexdigest()


def verify(source, download):
    for name, sha in PIN["files"].items():
        p = source/name
        if not p.exists() and download:
            url = f"https://raw.githubusercontent.com/{PIN['repo']}/{PIN['commit']}/{name}"
            with urllib.request.urlopen(url, timeout=45) as r:
                data = r.read(200000)
            if digest(data) != sha:
                raise ValueError(name)
            p.parent.mkdir(exist_ok=True,parents=True)
            p.write_bytes(data)
        if digest(p.read_bytes()) != sha:
            raise ValueError(f"Unexpected source digest for {name}")
        if "/tracking/" in name and not name.startswith("results/") or p.name == "arm_fixed.py":
            local = LAB/(p.name+(".txt" if p.suffix == ".py" else ""))
            if local.read_bytes() != p.read_bytes():
                raise ValueError(f"Different browser input {local.name}")


def settings(e):
    m, d = e.model, e.data
    assert e.dt == .02 and e.frame_skip == 10 and e.normalize_act and e.far_th == 1.0
    assert m.nu == m.na == 50 and m.opt.timestep == .002
    assert np.array_equal(d.qpos,m.qpos0) and not np.any(d.qvel) and not np.any(d.act)
    assert np.array_equal(m.actuator_actadr,np.arange(50))
    return dict(
        far=e.far_th, tip=int(e.tip_sids[0]), goal=int(e.target_sids[0]),
        size={k:int(getattr(m,k)) for k in "nq nv nbody ngeom nmesh nsite nu na ntendon nwrap npair".split()},
        joints=[m.joint(i).name for i in range(m.njnt)],
        tendons=[m.tendon(i).name for i in range(m.ntendon)],
        muscles=[m.actuator(i).name for i in range(m.nu)]
    )


class Recorder:
    """Observe public practice calls. No substitution of observations or commands."""
    def __init__(self, arm):
        self.arm = arm
        self.clear()

    def clear(self):
        self.tips, self.commands = [], []
        self.rounds = 0

    def pos(self):
        return self.arm.pos()

    def reset(self):
        self.arm.reset()
        self.rounds += 1

    def step(self, command):
        self.commands.append(command.copy())
        x = self.arm.step(command)
        self.tips.append(x.copy())
        return x


def payload(data,z,practice):
    n = len(z)
    assert data["start"] == 150
    assert data["tip"].shape == data["ref"].shape == (n+151,3)
    if practice:
        assert practice.rounds == 9 and len(practice.tips) == 9*n
    def doubles(x):
        return np.asarray(x,dtype="<f8").tobytes()
    def floats(x):
        return np.asarray(x,dtype="<f4").tobytes()
    return (doubles(data["ref"][150:])+doubles(z)+doubles(data["tip"])+
            (doubles(practice.tips) if practice else b"")+
            floats(data["qpos"])+floats(data["act"])+floats(data["action"])+
            (floats(practice.commands) if practice else b""))


def run(args):
    from myo_reach_hl.tracking import track
    truth = {}
    for label, file in [("benchmark","benchmark.csv"),("demo","demos.csv")]:
        with (args.source/"results/tracking"/file).open() as f:
            for x in csv.DictReader(f):
                truth[label,x["shape"],int(x["index"]),x["mode"],float(x["noise"])] = x
    assert len(truth) == 585
    tests = [("demo",(k,i),r) for i,(k,r) in enumerate(track.demos().items())]
    tests += [("benchmark",key,r) for key,r in track.samples(963421,32)]
    if args.quick:
        tests = [x for x in tests if x[0] == "demo" or x[1] in (("eight",24),("line",0),("circle",2))]
    out=args.out
    out.mkdir(exist_ok=True,parents=True)
    (out/"inputs").mkdir(exist_ok=True)
    expected = {k:v for k,v in (r.split("==") for r in (ROOT/"requirements.txt").read_text().splitlines() if "==" in r)}
    versions = {k:importlib.metadata.version(k) for k in expected}
    assert versions == expected and sys.version_info[:2] == (3,12)
    system = dict(python=platform.python_version(),system=platform.system(),arch=platform.machine(),
                  versions=versions,commit=PIN["commit"])
    print(system,flush=True)
    (out/"system.json").write_text(json.dumps(system,indent=2)+"\n")
    track.start_worker()
    track.env.reset(seed=0)
    (out/"settings.json").write_text(json.dumps(settings(track.env.unwrapped),indent=2)+"\n")
    practice = Recorder(track.Arm())
    track.arm = practice
    orig = track.run_gym
    data_by = {}

    def record(env,ref,z,mode,noise,seed):
        d = orig(env,ref,z,mode,noise,seed)
        data_by[mode,noise] = payload(d,z,practice if mode=="rehearsed" else None)
        return d

    track.run_gym = record
    rows = []
    start = time.monotonic()
    try:
        for label,key,ref in tests:
            kind,j = key
            batch = out/f"{label}-{kind}-{j}.json"
            if args.resume and batch.is_file():
                group = json.loads(batch.read_text())
                if all(digest((out/"inputs"/(r["key"]+".bin")).read_bytes()) == r["sha256"] for r in group):
                    rows.extend(group)
                    continue
            practice.clear()
            data_by.clear()
            group = []
            results = track.task((key,ref,track.MODES,None,0 if label=="demo" else .01))
            for item in results:
                mode,noise = item["mode"],item["noise"]
                xp = truth[label,kind,j,mode,noise]
                ident=f"{label}-{kind}-{j}-{mode}-{int(noise>0)}"
                raw = data_by[mode,noise]
                (out/"inputs"/(ident+".bin")).write_bytes(raw)
                row = dict(key=ident,group=label,shape=kind,index=j,mode=mode,noise=noise,
                           steps=item["steps"],sha256=digest(raw))
                assert int(xp["steps"])==item["steps"]
                for field in ["mean_mm","rmse_mm","p95_mm","peak_mm","percent_inside","success"]:
                    row["author_"+field]=xp[field]
                    row["native_"+field]=item[field]
                group.append(row)
            rows.extend(group)
            batch.write_text(json.dumps(group))
            print(len(rows),kind,j,f"{time.monotonic()-start:.2f}s",flush=True)
    finally:
        track.run_gym=orig
        track.env.close()
        practice.arm.close()
    with (out/"native.csv").open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print("changed verdicts",[r["key"] for r in rows if int(r["author_success"])!=r["native_success"]])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source",type=Path,required=True)
    parser.add_argument("--download",action="store_true")
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--quick",action="store_true")
    parser.add_argument("--resume",action="store_true",help="reuse checked batches from an identical installation")
    args=parser.parse_args()
    verify(args.source,args.download)
    import numpy as np
    sys.path.insert(0,str(args.source.resolve()))
    run(args)
