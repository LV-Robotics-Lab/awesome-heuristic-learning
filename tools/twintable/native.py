"""Read a pinned upstream checkout and run its Cell.trial() on public layouts."""
import argparse
import gzip
from hashlib import sha256
import json
import os
from pathlib import Path
import platform
import sys
import time

if sys.platform != "darwin":
    os.environ.setdefault("MUJOCO_GL","egl")
os.environ.setdefault("LP_NUM_THREADS","1")
import numpy as np
import mujoco as mj


HERE = Path(__file__).resolve().parent
PIN = json.loads((HERE / "sources.json").read_bytes())


def sha(raw):
    return sha256(raw).hexdigest()


def verify(root):
    for file, digest in PIN["sha256"].items():
        if file != "before" and sha((root / file).read_bytes()) != digest:
            raise ValueError(f"Wrong source revision for {file}")
    candidate = (root / "policy.py").read_bytes()
    prefix = b"x,y,44,6,"
    def height(mm):
        return prefix + str(mm).encode() + b",-pi/2"
    # Inverse of the single repair documented in the project's README.
    before = candidate.replace(height(185), height(120))
    if sha(before) != PIN["sha256"]["before"]:
        raise ValueError("The rejected program's checksum changed")
    return {"before": before, "after": candidate, "idle": (root / "base.py").read_bytes()}


def plan(root, suite):
    examples = json.loads((root / "evidence/examples.json").read_bytes())
    cases = json.loads((root / "evidence/repair.json").read_bytes())["cases"]
    rows = []
    def add(group, task, shift, seed, revision, known=None):
        rows.append(dict(key=f"{task}_{int(shift)}_{seed}_{revision}", group=group, task=task,
                         shift=shift, seed=seed, revision=revision, known=known))
    for item in sorted(cases, key=lambda c: not (c["public_seed"] == 809 and c["shift"])):
        for kind, field in [("before","old"),("after","revised")]:
            add("repair", "bud", item["shift"], item["public_seed"], kind, dict(
                passed=item[field]=="ok",reason=item[field]))
    for pair in examples:
        for kind, field in [("after","candidate"),("idle","idle")]:
            r = pair[field]
            add("examples",r["task"],r["shift"],r["seed"],kind,
                {k:r[k] for k in ("passed","reason","ticks","images")})
    for task, shift, seed in json.loads((HERE / "draws.json").read_bytes()):
        add("extra", task, shift, seed, "after")
    if len(rows)!=124 or len(set(r["key"] for r in rows))!=124:
        raise ValueError("Unexpected trial set")
    if suite=="smoke":
        return [r for r in rows if (r["seed"]==809 and r["shift"]) or
                (r["group"]=="examples" and r["shift"] and r["task"]!="bud" and r["revision"]=="after")]
    return rows if suite=="all" else [r for r in rows if r["group"]!="extra"]


class Camera:
    """Delegating tap. The simulator retains the original image and applies gain."""
    def __init__(self, renderer):
        self.renderer = renderer
        self.frames, self.scenes = [], []

    def update_scene(self, data, camera):
        self.renderer.update_scene(data,camera=camera)
        self.scenes.append(np.concatenate((data.geom_xpos.ravel(),data.geom_xmat.ravel())))

    def render(self):
        pixels = self.renderer.render()
        self.frames.append(pixels.copy())
        return pixels

    def __getattr__(self,key):
        return getattr(self.renderer,key)


