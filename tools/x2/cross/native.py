"""Run the six bundled examples with the original CBWBT evaluator."""
import argparse
import ctypes as ct
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from portable import estimator

for k in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS', 'MKL_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
    os.environ[k] = '1'

import mujoco
import numpy as np

PIN = '94e310af0566c157805ee3ba2387d6d2121e8142'
ROBOTS = ['unitree_g1', 'unitree_h1', 't2', 'x2_ultra', 'booster_t1_29dof', 'engineai_pm01']


def validate(root):
    for name,sha in json.loads((HERE/'sources.json').read_text()).items():
        if hashlib.sha256((root/name).read_bytes()).hexdigest() != sha:
            raise ValueError('Unexpected source '+name)


def controller(root, build, full):
    folder = root/'controller'
    spec = importlib.util.spec_from_file_location('cross', folder/'controller.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    package = Path(mujoco.__file__).parent
    core = next(package.glob('libmujoco.*'))
    def compiled(m, u):
        out = build / f'kernel-{m.nv}-{u}.so'
        plan = folder / 'plan.c'
        src = folder / 'estimator.c'
        if full:
            local = build / 'full.c'
            local.write_text('#include <time.h>\n#define clock_gettime(id,t) ((t)->tv_sec = (t)->tv_nsec = 0)\n'
                             '#include "plan.c"\n')
            plan = local
        if sys.platform == 'darwin':
            src = build/'estimator.c'
            src.write_text(estimator((folder/'estimator.c').read_text()))
        cpu = '-mcpu=native' if os.uname().machine in ('arm64','aarch64') else '-march=native'
        subprocess.run([os.getenv('CC_NATIVE','cc'),'-O3',cpu,'-ffast-math',f'-DV={m.nv}',f'-DU={u}',
                        '-shared','-fPIC','-I',package/'include','-I',folder,plan,src,core,'-lm',
                        '-Wl,-rpath,'+str(package),'-o',out],check=True)
        return ct.CDLL(str(out))
    mod.compiled = compiled
    return mod


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--robot',choices=ROBOTS)
    parser.add_argument('--level',type=int,choices=(0,1),default=1)
    parser.add_argument('--seeds',nargs='+',type=int,default=[0,1,2])
    parser.add_argument('--conditions',nargs='+',choices=['official','official_delay','hardware','clean'],
                        default=['official'])
    parser.add_argument('--full',action='store_true')
    parser.add_argument('--log',action='store_true')
    args = parser.parse_args()
    if not args.robot:
        for name in ROBOTS:
            subprocess.run([sys.executable,'-IB',__file__,*sys.argv[1:],'--robot',name],check=True)
        return
    root = args.source.resolve()/'code_cross'
    validate(root)
    assert mujoco.__version__ == '3.11.0'
    sys.path.insert(0,str(root))
    os.environ.update(CBWBT_ROBOT=args.robot,CBWBT_LEVEL=str(args.level))
    from cbwbt import plant,motion,evaluate
    path = root/'examples'/(args.robot+'.npz')
    directory = args.out.resolve()/args.robot
    directory.mkdir(exist_ok=True,parents=True)
    build = directory/('full' if args.full else 'timed')
    build.mkdir(exist_ok=True)
    model = plant.build()
    mod = controller(root,build,args.full)
    tracker = mod.Controller(plant.build())
    for condition in args.conditions:
        for seed in args.seeds:
            info,trace = evaluate.episode(tracker,model,motion.load(path),path,seed,condition,
                                          preview=50,realtime=not args.full,trace=True)
            info.update(robot=args.robot,level=args.level,clip=path.name,full=args.full)
            key = '-'.join((str(args.level),condition,str(seed)))
            if args.log:
                states = {k:np.stack(z) for k,z in zip(('qpos','qvel','ctrl','force'),zip(*trace))}
                np.savez(build/(key+'.npz'),**states)
            print(json.dumps(info,allow_nan=False,default=float,separators=(',',':')),flush=True)


if __name__ == '__main__':
    main()
