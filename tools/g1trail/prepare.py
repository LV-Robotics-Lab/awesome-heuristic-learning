"""Pack the published G1 mountain courses. Run from a pinned hlrobot checkout.
Only the static world, road, frozen settings and initial conditions are exported.
"""
import argparse
import gzip
import hashlib
import json
import math
from dataclasses import astuple
from pathlib import Path
import sys
import tempfile

import mujoco as mj
import numpy as np
sys.path.insert(0, str(Path.cwd()))
from trail.experiment import Course, Session, model, Params, read
from trail.native import R, SPEED, Gains, data

SITE = Path(__file__).resolve().parents[2] / "docs/lab/g1trail"
ROOT = Path("trail_evidence")
REV = "e3145d9c40cba6f816ebc8ba5dbe560c63146397"
def digest(data):
    return hashlib.sha256(data).hexdigest()

def inputs():
    for prefix, split in [("t", "test3"), ("s", "stress3"), ("a", "transfer")]:
        d = ROOT/split
        scenarios = read(d/"scenarios.jsonl")
        results = read(d/"results.jsonl") if prefix != "a" else []
        if results:
            assert len(scenarios) == len(results) == 100
        for i, row in enumerate(scenarios[:1] if prefix == "a" else scenarios):
            s = Course(**row["course"])
            label = f"{prefix}{i:02d}"
            if prefix == "a":
                assert s.seed == 12900516261252954424
                source = json.loads(Path("media/summit/choice.json").read_text())
                for j, obs in enumerate(source["observations"]):
                    yield f"a0{j}", s, row, dict(front=obs["front"], rear=obs["rear"]), obs["light"]
                break
            result = results[i]
            assert i == result["index"] and result["policy"] == "transfer"
            yield label, s, row, {k: result[k] for k in ("seconds","reason")}, None

def pack(root, work):
    assert mj.__version__ == "4.2.0" and np.__version__ == "2.6.0"
    params = json.loads((ROOT/"test3/manifest.json").read_text())["policies"]["transfer"]
    assert params == json.loads((ROOT/"stress3/manifest.json").read_text())["policies"]["transfer"]
    gains, law = Gains(**params[0]), Params(**params[1])
    root.mkdir(parents=True, exist_ok=True)
    work.mkdir(parents=True, exist_ok=True)
    catalog = {}
    for key,s,row,original,light in inputs():
        m = model(s)
        sim = Session(s, law, m)
        # Use Session(), the upstream initialization path. The published JSON
        # records the author's native solve, which can differ in the last bits.
        assert np.max(np.abs(sim.d.qpos-row["qpos"])) < 1e-10
        assert np.max(np.abs(sim.d.qvel)) == 0 and len(sim.d.qpos)==50
        file = work/(key+".mjb")
        mj.mj_saveModel(m, str(file), None)
        world = file.read_bytes()
        if not catalog:
            base = world
            (root/"base.bin").write_bytes(gzip.compress(world, mtime=0))
        assert len(world)==len(base)
        diff = np.frombuffer(world,"u1") ^ np.frombuffer(base,"u1")
        road = data(s)
        assert np.max(np.abs(road[63:66]-row["signals"])) < 1e-14
        if light is not None:
            road[63] = light
        header = np.r_[road,sim.d.qpos,astuple(gains),astuple(law),s.x,0.,SPEED]
        terminal = [s.final+R.trick[1],s.final+R.stop[0],s.final+R.stop[1],
                    R.brake_work,R.brake_travel,R.stop_speed,round(R.stopped/R.dt),
                    R.foot_side,R.start_side,R.stand_height,R.stand_speed,R.stand_torso,
                    R.stand_roll,round(R.stand/R.dt)]
        tail = np.array(terminal+[math.cos(s.tilt/2),math.sin(s.tilt/2),0,0],dtype="<f8")
        curve = s.grid().astype("<f8")
        assert curve.shape == (10401,5) and header.shape == (195,)
        raw = header.tobytes()+curve.tobytes()+tail.tobytes()
        (work/(key+".seed")).write_bytes(raw)
        # Third differences of the IEEE-754 *bit patterns* compress straight
        # sections while preserving every rounding bit in the two bends.
        a = curve.view("<u8").T.copy()
        d = np.diff(a, n=3, axis=1, prepend=np.zeros((5,3),dtype="<u8"))
        lanes = d.view("u1").reshape(5,-1,8).transpose(0,2,1)
        packed = gzip.compress(diff.tobytes()+header.tobytes()+tail.tobytes()+lanes.tobytes(), mtime=0)
        (root/(key+".bin")).write_bytes(packed)
        catalog[key] = dict(seed=str(s.seed),grade=s.grade,raw=digest(world+raw),source=original)
    (work/"inputs.json").write_text(json.dumps(catalog,indent=1)+"\n")
    print(len(catalog),"trials", sum(p.stat().st_size for p in root.glob("*.bin")), "bytes")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("work",type=Path)
    p.add_argument("--out",type=Path,default=SITE/"tracks")
    args=p.parse_args()
    pack(args.out,args.work)
