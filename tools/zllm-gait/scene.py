"""Build static MuJoCo scenes and placement metadata from the original initializer.

The compressed model contains no controls, observations, rewards or animation.
"""
import json
import io
import gzip
from pathlib import Path
from dataclasses import asdict
import hashlib
import os
import struct
import sys
import argparse
from types import SimpleNamespace

import mujoco as mj
import numpy as np

from build_wasm import OUT, PINS

# Presets identify inputs only. All mechanical parameters are drawn by run.py.
PRESETS = [
    ("indoor", "circuit", 112),
    ("flat", "step", 112),
    ("flat", "jump", 112),
    ("flat", "roll", 112),
    ("flat", "walk", 112),
    ("flat", "run", 112),
    ("hill", "walk", 112),
    ("hill", "run", 112),
    ("indoor", "auto", 112),
    ("outdoor", "circuit", 2304),
    ("journey", "circuit", 104),
    ("mountain", "auto", 145),
    ("field", "walk", 104),
    ("field", "run", 104),
    ("flat", "step", 104),
    ("flat", "jump", 104),
    ("flat", "roll", 104),
    ("indoor", "auto", 131),
    ("outdoor", "auto", 151),
    ("track", "walk", 82001),
    ("track", "run", 82001),
    # The ten previously drawn regression inputs of challenge.py (25 Hz).
    # Use the current policy, not the archived firmware or QEMU timing.
    ("field", "walk", 299608516),
    ("field", "run", 936665959),
    ("field", "walk", 1056773234),
    ("field", "run", 581423981),
    ("field", "walk", 103109381),
    ("field", "run", 49374286),
    ("field", "walk", 614993703),
    ("field", "run", 265214755),
    ("field", "walk", 582957259),
    ("field", "run", 835777684),
    # The published flat-ground stride comparison uses nominal seed zero.
    ("flat", "walk", 0),
]


def bind(repo, work):
    os.environ["WALK_WORK"] = str(work.resolve())
    sys.path.insert(0, str(repo.resolve() / "demos/gait"))
    import run
    from simulation.sensors import Instruments  # noqa F401
    if mj.__version__ != "3.17.0" or np.__version__ != "2.3.5":
        raise ValueError("Use the dependency versions pinned in demos/gait/requirements.txt")
    import subprocess as sp
    revision = sp.check_output(["git", "-C", repo, "rev-parse", "HEAD"], text=True).strip()
    if revision != PINS["zllm"]:
        raise ValueError("Wrong zLLM release")
    from build_wasm import git
    cases = json.loads(git(repo, "zllm", "demos/gait/iterations/field10.json"))["cases"]
    assert [("field", c["gait"], c["seed"]) for c in cases] == PRESETS[21:31]
    for c in cases:
        _, terrain, _ = description("field", c["gait"], c["seed"])
        if c["course"] != asdict(terrain):
            raise ValueError("Field generator differs from field10.json")
    return run


def description(course, gait, seed):
    import run
    from build import MOTIONS
    from simulation.terrain import from_args
    original = from_args(SimpleNamespace(gait=gait, terrain=course, start_m=None, slope_deg=None))
    terrain = run.course_for_seed(original, seed)
    name = ("track_" if terrain.kind == "track" else "") + gait
    params = run.conditions(seed)
    if getattr(terrain, "variation", None) is not None:
        rng = np.random.default_rng([seed, 650, 3])
        params["initial_lateral_m"] = rng.uniform(-0.12, 0.12)
        params["initial_yaw_deg"] = rng.uniform(-3.0, 3.0)
    camera = "monitor" if gait in ("jump", "step", "roll") else None
    manifest = json.loads((run.WORK / "build.json").read_text())
    camera, impair = run.camera_options(terrain, manifest, camera, False)
    return original, terrain, dict(name=f"{course}-{gait}-{seed}", gait=gait, mode=name,
        seed=seed, family=course, index=MOTIONS.index(name), params=params,
        terrain=asdict(terrain), points=terrain.points, sections=list(terrain.names),
        camera=camera, cameraSeed=seed if impair else None, fps=25)