def run(cell, source, meta, path, camera_detail=False):
    m, original = cell.m, cell.rgb
    camera = Camera(original)
    cell.rgb = camera
    ns = {}
    exec(compile(source,"policy.py","exec"),ns)
    images, actions, states, first = [], [], [], {}
    def observed():
        agent=ns["policy"]()
        pixels = None
        while True:
            if pixels is not None:
                images.append(pixels.copy())
            try:
                a=agent.send(pixels)
            except StopIteration:
                return
            if a is not None:
                actions.append(np.asarray(a).copy())
            pixels=yield a

    fingers=set(int(m.geom(f"p{i}{j}").id) for i in range(2) for j in range(2))
    bud=meta["task"]=="bud"
    if bud:
        lid=int(m.body("lid").id)
        item=int(m.body("item0").id)
    def hook(model,d,tick):
        states.append(np.concatenate(([tick],d.qpos,d.qvel)))
        if np.any(d.xfrc_applied):
            first.setdefault("push",tick)
        if bud:
            for ga,gb in d.contact.geom:
                a,b=int(ga),int(gb)
                if m.geom_bodyid[a]==lid:a,b=b,a
                if m.geom_bodyid[b]!=lid:continue
                if m.geom_bodyid[a]==item:first.setdefault("bud",tick)
                if a in fingers:first.setdefault("left" if a in left else "right",tick)
    left={int(m.geom(f"p0{i}").id) for i in range(2)}
    try:
        verdict=cell.trial(observed,meta["seed"],meta["shift"],hook)
    finally:
        cell.rgb=original
    key=meta["key"]
    if len(images)!=verdict["images"] or len(actions)!=verdict["ticks"]:
        raise ValueError("Unexpected frame or action count at "+key)
    # No simulator states or decisions are loaded by the public demo.
    blobs={}
    for name,values,fmt in (("images",images,"u1"),("actions",actions,"<f8"),("states",states,"<f8")):
        data=np.asarray(values,dtype=fmt).tobytes()
        blobs[name]=sha(data)
        (path/(key+"."+name+".gz")).write_bytes(gzip.compress(data,compresslevel=1,mtime=0))
    if camera_detail:
        # Inspect pixel mismatches locally in isolated camera checks.
        metadata=dict(geom=[x.tolist() for x in camera.scenes],n=m.ngeom,
                      rgba=m.geom_rgba.ravel().tolist(),size=m.geom_size.ravel().tolist(),
                      kind=m.geom_type.tolist(),
                      tess=[int(m.vis.quality.numslices),int(m.vis.quality.numstacks),int(m.vis.quality.numquads)])
        for kind,b in [("meta", json.dumps(metadata).encode()),("raw",np.asarray(camera.frames,dtype="u1").tobytes())]:
            (path/(key+"."+kind+".gz")).write_bytes(gzip.compress(b,compresslevel=1,mtime=0))
    return dict(meta=meta, verdict=verdict, source=sha(source), nq=m.nq, nv=m.nv,
                frames=[sha(a.tobytes()) for a in images], first=first,
                masks=[sha(np.packbits(np.asarray(ns["vision"](a)),axis=0,
                                       bitorder="little")[0].tobytes()) for a in images],
                states=len(states), blobs=blobs,
                recorded_agrees=(all(verdict[k]==v for k,v in meta["known"].items())
                    if meta["known"] else None))


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source",type=Path)
    ap.add_argument("output",type=Path)
    ap.add_argument("--suite",choices=("smoke","public","all"),default="smoke")
    ap.add_argument("--camera-detail",action="store_true")
    args=ap.parse_args()
    root=args.source.resolve()
    programs=verify(root)
    work=args.output
    work.mkdir(parents=True,exist_ok=True)
    if mj.__version__!="4.2.0" or np.__version__!="2.5.5":
        raise ValueError("Use the upstream versions, mujoco==4.2.0 and numpy==2.5.5")
    env=dict(mujoco=mj.__version__,numpy=np.__version__,python=platform.python_version(),
             system=platform.system(),machine=platform.machine(),gl=os.getenv("MUJOCO_GL","default"))
    items=plan(root,args.suite)
    manifest=dict(suite=args.suite,env=env,commit=PIN["rev"],items=items)
    name=work/"plan.json"
    if name.exists() and json.loads(name.read_bytes())!=manifest:
        raise ValueError("Different plan or environment. Use a new output directory.")
    name.write_text(json.dumps(manifest,indent=2)+"\n")
    # Only the two preverified modules enter the import path.
    from importlib.util import spec_from_file_location, module_from_spec
    for k in ("scene","sim"):
        spec=spec_from_file_location(k,root/(k+".py"))
        module=module_from_spec(spec)
        sys.modules[k]=module
        spec.loader.exec_module(module)
    cells={}
    start=time.monotonic()
    for n,meta in enumerate(items,1):
        task=meta["task"]
        out=work/(meta["key"]+".native.json")
        if out.exists() and (not args.camera_detail or (work/(meta["key"]+".meta.gz")).exists()):
            if "masks" in json.loads(out.read_bytes()):continue
        if task not in cells:
            cells[task]=sys.modules["sim"].Cell(task)
        rec=run(cells[task],programs[meta["revision"]],meta,work,args.camera_detail)
        out.write_text(json.dumps(rec,indent=2,allow_nan=False)+"\n")
        d=rec["verdict"]
        print(f"{n}/{len(items)}",meta["key"],d["reason"],d["ticks"],d["images"],
              rec["first"],rec["recorded_agrees"],f"{time.monotonic()-start:.1f}s",flush=True)


if __name__=="__main__":
    main()
