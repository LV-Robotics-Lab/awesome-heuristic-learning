"""Run the pinned 996-byte release on real Gymnasium observations, headless.

The gzip files are temporary test inputs for compare.mjs. Keep them outside
docs. The browser never receives any reference sensor, action or pose during
its independent rollout.
"""
import argparse
import csv
import gzip
from hashlib import sha256
import json
import os
from pathlib import Path
from platform import python_version
from struct import pack

os.environ.setdefault("SDL_VIDEODRIVER","dummy")
os.environ.setdefault("SDL_AUDIODRIVER","dummy")
os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT","1")
import Box2D
import gymnasium as gym
import numpy as np
import pygame

LAB=Path(__file__).resolve().parents[2]/"docs/lab/drive"


def inputs(root):
    manifest=json.loads((LAB/"source.js").read_text().split("export const release=")[1].split(";\n")[0])
    for name in ("policies/carracing.py","evaluate.py","results/summary.json","results/carracing100.csv"):
        raw=(root/name).read_bytes()
        if sha256(raw).hexdigest()!=manifest["files"][name]:
            raise ValueError(f"Expected {name} from {manifest['commit']}")
    raw=(root/"policies/carracing.py").read_bytes()
    bench=next(r for r in json.loads((root/"results/summary.json").read_text()) if r["task"]=="CarRacing-v3")
    assert sha256(raw).hexdigest()==bench["hl_sha256"] and len(raw)==996
    namespace={}
    exec(compile(raw,"policies/carracing.py","exec"),namespace)
    table={int(row["seed"]):row for row in csv.DictReader((root/"results/carracing100.csv").open())}
    return manifest["commit"],namespace,table


def reading(u):
    bodies=[u.car.hull,*u.car.wheels]
    values=[]
    for i,b in enumerate(bodies):
        values.extend([*b.position,b.angle,*b.linearVelocity,b.angularVelocity])
        if i:
            values.extend([b.joint.angle,*b.GetWorldVector((1,0)),len(b.tiles)])
    return pack("<48f",*values,u.tile_visited_count,float(u.new_lap))


def run(seed,env,namespace,published,out):
    observation,_=env.reset(seed=seed)
    u=env.unwrapped
    samples=bytearray()
    states=bytearray(reading(u))
    controls=bytearray()
    total=0.
    for t in range(1000):
        image=observation.copy()
        image[84:]=0
        samples+=image[65:10:-3,::2,1].tobytes()
        act=np.asarray(namespace["policy"](image,t),dtype=np.float32)
        observation,r,term,trunc,_=env.step(act)
        total+=float(r)
        states+=reading(u)
        controls+=pack("<3f9d",*act,*namespace["Z"],*(w.omega for w in u.car.wheels),r)
        if term or trunc:
            break
    steps=t+1
    ref=published.get(seed)
    summary=dict(seed=seed,steps=steps,score=total,tiles=len(u.track),covered=u.tile_visited_count,
                 term=bool(term),trunc=bool(trunc),sample_sha256=sha256(samples).hexdigest(),
                 author_score=float(ref["hl_return"]) if ref else None,
                 author_steps=int(ref["hl_steps"]) if ref else None)
    if ref:
        summary["matches_author"]=steps==summary["author_steps"] and round(total,6)==summary["author_score"]
    p=out/f"{seed}.gz"
    with gzip.GzipFile(str(p)+".part","wb",compresslevel=1,mtime=0) as output:
        output.write((json.dumps(summary,separators=(",",":"))+"\n").encode())
        output.write(states)
        output.write(controls)
        output.write(samples)
    Path(str(p)+".part").replace(p)
    return summary


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("--seeds",nargs="+",type=int,default=list(range(1000,1100)))
    args=parser.parse_args()
    root=args.out.resolve()
    if root.is_relative_to(LAB.parents[1]):
        raise ValueError("Keep native reference files outside the gallery.")
    root.mkdir(parents=True,exist_ok=True)
    commit,namespace,published=inputs(args.upstream)
    build=dict(commit=commit,python=python_version(),numpy=np.__version__,gymnasium=gym.__version__,
               pygame=pygame.version.ver,smoothscale=pygame.transform.get_smoothscale_backend(),
               box2d=Box2D.__version__,wheel=sha256(Path(Box2D._Box2D.__file__).read_bytes()).hexdigest())
    (root/"version.json").write_text(json.dumps(build,indent=2)+"\n")
    print(build,flush=True)
    env=gym.make("CarRacing-v3",continuous=True)
    try:
        for seed in args.seeds:
            r=run(seed,env,namespace,published,root)
            print(seed,r["steps"],round(r["score"],6),r.get("matches_author"),flush=True)
    finally:
        env.close()


if __name__=="__main__":
    main()
