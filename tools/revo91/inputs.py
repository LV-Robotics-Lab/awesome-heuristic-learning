"""Pinned zirui/evocode playback inputs and independent reference starts."""
from pathlib import Path
import hashlib

import mujoco as mj
import numpy as np

REVISION = '40d7a94ca043237208373d194be26032eb807c36'
ART = Path(__file__).resolve().parents[2] / 'docs/lab/ball'
NAMES = ('nominal', *(str(i) for i in range(1, 11)), 'low', 'static')


def digest_files(root):
    files = sorted(root.joinpath('assets').rglob('*'))
    files = [path for path in files if path.is_file() and not path.name.startswith('.')]
    files += [root / name for name in ('LICENSE', 'revo3_ball_scene.xml', 'lab.py',
                                        'controller.py', 'low_amplitude.py', 'results.txt', 'uv.lock', 'pyproject.toml')]
    h = hashlib.sha256()
    for path in files:
        h.update(path.relative_to(root).as_posix().encode() + b'\0' + hashlib.sha256(path.read_bytes()).digest())
    return len(files), h.hexdigest()


def inputs(root):
    if (mj.__version__, np.__version__) != ('4.2.0', '2.6.0'):
        raise RuntimeError('Use the upstream MuJoCo 4.2.0 and NumPy 2.6.0 pins')
    if digest_files(root) != (156, '694122f71765ac32e038c73c49f9fd292b2db4d6d0202c91b38c39eb02ba0056'):
        raise RuntimeError('Unexpected revo3/ inputs. Expected zirui/evocode@' + REVISION)
    offsets = np.random.default_rng(7).uniform(-.003, .003, (10, 3))
    return dict(zip(NAMES, [[0., 0., 0.], *offsets.tolist(), [0., 0., 0.], [0., 0., 0.]], strict=True))
