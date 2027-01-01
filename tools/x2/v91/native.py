"""Evaluate the pinned X2 code through cbwbt, with portable local linking."""
import argparse
import ctypes as ct
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

for name in ('OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS', 'OMP_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[name] = '1'

import mujoco
import numpy as np

from portable import check_sources


def load_module(root, build, budget):
    """Follow the package's compiler command, without writing its shared-library cache."""
    check_sources(root)
    folder = root / 'controllers/x2'
    spec = importlib.util.spec_from_file_location('x2', folder / 'controller.py')
    x2 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(x2)
    package = Path(mujoco.__file__).resolve().parent
    core = next(package.glob('libmujoco.*'))
    linked = {}

    def compiled(name, palms=0):
        key = name, palms
        if key not in linked:
            src = folder / (name + '.c')
            path = build / (name + str(palms) + '.so')
            arch = '-mcpu=native' if os.uname().machine in ['aarch64', 'arm64'] else '-march=native'
            flags = ['-O3', arch, '-ffast-math', f'-DPALMS={palms}', '-shared', '-fPIC']
            if name == 'estimator' and sys.platform == 'darwin':
                from portable import estimator
                dest = build / 'estimator.c'
                dest.write_text(estimator(src.read_text()))
                src = dest
            if not budget:
                local = build / 'full.c'
                local.write_text('#include <time.h>\n#define clock_gettime(id, t) ((t)->tv_sec = (t)->tv_nsec = 0)\n'
                                 '#include ' + json.dumps(str(src)) + '\n')
                src = local
            subprocess.run([os.getenv('CC_NATIVE', 'cc'), *flags, '-I', package/'include', src,
                            core, '-lm', '-Wl,-rpath,' + str(package), '-o', path], check=True)
            linked[key] = ct.CDLL(str(path))
        return linked[key]

    x2.compiled = compiled
    if not budget:
        from types import SimpleNamespace
        x2.time = SimpleNamespace(thread_time=lambda: 0.)
    return x2


def main():
    p = argparse.ArgumentParser()
    p.add_argument('root', type=Path, help='the upstream code/ directory')
    p.add_argument('--clock', choices=['thread', 'full'], default='thread')
    p.add_argument('--real', action='store_true', help='charge controller computation time as command delay')
    p.add_argument('--out', type=Path, help='local diagnostic state and motor traces')
    p.add_argument('--clips', nargs='+', default=['squat_and_reach', 'dance'])
    p.add_argument('--seeds', nargs='+', type=int, default=[0, 1, 2])
    p.add_argument('--modes', nargs='+', default=['official', 'official_delay'])
    opts = p.parse_args()
    root = opts.root.resolve()
    assert mujoco.__version__ == '3.11.0'
    sys.path.insert(0, str(root))
    from cbwbt import evaluate, motion, plant
    assert evaluate.source_bytes(root / 'controllers/x2') == 91074
    if opts.out:
        opts.out.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory() as tmp:
        controller = load_module(root, Path(tmp), opts.clock == 'thread').Controller(plant.build())
        m = plant.build()
        for clip in opts.clips:
            path = root / 'examples' / (clip + '.npz')
            ref = motion.load(path)
            for seed in opts.seeds:
                for mode in opts.modes:
                    row, log = evaluate.episode(controller, m, ref, path, seed, mode, 50, opts.real, trace=True)
                    row.update(clip=clip, clock=opts.clock, realtime=opts.real, faults=controller.planner.faults,
                               guards=controller.guards, observer_guards=controller.observer_guards)
                    q, v, ctrl, torque = map(np.asarray, zip(*log))
                    row['traceSHA256'] = hashlib.sha256(np.column_stack((q, v, ctrl, torque)).astype('<f8').tobytes()).hexdigest()
                    if opts.out:
                        np.savez(opts.out / f'{clip}-{mode}-{seed}.npz', q=q, v=v, ctrl=ctrl, torque=torque)
                    print(json.dumps(row, default=float, separators=(',', ':'), allow_nan=False), flush=True)


if __name__ == '__main__':
    main()
