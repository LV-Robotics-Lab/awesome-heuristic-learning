"""Native HighwayEnv checks for ziangit's two 998-byte driving rules.

A passive wrapper records each road.step after its collision checks. Keep the
temporary gzip recordings outside docs. No reference trajectory is shipped.
"""
import argparse
import csv
import gzip
from hashlib import sha256
from importlib.metadata import version
import json
import os
from pathlib import Path
from platform import python_version
import struct
import time

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("MPLBACKEND", "Agg")
os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import gymnasium as gym
import highway_env  # register the original environments
import numpy as np

LAB=Path(__file__).resolve().parents[3]/"docs/lab/drive"
IDS={"highway":"highway-fast-v0","roundabout":"roundabout-v0"}
TEST=range(70_040_000,70_040_256)


def inputs(root,kind):
    manifest=json.loads((LAB/"source.js").read_text().split("export const release=")[1].split(";\n")[0])
    policy=f"policies/{kind}.py"
    table=f"results/{kind}256.csv"
    for name in (policy,table,"evaluate.py","results/summary.json"):
        data=(root/name).read_bytes()
        if sha256(data).hexdigest()!=manifest["files"][name]:
            raise ValueError(f"Expected {name} from {manifest['commit']}")
    raw=(root/policy).read_bytes()
    result=next(r for r in json.loads((root/"results/summary.json").read_text()) if r["task"]==IDS[kind])
    assert sha256(raw).hexdigest()==result["hl_sha256"] and len(raw)==998
    ns={}
    exec(compile(raw,policy,"exec"),ns)
    with (root/table).open() as f:
        published={int(row["seed"]):row for row in csv.DictReader(f)}
    return manifest["commit"],ns,published


def roads(network):
    lanes=[]
    for start,branches in network.graph.items():
        for end,segment in branches.items():
            for idx,lane in enumerate(segment):
                d=lane.to_config()
                lanes.append([start,end,idx,d["class_path"].split(".")[-1],d["config"]])
    return lanes


def snapshot(road,lanes,stream):
    for v in road.vehicles:
        impact=v.impact if v.impact is not None else (0.,0.)
        stream.extend(struct.pack("<15d",*v.position,v.heading,v.speed,
            v.action["steering"],v.action["acceleration"],v.target_speed,
            getattr(v,"timer",0.),getattr(v,"DELTA",0.),*impact,
            lanes[tuple(v.lane_index)],lanes[tuple(v.target_lane_index)],
            float(v.crashed),float(v.impact is not None)))


def run(env,seed,ns,published,lanes,out):
    obs,_=env.reset(seed=seed)
    u=env.unwrapped
    road=u.road
    states=bytearray()
    observations=bytearray()
    actions=[]
    total=0.
    speed=0.
    snapshot(road,lanes,states)
    rng=dict(u.np_random.bit_generator.state)
    rng["state"]={k:str(v) for k,v in rng["state"].items()}
    original=road.step

    def capture(dt):
        original(dt)
        snapshot(road,lanes,states)

    road.step=capture
    while True:
        assert obs.shape==(5,5) and obs.dtype==np.float32
        observations+=obs.astype("<f4",copy=False).tobytes()
        action=int(ns["policy"](obs,len(actions)))
        obs,r,term,trunc,info=env.step(action)
        total+=float(r)
        speed+=float(info["speed"])
        actions.append([action,float(r),float(info["speed"]),ns.get("Z",[]).copy()])
        if term or trunc:
            break
    road.step=original
    observations+=obs.astype("<f4",copy=False).tobytes()
    k=len(actions)
    mean=speed/k
    crash=bool(info.get("crashed",False))
    hz=u.config["simulation_frequency"]
    assert len(states)==(hz*k+1)*len(road.vehicles)*120
    ref=published.get(seed)
    match=None if not ref else (
        round(total,6)==float(ref["hl_return"]) and k==int(ref["hl_steps"])
        and crash==bool(int(ref["hl_crashed"])) and round(mean,4)==float(ref["hl_mean_speed"]))
    record=dict(seed=seed,hz=hz,cars=len(road.vehicles),steps=k,score=total,mean=mean,crash=crash,
        term=bool(term),trunc=bool(trunc),author_match=match,rng=rng,decisions=actions)
    target=out/f"{seed}.gz"
    with gzip.GzipFile(str(target)+".part","wb",compresslevel=1,mtime=0) as f:
        f.write(json.dumps(record,separators=(",",":")).encode()+b"\n")
        f.write(observations)
        f.write(states)
    Path(str(target)+".part").replace(target)
    return record


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("--mode",choices=list(IDS),nargs="+",default=list(IDS))
    parser.add_argument("--seeds",nargs="+",type=int)
    parser.add_argument("--dev",action="store_true",help="also include the development seeds")
    parser.add_argument("--roads",type=Path,help="also export the fixed lane geometry as a JS module")
    args=parser.parse_args()
    if args.out.resolve().is_relative_to(LAB.parents[1]):
        raise ValueError("Keep transient recordings outside docs")
    profile={p:version(p) for p in ["highway-env","gymnasium","numpy","pandas"]}
    profile["python"]=python_version()
    if profile["highway-env"]!="1.12.2":
        raise ValueError("Use highway-env 1.12.2")
    print(profile,flush=True)
    start=time.monotonic()
    layouts={}
    for kind in args.mode:
        out=args.out/kind
        out.mkdir(parents=True,exist_ok=True)
        profile["commit"],ns,table=inputs(args.upstream,kind)
        env=gym.make(IDS[kind])
        try:
            env.reset(seed=70_040_000)
            geometry=layouts[kind]=roads(env.unwrapped.road.network)
            lanes={tuple(item[:3]):i for i,item in enumerate(geometry)}
            extra=[*range(32),*range(100,228)] if args.dev else []
            cases=args.seeds or [*TEST,*extra]
            hits=0
            for i,seed in enumerate(cases):
                r=run(env,seed,ns,table,lanes,out)
                hits+=int(bool(r["author_match"]))
                if i<4 or (i+1)%20==0 or i+1==len(cases) or r["author_match"] is False:
                    print(kind,i+1,seed,r["steps"],round(r["score"],6),r["crash"],
                        r["author_match"],hits,round(time.monotonic()-start,1),flush=True)
        finally:
            env.close()
    (args.out/"profile.json").write_text(json.dumps(profile,indent=2)+"\n")
    if args.roads:
        assert list(layouts)==list(IDS)
        lines=["// Fixed HighwayEnv 1.12.2 lane definitions. See HighwayEnv-LICENSE.txt.",
               "// Generated by tools/drive/traffic/native.py from lane.to_config().",
               "export const roadData={"]
        for name,lanes in layouts.items():
            lines.append(f"  {name}:[")
            lines.extend("    "+json.dumps(lane,separators=(",",":"))+"," for lane in lanes)
            lines.append("  ],")
        lines.append("};")
        args.roads.write_text("\n".join(lines)+"\n")


if __name__=="__main__":
    main()
