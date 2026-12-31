"""Save each original reference clip with the matching compiled physics model."""
import argparse
from hashlib import sha256
import gzip
import json
import os
from pathlib import Path
import subprocess as sp
import sys
from tempfile import TemporaryDirectory
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from native import PIN, ROBOTS, validate, mujoco as mj, np

OUT = HERE.parents[2]/'docs/lab/x2/cross'


def digest(b):
    return dict(size=len(b), sha=sha256(b).hexdigest())


def pack(root, name, target):
    sys.path.insert(0, str(root))
    os.environ['CBWBT_ROBOT'] = name
    from cbwbt import plant, motion
    m = plant.build()
    shape = [int(getattr(m,k)) for k in ('nq','nv','nu','na','njnt','nbody','nsite','nflex','ngeom')]
    assert m.nq==m.nv+1 and m.nv-6==m.nu and not m.na and not mj.mj_isSparse(m)
    readonly = ('body_geomadr body_geomnum body_parentid geom_priority geom_bodyid geom_size geom_type '
                'jnt_type jnt_bodyid jnt_range actuator_trnid site_bodyid site_pos').split()
    cfg = dict(read={k:getattr(m,k).tolist() for k in readonly}, shape=shape, driven=len(plant.DRIVEN),
               bodies=[m.body(i).name for i in range(m.nbody)], sites=[m.site(i).name for i in range(m.nsite)],
               geoms=[m.geom(i).name for i in range(m.ngeom)],
               warnings=mj.mjtWarning.mjNWARNING.value, bad=mj.mjtWarning.mjWARN_BADQACC.value,
               capsule=mj.mjtGeom.mjGEOM_CAPSULE.value, free=mj.mjtJoint.mjJNT_FREE.value,
               hinge=mj.mjtJoint.mjJNT_HINGE.value)
    model = np.empty(mj.mj_sizeModel(m), np.uint8)
    mj.mj_saveModel(m, None, model)
    paths = ('controller/controller.py controller/estimator.c controller/plan.c controller/robot.h '
             'cbwbt/__init__.py cbwbt/motion.py cbwbt/plant.py cbwbt/randomize.py cbwbt/score.py '
             'cbwbt/evaluate.py cbwbt/sensors.py').split()
    clip=f'examples/{name}.npz'
    paths.extend([f'robots/{name}/robot.json',clip])
    ref=motion.load(root/clip)
    assert len(ref)==501
    parts={k:(root/k).read_bytes() for k in paths}
    assert sum(len(parts[k]) for k in paths[:4])==93788
    parts['model.json']=json.dumps(cfg,separators=(',',':')).encode()
    parts['model.mjb']=model.tobytes()
    blob=b''.join(parts.values())
    ref_height=float(ref.qpos[:,2].min())
    print(name,shape,'height',ref_height,float(ref.qpos[0,2]),'bodies',cfg['bodies'][1],flush=True)
    (target/(name+'.bin')).write_bytes(gzip.compress(blob,mtime=0))
    (target/(name+'.json')).write_text(json.dumps({
        **digest(blob),'items':{k:digest(v) for k,v in parts.items()},'shape':shape,
        'driven':len(plant.DRIVEN),'height':float(ref.qpos[0,2]),'low':ref_height,
        'trunk':m.body(plant.TRUNK).id,'mass':round(m.body_mass.sum(),3),
    }))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('--robot',choices=ROBOTS)
    p.add_argument('--temp',type=Path)
    p.add_argument('--write',action='store_true')
    a=p.parse_args()
    root=a.source.resolve()/'code_cross'
    if mj.__version__!='3.11.0':
        raise ValueError('Expected MuJoCo 3.11.0')
    if a.robot:
        pack(root,a.robot,a.temp)
        return
    validate(root)
    scripts={k:digest((OUT/k).read_bytes())['sha'] for k in ('bridge.py','trace.py')}
    with TemporaryDirectory() as tmp:
        dst=Path(tmp)
        programs={}
        for name in ROBOTS:
            sp.run([sys.executable,'-IB',__file__,a.source,'--robot',name,'--temp',tmp],check=True)
            programs[name]=json.loads((dst/(name+'.json')).read_text())
            filename=name+'.bin'
            raw=(dst/filename).read_bytes()
            if a.write:
                (OUT/filename).write_bytes(raw)
            else:
                assert gzip.decompress(raw)==gzip.decompress((OUT/filename).read_bytes()),name
        record=dict(rev=PIN,programs=programs,wrappers=scripts)
        index='export const assets = '+json.dumps(record,separators=(',',':'))+';\n'
        if a.write:
            (OUT/'assets.js').write_text(index)
        else:
            assert (OUT/'assets.js').read_text()==index


if __name__=='__main__':
    main()
