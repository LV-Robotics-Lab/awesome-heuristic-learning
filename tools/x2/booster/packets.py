"""Replay the actual browser sensor and command history through native code."""
import argparse
import gzip
import json
import os
from pathlib import Path
import subprocess as sp
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace

sys.path.insert(0,str(Path(__file__).resolve().parent))
from native import make, check_sources, mujoco, np, CLIP


def compare(packet, ref, agent, plant):
    nj=31
    w=10+2*nj
    sent=packet[:,-nj:]
    errors=[]
    values=[]
    for k in range(len(sent)):
        sensors=packet[k,:w if k==0 else 4*w].reshape(-1,w)
        gyro,accel,quat,pos,vel=np.split(sensors,(3,6,10,10+nj),axis=1)
        obs=SimpleNamespace(step=k,issued=sent[:k].copy(),gyro=gyro,accel=accel,quat=quat,
                            joint_pos=pos,joint_vel=vel)
        preview=ref.window(k,min(len(ref),k+51))
        if k==0:
            agent.reset(None,preview)
        raw=agent.act(obs,preview)
        cmd=plant.full(raw)
        values.append(cmd)
        errors.append(np.abs(cmd-sent[k])[plant.DRIVEN])
    x=np.asarray(errors)
    assert x.shape==(500,len(plant.DRIVEN)) and np.isfinite(x).all()
    mark,slot=map(int,np.unravel_index(x.argmax(),x.shape))
    joint=int(plant.DRIVEN[slot])
    return dict(step=mark, joint=plant.JOINTS[joint], native_rad=values[mark][joint], browser_rad=sent[mark,joint],
                first=float(x[0].max()),median=float(np.median(x)),p99=float(np.quantile(x,.99)),
                maximum=float(x.max()),rms=float(np.sqrt(np.mean(x*x))),count=x.size,
                stops=int(agent.stops))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("root", type=Path)
    p.add_argument("out", type=Path)
    args = p.parse_args()
    code = args.root.resolve()
    check_sources(code)
    assert mujoco.__version__ == '3.11.0'
    sys.path.insert(0, str(code))
    from cbwbt import evaluate, motion, plant
    ref = motion.load(code / CLIP)
    with TemporaryDirectory() as stage:
        ctrl = evaluate.load_controller(make(code, Path(stage), False))(plant.build())
        for path in sorted(args.out.glob("squat_and_reach-*.input.gz")):
            packet = np.frombuffer(gzip.decompress(path.read_bytes()), '<f8').reshape(500,319)
            stats = compare(packet, ref, ctrl, plant)
            print(json.dumps(dict(run=path.name.split('.')[0], **stats)), flush=True)


if __name__ == '__main__':
    main()
