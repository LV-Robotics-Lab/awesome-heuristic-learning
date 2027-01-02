"""Bundle only upstream program inputs and independent release draws."""
from hashlib import sha256
import argparse
import json
from pathlib import Path
import shutil

import numpy as np
import mujoco

COMMIT = 'e1103cdbca2a054931ccd6a3604e9e424e7bfb2c'
ORIGIN = 'https://github.com/chenyiyiagnes-bit/PEARL/blob/' + COMMIT + '/02-benchmarks/phi7-dexterous-hand/'


def perturbations(seed):
    rng = np.random.default_rng(seed)
    rng.random(5)  # initial xyz, yaw, pitch in drop()

    def wobble(limit):
        q, rot = np.empty(4), np.empty(9)
        vec = rng.normal(size=3)
        mujoco.mju_axisAngle2Quat(q, vec / np.linalg.norm(vec), rng.uniform(-limit, limit))
        mujoco.mju_quat2Mat(rot, q)
        return rot.reshape(3, 3)

    shift = rng.uniform(-.008, .008, 3)
    bias = wobble(.05)
    offset = shift + rng.uniform(-.002, .002, 3)
    rotation = wobble(.015) @ bias
    return dict(offset=offset.tolist(), rotation=rotation.reshape(-1).tolist())


def pack(root, out, dest):
    dest.mkdir(exist_ok=True, parents=True)
    public, = (root / 'source').glob('*/unitree')
    upstream = [root / 'policy.py', public / '365b.py', public / 'eval.py']
    names = ['demo', 'self']
    for name in names:
        for mode in ['phi', 'box', 'ordinary', 'withdraw']:
            upstream += [root / 'players' / f'{name}_{mode}.{ext}' for ext in ['json', 'py']]
    upstream += [root / 'source' / 'old' / ('handoff.' + ext) for ext in ['json', 'py']]
    files = {}
    for f in upstream:
        b = f.read_bytes()
        path = f.name + ('.txt' if f.suffix == '.py' else '')
        (dest / path).write_bytes(b)
        files[f.name] = dict(path=path, sha256=sha256(b).hexdigest(), size=len(b),
                             upstream=f.relative_to(root).as_posix())
    releases = json.loads((out / 'releases.json').read_text())
    assert len(releases) == 16
    # The browser reconstructs eye from the simulated pose, never from scored results.
    drops = [dict(seed=r['seed'], q=r['position'], **perturbations(r['seed'])) for r in releases]
    data = dict(origin=ORIGIN, files=files, drops=drops)
    (dest / 'inputs.json').write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n')
    license_file=next(p/'LICENSE' for p in (root,*root.parents) if (p/'LICENSE').is_file())
    shutil.copy(license_file, dest / 'LICENSE.txt')


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root', type=Path)
    p.add_argument('reference', type=Path)
    p.add_argument('destination', type=Path)
    opts = p.parse_args()
    pack(opts.root, opts.reference, opts.destination)
