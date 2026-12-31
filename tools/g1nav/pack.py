"""Freeze *only* compiled scenes. Share exact G1 mesh bytes among the variants."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

import mujoco as mj
import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1]/"docs/lab/g1nav"
REV = "bbb4c14813ee74eff933e6ed7e826fcf060d1727"
sys.path.insert(0,str(HERE.parent/"mj315"))
from compact import pack

SEEDS = [42,43,44,*range(1788451625,1788451635)]


def encode(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()


def stamp(buf):
    return dict(sha=sha256(buf).hexdigest(), size=len(buf))


def visual(m,raw):
    """Exact render-only meshes from the very same binary."""
    shapes=[]
    for i in np.flatnonzero(m.geom_group==1):
        mesh=int(m.geom_dataid[i])
        assert m.geom_type[i]==mj.mjtGeom.mjGEOM_MESH and mesh>=0
        rot=np.zeros(9)
        mj.mju_quat2Mat(rot,m.geom_quat[i])
        shapes.append(dict(body=int(m.geom_bodyid[i]), pos=m.geom_pos[i].tolist(), rot=rot.tolist(),
                           color=m.geom_rgba[i].tolist(), name=m.mesh(mesh).name,
                           v=int(m.mesh_vertadr[mesh]), f=int(m.mesh_faceadr[mesh]),
                           nv=int(m.mesh_vertnum[mesh]), nf=int(m.mesh_facenum[mesh])))
    assert len(shapes)==36
    return dict(shapes=shapes,vertices=raw.index(m.mesh_vert.tobytes()),faces=raw.index(m.mesh_face.tobytes()))


def fields(m):
    keys=('body_mass','body_parentid','body_ipos','body_bvhadr','body_bvhnum','body_geomadr',
          'geom_bodyid','geom_type','dof_armature','dof_damping','jnt_bodyid')
    return dict(body=[m.body(i).name for i in range(m.nbody)],
                geom=[m.geom(i).name for i in range(m.ngeom)],
                nbvh=int(m.body_bvhnum[0]),
                arrays={k:getattr(m,k).tolist() for k in keys})


def mesh_ranges(m,b):
    # Offsets of mesh-only data in the MJB written by MuJoCo 3.13.0.
    # World boxes change the size of the preceding, body-level arrays.
    first=int(m.mesh_bvhadr[0])
    spans=[]
    for data in [m.bvh_depth,m.bvh_child,m.bvh_nodeid,m.bvh_aabb]:
        block=data[first:].tobytes()
        spans.append((b.index(block),len(block)))
    v=b.index(m.mesh_vert.tobytes())
    spans.append((v,len(b)-v-20000))
    assert sorted(spans)==spans and all(n>0 for _,n in spans)
    return spans


def pack_models(source,write):
    sys.path.insert(0,str(source))
    import g1nav.plant as p
    from g1nav.robot import robot_dir
    from g1nav.scenes import SCENES,generate
    assert mj.__version__=="3.13.0" and np.__version__=="2.4.6"
    robot=robot_dir()

    def compile_scene(key,seed):
        scene=generate(key,seed)
        model=p.build_model(p.load_component(),robot,p.flow_boxes(scene['boxes']))
        assert (model.nq,model.nv,model.nu,model.nbody,model.opt.timestep)==(36,35,29,31,0.005)
        assert model.body_bvhadr[0]==0
        data=np.empty(mj.mj_sizeModel(model),np.uint8)
        mj.mj_saveModel(model,buffer=data)
        raw=data.tobytes()
        assert str(Path.home()).encode() not in raw
        return scene,model,raw

    def output(file,buf):
        if write:
            (OUT/file).write_bytes(buf)
        else:
            existing=(OUT/file).read_bytes()
            if file.endswith('.bin'):
                assert gzip.decompress(existing)==gzip.decompress(buf), file
            else:
                assert existing==buf,file

    def store(file,buf):
        output(file,gzip.compress(buf,compresslevel=9,mtime=0))
        return stamp(buf)

    _,r,b=compile_scene('turn',42)
    meta,stream=pack(r,b)
    output('meshes.bin',stream)
    spans=mesh_ranges(r,b)
    assets=dict(rev=REV, mesh=stamp(gzip.decompress(stream)), meta=meta, spans=spans,
                visual=visual(r,b),seeds=SEEDS, scenes=list(SCENES))
    del stream
    layouts={}
    templates={}
    base_chunks={}
    for name in SCENES:
        for seed in SEEDS:
            scene,m,raw=compile_scene(name,seed)
            if m.ngeom not in templates:
                templates[m.ngeom]=mesh_ranges(m,raw)
            spans2=templates[m.ngeom]
            chunks=[]
            holes=[]
            offset=0
            for (a,n),(start,z) in zip(spans,spans2,strict=True):
                assert offset<=start and z>=n and raw[start:start+n]==b[a:a+n]
                chunks.append(raw[offset:start])
                holes.append(start)
                offset=start+n
            chunks.append(raw[offset:])
            patch=b''.join(chunks)
            spec=dict(scene=scene,m=fields(m),offsets=holes,model=stamp(raw))
            base=base_chunks.setdefault(str(m.ngeom),patch)
            # Most static fields are identical across seeds.
            delta=np.bitwise_xor(np.frombuffer(patch,np.uint8),np.frombuffer(base,np.uint8))
            layouts[name+'-'+str(seed)]=[spec,delta.tobytes().hex()]
        print(name,len(raw),len(patch),flush=True)
    assets['layouts']=store('layouts.bin',encode(dict(shared={k:v.hex() for k,v in base_chunks.items()},cases=layouts)))
    code={path.relative_to(source).as_posix():path.read_text()
          for path in sorted((source/'g1nav').rglob('*'))
          if path.suffix in ('.py','.json','.cc','.txt')}
    assert len(code)==71
    assets['program']=store('program.bin',encode(code))
    assets['engine']=stamp(gzip.decompress((OUT/'engine.bin').read_bytes()))
    for key,file in [('LICENSE','LICENSE.txt'),('NOTICE','NOTICE-upstream.txt'),
                     ('THIRD_PARTY/Unitree.txt','UNITREE-LICENSE.txt')]:
        output(file,(source/key).read_bytes())
    output('manifest.js',b'export const assets = '+encode(assets)+b';\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('--write',action='store_true')
    args=p.parse_args()
    OUT.mkdir(exist_ok=True,parents=True)
    pack_models(args.source.resolve(),args.write)
