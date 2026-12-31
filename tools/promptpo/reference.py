"""Rebuild private state/control references for the browser cross-check."""
import argparse
import csv
import hashlib
import json
from pathlib import Path

import gymnasium as gym
import mujoco
import numpy as np

import bench

HERE = Path(__file__).resolve().parent
DOC = HERE.parents[1] / "docs/lab/promptpo"


def pack(state, u, key, poses):
    d = u.data
    fields = [state, d.qpos, d.qvel]
    if key == "reach":
        fields.extend((d.body("fingertip").xpos, d.body("target").xpos))
    elif key == "ant":
        fields.extend((d.body("torso").xpos, d.cfrc_ext.ravel()))
    elif key == "double":
        fields.append(d.site_xpos[0])
    if poses:
        fields.extend((d.geom_xpos.ravel(), d.geom_xmat.ravel(), d.xanchor.ravel()))
    return np.concatenate(fields).astype("<f8", copy=False).tobytes()


def record(folder, key, seed, rep, classes, truth):
    env, ob, reward, pc = classes
    ref = truth[(seed, rep)]
    action = pc[rep]().act
    state, _ = env.reset(seed=seed)
    assert hashlib.sha256(state.astype("<f8").tobytes()).hexdigest() == ref["start_sha256"]
    ctrl = hashlib.sha256()
    b = ob()
    b.fill_from_env(env, state)
    score, gym_score, n, largest = 0., 0., 0, 0.
    poses = seed == 0
    with (folder / f"{key}-{seed}-{rep}.bin").open("wb") as f:
        initial = pack(state, env.unwrapped, key, poses)
        f.write(initial)
        while True:
            u = action(b)
            assert np.isfinite(u).all()
            encoded = np.asarray(u, dtype="<f8").tobytes()
            ctrl.update(encoded)
            state, value, end, limit, _ = env.step(u)
            nxt = ob()
            nxt.fill_from_env(env, state)
            m = float(reward.calculate_reward(b, u, nxt))
            score += m
            gym_score += float(value)
            largest = max(largest, abs(m-float(value)))
            n += 1
            f.write(encoded)
            f.write(np.array([m, value, end, limit], dtype="<f8").tobytes())
            f.write(pack(state, env.unwrapped, key, poses))
            b = nxt
            if end or limit:
                break
    assert [n, int(end), int(limit)] == [int(ref[k]) for k in ("steps", "end", "limit")]
    assert [score, gym_score, largest] == [float(ref[k]) for k in ("score","gym_score","max_step_delta")]
    assert ctrl.hexdigest() == ref["actions_sha256"]
    return dict(ref, key=key, seed=seed, rep=rep, poses=poses, width=len(initial)//8)


def main(src, out, count, keys):
    assert (gym.__version__, mujoco.__version__, np.__version__) == ("1.2.3", "3.6.0", "2.2.6")
    for name, digest in json.loads((HERE/"sources.json").read_bytes()).items():
        assert hashlib.sha256((src/name).read_bytes()).hexdigest() == digest
    models = json.loads((DOC/"scenes.json").read_bytes())
    with (HERE/"paired.csv").open() as stream:
        table = list(csv.DictReader(stream))
    mod = bench.register(src)
    out.mkdir(exist_ok=True,parents=True)
    for key in keys or models:
        task = models[key]["task"]
        classes = bench.setup(src, mod, task)
        truth = {(int(r["seed"]),int(r["round"])): r for r in table if r["task"]==task}
        runs = [record(out, key, k, j, classes, truth) for k in range(count) for j in (1,5)]
        (out/f"{key}.json").write_text(json.dumps(runs)+"\n")
        print(key,len(runs),sum(int(r["steps"]) for r in runs),"steps",flush=True)
        classes[0].close()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("src",type=Path)
    p.add_argument("out",type=Path)
    p.add_argument("--count",type=int,default=64)
    p.add_argument("--tasks",nargs="+")
    a = p.parse_args()
    main(a.src,a.out,a.count,a.tasks)
