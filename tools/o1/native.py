"""Pinned NumPy control on identical sensor inputs + native MuJoCo closed loops."""
import hashlib
import importlib.util
import json
import os
import platform
import subprocess
import sys
from pathlib import Path

for name in ["VECLIB_MAXIMUM_THREADS","OMP_NUM_THREADS","MKL_NUM_THREADS","OPENBLAS_NUM_THREADS","BLIS_NUM_THREADS"]:
    os.environ[name]="1"
import numpy as np
import mujoco

HERE=Path(__file__).resolve().parent
PINS=json.loads((HERE.parent.parent/"docs/lab/o1/pins.js").read_text().split("export const pins = ")[1].rstrip(";\n"))
SRC=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
OUT.mkdir(exist_ok=True, parents=True)
for key, (size,sha) in PINS["files"].items():
    data=(SRC/key).read_bytes()
    if len(data)!=size or hashlib.sha256(data).hexdigest()!=sha:
        raise ValueError("Source mismatch "+key)
if mujoco.__version__!="3.16.0" or sys.byteorder!="little":
    raise ValueError("Expected a little-endian host with MuJoCo 3.16.0")


def module(rel):
    path=SRC/rel
    spec=importlib.util.spec_from_file_location(path.stem,path)
    obj=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


policy=module("hl/control.py").Controller()
table=b"".join(policy.m[k].astype("<f4").tobytes(order="C") for k in module("tools/pack.py").SHAPES)
if table!=(SRC/"docs/assets/feedback.bin").read_bytes():
    raise ValueError("NPZ packing does not match feedback.bin")
results=[]
same=[]
env={k:os.environ[k] for k in ("TMPDIR","HOME","PATH") if k in os.environ}
p=subprocess.Popen(["node","--single-threaded",str(HERE/"reference.mjs"),str(SRC),str(OUT/"node.json"),"paired"],
                   stdin=subprocess.PIPE,stdout=subprocess.PIPE,env=env)

def recv(n,dtype="<f8"):
    return np.frombuffer(p.stdout.read(n*np.dtype(dtype).itemsize),dtype,count=n)


def send(*arrays):
    for a in arrays:
        p.stdin.write(a.tobytes(order="C"))
    p.stdin.flush()


try:
    while True:
        cmd=p.stdout.read(1)
        if cmd==b"X":
            break
        if cmd==b"B":
            policy.reset()
            inp_count=0
            about=0.0
            count=0
            worst=[]
        elif cmd==b"M":
            xml=p.stdout.read(int(recv(1,"<u4")[0])).decode("utf8")
            model=mujoco.MjModel.from_xml_string(xml)
            d=mujoco.MjData(model)
            send(np.array([model.nq,model.nv,model.nu,model.ngeom,model.nbody],"<u4"),
                 np.array([model.opt.timestep],"<f8"))
        elif cmd in (b"R",b"F",b"S"):
            if cmd==b"R":
                model.geom_friction[:,0]=recv(model.ngeom*3).reshape(-1,3)[:,0]
                mujoco.mj_resetData(model,d)
            elif cmd==b"F":
                d.qpos[:]=recv(model.nq)
                d.qvel[:]=recv(model.nv)
                mujoco.mj_forward(model,d)
            else:
                d.ctrl[:]=recv(model.nu)
                mujoco.mj_step(model,d)
            send(d.qpos,d.qvel,d.xpos,d.xmat)
        elif cmd in (b"I",b"A"):
            a=policy.act(recv(2336,"<f4")[None])[0].astype("<f4")
            if cmd==b"A":
                send(a)
        elif cmd==b"O":
            got=recv(29,"<f4")
            delta=np.abs(got.astype("d")-a)
            if not np.isfinite(delta).all():
                raise ValueError("NaN in comparison")
            j=int(delta.argmax())
            if delta[j]>about:
                about=float(delta[j])
                worst=[inp_count+1,j,float(a[j]),float(got[j])]
            count+=int(np.count_nonzero(delta>8e-5+1e-5*np.abs(a.astype("d"))))
            inp_count+=1
        elif cmd==b"E":
            same.append(dict(inputs=inp_count,abs_max=about,exceeded=count,worst=worst))
        elif cmd==b"N":
            n,fall=recv(2,"<u4")
            xyz=recv(3)
            if not np.isfinite(xyz).all():
                raise ValueError("Non-finite endpoint")
            results.append(dict(ticks=int(n),fall=bool(fall),xyz=xyz.tolist()))
        else:
            raise RuntimeError("Unexpected peer command "+str(cmd))
    if p.wait()!=0:
        raise RuntimeError("Node failed")
finally:
    if p.poll() is None:
        p.terminate()
        p.wait()
node=json.loads((OUT/"node.json").read_text())
for r,s,o in zip(results,same,node["results"],strict=True):
    if s["inputs"]!=o["ticks"]:
        raise ValueError("Different replay lengths")
    r["name"]=o["name"]
    r["sameInput"]=s
report=dict(python=platform.python_version(),platform=platform.system()+" "+platform.machine(),
            numpy=np.__version__,mujoco=mujoco.__version__,revision=PINS["revision"],
            packed=hashlib.sha256(table).hexdigest(),results=results)
(OUT/"native.json").write_text(json.dumps(report,indent=2)+"\n")
print("Identical sensor inputs",sum(i["inputs"] for i in same),
      "max abs",max(i["abs_max"] for i in same),"outside reference tolerance",sum(i["exceeded"] for i in same))
