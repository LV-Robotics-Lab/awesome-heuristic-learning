"""Build the frozen, layout-independent push library and compile the official scene."""
from argparse import ArgumentParser
from pathlib import Path
import gzip
import hashlib
import json
import sys
from sources import UI, MANIFEST, obtain

STRESS=(42,10000,10037,*range(20000,20020),*range(30000,30050))

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def publish(name,raw,write):
    dest=UI/name
    if write:
        dest.write_bytes(raw)
    elif dest.read_bytes()!=raw:
        raise ValueError(f"Artifact differs: {name}")
    print(name,len(raw),sha(raw),flush=True)
    return {"bytes":len(raw),"sha256":sha(raw)}

def scene_bytes(m):
    import mujoco as mj
    import numpy as np
    buf=np.zeros(mj.mj_sizeModel(m),np.uint8)
    mj.mj_saveModel(m,buffer=buf)
    return buf.tobytes()

def compile_scenes(root,write):
    import sim,letters
    import mujoco as mj
    import numpy as np
    model=sim.model()
    raw=scene_bytes(model)
    assert (model.nq,model.nv,model.nu)==(34,30,6)
    def opt(obj):
        return obj.tolist()
    def mat(q):
        a=np.empty(9)
        mj.mju_quat2Mat(a,q)
        return a.tolist()
    c=model.camera("depth")
    tcp=model.site("tcp")
    names=["J","E","P","A"]
    bodies=[model.body(s) for s in names]
    spec=dict(mjb=len(raw),camera=dict(index=int(c.id),body=int(c.bodyid[0]),
         p=opt(c.pos),R=mat(c.quat),fovy=float(c.fovy[0])),
         near=model.vis.map.znear*model.stat.extent,
         far=model.vis.map.zfar*model.stat.extent,
         tip=int(model.geom("tip").id),table=int(model.geom("table").id),
         site=dict(body=int(tcp.bodyid[0]),p=opt(tcp.pos)),
         letterIds=[int(b.id) for b in bodies],contype=opt(model.geom_contype),
         friction={s:opt(model.geom(s).friction) for s in ["tip","table"]},
         mass={n:opt(b.mass) for n,b in zip(names,bodies)},
         inertia={n:opt(b.inertia) for n,b in zip(names,bodies)},
         goals=opt(letters.GOAL),
         loops=[[[list(xy) for xy in ring.coords] for ring in [p.exterior,*p.interiors]]
                for p in letters.SHAPES], variants={},xmlsha=sha(sim.scene().encode()))
    # These are compiled masses/friction and derived constants. They carry no
    # layout, pose history, policy output or restart state from an episode.
    # Use XOR deltas against the nominal MJB, then compress in one stream.
    delta=[raw]
    demo=letters.sample(42)
    for index,seed in enumerate(STRESS,1):
        env=sim.Sim(demo,seed,stress=True,scan=True)
        m=env.m
        altered=scene_bytes(m)
        assert len(altered)==len(raw)
        delta.append(np.bitwise_xor(np.frombuffer(raw,np.uint8),np.frombuffer(altered,np.uint8)).tobytes())
        spec["variants"][seed]=dict(index=index,hash=sha(altered),
            friction={s:opt(m.geom(s).friction) for s in ["tip","table"]},
            mass={n:opt(m.body(n).mass) for n in names},
            inertia={n:opt(m.body(n).inertia) for n in names})
    spec["model"]=publish("scene.bin",gzip.compress(b"".join(delta),compresslevel=8,mtime=0),write)
    return spec

def build(root,write=False,reuse=False):
    import numpy as np
    import mujoco as mj
    import scipy, shapely
    sys.path.insert(0,str(obtain(root)))
    import primitives as p
    assert mj.__version__=="3.15.0"
    model=compile_scenes(root,write)
    model.update(versions=dict(numpy=np.__version__,mujoco=mj.__version__,
                               scipy=scipy.__version__,shapely=shapely.__version__),
                 commit=MANIFEST["commit"],library=[])
    data=bytearray()
    count=0
    for i,c in enumerate("JEPA"):
        f=p.CACHE/f"{c}.npy"
        if not (reuse and f.is_file()):
            # Calling the four original jobs sequentially avoids the upstream
            # convenience launcher's process pool. No scoring episode is run.
            p.build(i)
        table=np.load(f,allow_pickle=False)
        assert table.dtype==np.dtype("<f8") and table.shape[1]==31 and np.isfinite(table).all()
        count+=len(table)
        b=f.read_bytes()
        model["library"].append(dict(glyph=c,rows=len(table),bytes=len(b),sha256=sha(b)))
        # Byte planes improve deflate and restore each NPY bit for bit.
        data.extend(np.frombuffer(b,np.uint8).reshape((-1,8)).T.tobytes())
    assert count==24120,count
    model["predictions"]=publish("predict.bin",gzip.compress(bytes(data),compresslevel=8,mtime=0),write)
    publish("scene.json",(json.dumps(model,sort_keys=True,separators=(",",":"))+"\n").encode(),write)

if __name__=="__main__":
    args=ArgumentParser(description=__doc__)
    args.add_argument("root",type=Path)
    args.add_argument("--reuse",action="store_true",help="Use available local .npy files instead of recomputing.")
    args.add_argument("--write",action="store_true",help="Replace packaged data after checking versions.")
    build(**vars(args.parse_args()))
