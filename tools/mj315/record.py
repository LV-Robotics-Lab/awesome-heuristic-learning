"""Save native substeps for a solver diagnostic. Do not serve these files."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from runpy import run_path
import sys

import mujoco
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent/'pen'))
from grips import ADJUSTED, PROGRAM, EVAL, SCENE

CASES = [('standard', 845230), ('standard', 845239), ('standard', 1845776),
         ('wide', 845275), ('adjusted', 845275), ('adjusted', 845306)]


def capture(root, dst):
    for file, expected in [('365b.py', PROGRAM), ('365b-thick.py', ADJUSTED),
                           ('eval.py', EVAL), ('scene.npz', SCENE)]:
        if sha256((root/file).read_bytes()).hexdigest() != expected:
            raise ValueError('Check input ' + file)
    evaluate = run_path(str(root/'eval.py'))['evaluate']
    dst.mkdir(parents=True, exist_ok=True)
    manifest = []
    native_step = mujoco.mj_step
    with np.load(root/'scene.npz', allow_pickle=False) as scene:
        params = (scene['static'], scene['dynamic'], scene['speed'].item())
        for grip, seed in CASES:
            buf = scene['mjb' if grip == 'standard' else 'mjb_thick'].tobytes()
            m = mujoco.MjModel.from_binary_path('pen.mjb', {'pen.mjb': buf})
            d = mujoco.MjData(m)
            player = root/('365b-thick.py' if grip == 'adjusted' else '365b.py')
            recording = np.empty((12000, 129), dtype='<f8')
            i = 0

            def observe(model, data):
                nonlocal i
                native_step(model, data)
                recording[i] = np.concatenate((model.dof_frictionloss[:22], data.ctrl[::2],
                                               data.qpos, data.qvel, data.qacc))
                i += 1

            mujoco.mj_step = observe
            try:
                passed, turns = evaluate(m, d, params, player, seed, None)
            finally:
                mujoco.mj_step = native_step
            assert i == 12000 and np.isfinite(recording).all()
            file = f'{grip}-{seed}.bin'
            recording.tofile(dst/file)
            manifest.append(dict(grip=grip, seed=seed, file=file, sha=sha256(recording.tobytes()).hexdigest(),
                                 passed=bool(passed), turns=f'{turns:.2f}'))
            print(grip, seed, passed, round(turns, 2), flush=True)
    (dst/'cases.json').write_text(json.dumps(manifest, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('unitree', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    assert mujoco.__version__ == '3.15.0' and np.__version__ == '2.2.6'
    capture(args.unitree.resolve(), args.output)
