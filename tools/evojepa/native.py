"""Run zirui's two original policies against the 399c409 letter evaluator."""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import sys
from types import ModuleType

for name in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','VECLIB_MAXIMUM_THREADS','BLIS_NUM_THREADS'):
    os.environ[name]='1'
import numpy as np
import mujoco

LAB=Path(__file__).resolve().parents[2]/'docs/lab/evojepa'
POLICIES={
    'v1.py':'64bd958607f42331fd3ad4c36df907c072716500bf3d595a5451af16fc3d570d',
    'solution.py':'d81d177ff7cefd8b7aa3451efdd8059f61709e8ed7ea9ae96a7f0a162ca0423e'
}
PINS={
    'scene.py':'e4a1e0b7a4cfdbf27228cafa80d900b96d292f301a39808f720be96b105b2fc7',
    'assets/robot.xml':'ed7a3274a79410e39fcdbcbce33a4ca41a779750afa822835bc88d096c667a65',
    'targets/eye.py':'200dcbb8570934de62e11dcb86b2bda81929154f175dfb9166455f87189ad408',
    'targets/letters.py':'0199b87868c678dd937bab04e8e77cc413635c88398fee7981d944fe4debd723',
    'targets/results/draw/seeds.csv':'740a82230a86169bfc9ce1e5da83224c0fdc3c6182e34822f59b612f8e736043'
}
CASES={'plain':[0,1],'push':[0,1,145],'late':[0,1]}
# Fixed reset vector from solve_jepa/eval.py. Both arms receive the same home.
INITIAL=[1.555056565796904,-0.5483589961409749,0.9602420644019425,0.,
         1.158913258533929,0.01573976099799257,-.037,-.037]*2


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(name,file,digest,adapt=None):
    raw=file.read_bytes()
    if sha(raw)!=digest:
        raise ValueError(f'Bad digest for {file.name}')
    source=raw.decode()
    mod=ModuleType(name)
    mod.__file__=str(file)
    sys.modules[name]=mod
    exec(compile(adapt(source) if adapt else source,str(file),'exec'),vars(mod))
    return mod


def prepare(robot):
    for path,digest in PINS.items():
        if sha((robot/path).read_bytes())!=digest:
            raise ValueError(path)
    # Reproduce solve_jepa/prepare.py's import and controller injection.
    def adapt_camera(source):
        return source.replace('from brain import *',
            'from math import atan, cos, degrees, pi; from numpy import array as A')

    def adapt_judge(source):
        return source.replace('import brain as vision','').replace(
            'mode,frames=None','mode,ctrl,frames=None').replace('    ctrl=vision.Policy()\n','').replace(
            '        for sub,cmd in enumerate(controls):', '''        controls = np.asarray(controls, dtype=float)
        if controls.shape != (5, 16) or not np.isfinite(controls).all():
            raise ValueError('Expected finite (5, 16) controls')
        for sub,cmd in enumerate(controls):''')
    scene=load('scene',robot/'scene.py',PINS['scene.py'])
    eye=load('eye',robot/'targets/eye.py',PINS['targets/eye.py'],adapt_camera)
    letters=load('letters',robot/'targets/letters.py',PINS['targets/letters.py'],adapt_judge)
    with (robot/'targets/results/draw/seeds.csv').open() as f:
        rows=list(csv.DictReader(f))
    seeds={key:[int(row['seed']) for row in rows if row['task']==key] for key in CASES}
    assert all(len(values)==1000 for values in seeds.values())
    return scene,eye,letters,seeds


def run(robot,out):
    out.mkdir(parents=True,exist_ok=True)
    scene,eye,letters,seeds=prepare(robot)
    assert mujoco.__version__=='4.2.0'
    model=scene.make()
    camera=eye.Camera(model)
    blocked=seeds['push'][440]
    assert blocked==139884901990091
    try:
        letters.schedule(blocked,letters.generate(blocked))
    except RuntimeError as err:
        assert str(err)==f'No safe push for seed {blocked}'
    else:
        raise AssertionError('Expected the published infeasible setup')
    monitor=sys.monitoring
    tool=monitor.PROFILER_ID
    monitor.use_tool_id(tool,'evocode verification')
    report={'blocked':{'task':'push','index':440,'seed':blocked},
            'python':sys.version.split()[0],'mujoco':mujoco.__version__,'numpy':np.__version__,'runs':[]}
    try:
        for revision,file in [('v2','solution.py'),('v1','v1.py')]:
            policy=load('evocode_'+revision,LAB/file,POLICIES[file])
            def returned(code,offset,value):
                commands.append(value.copy())
            def pose(code,offset,value):
                xy,angle,height=value
                poses.append([float(xy.real),float(xy.imag),float(angle),float(height)])
            def read(cycle,frame,ctrl):
                images.append(frame.copy())
                reads.append(cycle)
            monitor.register_callback(tool,monitor.events.PY_RETURN,returned)
            monitor.register_callback(tool,monitor.events.PY_YIELD,pose)
            monitor.set_local_events(tool,policy.Policy.command.__code__,monitor.events.PY_RETURN)
            monitor.set_local_events(tool,policy.observe.__code__,monitor.events.PY_YIELD)
            for mode,starts in CASES.items():
                for index in starts:
                    seed=seeds[mode][index]
                    key=f'{revision}-{seed}'
                    images=[];reads=[];commands=[];poses=[]
                    ctrl=policy.Policy()
                    ctrl.previous=np.array(INITIAL)
                    row=letters.run(model,camera,seed,mode,ctrl,observer=read)
                    verdict=dict(zip(letters.HEADER,row,strict=True))
                    assert reads==[51,207 if revision=='v2' else 201]
                    assert len(commands)==370 and len(poses)==4
                    np.savez_compressed(out/(key+'.npz'),commands=np.asarray(commands),
                                        images=np.asarray(images),poses=np.asarray(poses))
                    info={'revision':revision,'task':mode,'index':index,'seed':seed,'reads':reads,
                          'images':[sha(a.tobytes()) for a in images],'native':verdict}
                    print(key,mode,index,verdict['ok'],verdict['target'],verdict['xy_mm'],flush=True)
                    report['runs'].append(info)
            monitor.set_local_events(tool,policy.Policy.command.__code__,0)
            monitor.set_local_events(tool,policy.observe.__code__,0)
    finally:
        camera.r.close()
        monitor.free_tool_id(tool)
    (out/'native.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('robot',type=Path)
    parser.add_argument('out',type=Path)
    args=parser.parse_args()
    run(args.robot.resolve(),args.out)