def random_values(instruments):
    imu, pads = instruments.imu, instruments.pads
    return (np.r_[imu.bias, pads.gain], np.concatenate([
        v.ravel() for v in [imu.noise,imu.mag_noise,instruments.ranger.noise,pads.noise]
    ]))


def scene(course,gait,seed,scratch=None):
    import run
    from simulation.contacts import GroundLog
    _, terrain, meta = description(course,gait,seed)
    ref = run.motion(meta["mode"])
    assets = run.fetch(run.WORK / "src/berkeley")
    model,data,idx = run.initialize(assets,meta["params"],ref,terrain,camera=True)
    plant = run.Instruments(meta["params"],model,data,idx,True,seed,ref)
    ground = GroundLog(model,data,terrain,1)
    assert len(terrain.names)<=52
    lookup = np.full((2,model.ngeom),-1,dtype="<i4")
    for row,mapping in zip(lookup,(ground.ground,plant.pads.channels)):
        for geom, val in mapping.items():
            row[geom] = val
    mb = np.empty(mj.mj_sizeModel(model), dtype=np.uint8)
    mj.mj_saveModel(model, None, mb)
    binary = b"".join((mb.tobytes(),lookup.tobytes(),ground.codes.tobytes(),ground.regions.tobytes()))
    meta.update(modelBytes=len(mb), bodies=model.nbody, qpos=model.nq, geoms=model.ngeom,
        frames=len(ref), pose=data.qpos[:7].tolist(), bias=plant.bias.tolist(), idx=idx.tolist(),
        beams=plant.ranger.beams.ravel().tolist(), delay=plant.delay, phase=plant.tx_phase,
        modelHash=hashlib.sha256(mb).hexdigest(), joints=list(run.JOINTS))
    if terrain.kind=="hurdle" or getattr(terrain,"circuit",False):
        meta["bar"] = asdict(terrain.hurdle if terrain.kind=="route" else terrain)
    if scratch:
        directory=scratch/meta["name"]
        directory.mkdir(parents=True,exist_ok=True)
        constants,noise = random_values(plant)
        np.r_[meta["pose"], plant.bias,idx,plant.ranger.beams.ravel(),constants].tofile(directory/"init")
        noise.tofile(directory/"noise")
        data.qpos.tofile(directory/"q0")
        data.qacc_warmstart.tofile(directory/"warm0")
        (directory/"scene").write_bytes(binary)
        (directory/"config.json").write_text(json.dumps(meta))
    return meta,binary


def archive(meta,binary):
    text = json.dumps(meta,separators=(",",":"),allow_nan=False).encode()
    raw = struct.pack("<I",len(text))+text+binary
    return raw,hashlib.sha256(raw).hexdigest()


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("zllm",type=Path)
    p.add_argument("work",type=Path)
    p.add_argument("--scratch",type=Path)
    p.add_argument("--write",action="store_true")
    p.add_argument("--ids",type=int,nargs="+")
    args=p.parse_args()
    bind(args.zllm,args.work)
    ids=args.ids if args.ids is not None else range(len(PRESETS))
    entries=[]
    for id in ids:
        meta,binary=scene(*PRESETS[id],args.scratch)
        raw,digest=archive(meta,binary)
        path = OUT / "models" / (meta["name"]+".bin")
        entries.append([*PRESETS[id],digest])
        if args.write:
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
        elif not args.ids or path.exists():
            assert gzip.decompress(path.read_bytes())==raw, path
        print(id,meta["name"],meta["qpos"],meta["geoms"],len(raw),digest[:12])
    if not args.ids:
        text="// Generated by tools/zllm-gait/scene.py\nexport const scenes = "+json.dumps(entries,indent=2)+";\n"
        if args.write:
            (OUT/"scenes.js").write_text(text)
        else:
            assert text==(OUT/"scenes.js").read_text()
