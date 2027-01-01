"""Pinned checkout for Po's JEPA controller and its own evaluator."""
import hashlib
import json
import os
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SITE = ROOT/'docs/lab/pochen-jepa'
COMMIT = 'dd550e4c0ac5128033f4c585c84a1679c9c413e8'
ORDER = ['jepa', 'cube_turn', 'marker_insertion', 'airpods_insertion', 'jepa_perturbation']
SPLITS = ('standard', 'perturbed', 'dev')
PIN = json.loads((HERE/'pin.json').read_text())
RUST = ['--edition=2021', '--crate-name', 'jepa_policy', '--crate-type', 'cdylib',
        '-Copt-level=3', '-Clto=yes', '-Ccodegen-units=1', '-Cstrip=symbols']


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inputs(checkout):
    root = Path(checkout).resolve()
    for file, digest in PIN.items():
        data = (root/file).read_bytes()
        if sha(data) != digest:
            raise ValueError(f'{file} differs from pochenai/jepa at {COMMIT}')
    trials = {}
    for split in SPLITS:
        rows = (root/'benchmark/trials'/f'{split}.jsonl').read_text().splitlines()
        report = json.loads((root/'reports'/f'{split}.json').read_text())
        for field, value in report['sha256']['code'].items():
            if field != 'libjepa_policy.so':
                assert PIN[field] == value
        for field, value in report['sha256']['inputs'].items():
            assert PIN['benchmark/trials/'+field] == value
        episodes = report['episodes']
        assert len(episodes) == len(rows) == 1000
        for i, (line, result) in enumerate(zip(rows, episodes, strict=True)):
            row = json.loads(line)
            assert all(row[k] == result[k] for k in ('task', 'seed', 'regime'))
            trials[f'{split}-{i}'] = (row, result)
        for task in ORDER:
            part = [e for e in episodes if e['task'] == task]
            assert len(part) == 200
            assert sum(e['success'] for e in part) == report['tasks'][task]['successes']
    return trials


def environment(checkout):
    root = Path(checkout).resolve()
    os.environ.setdefault('MUJOCO_GL', 'glfw' if sys.platform == 'darwin' else 'egl')
    sys.path.insert(0, str(root))
    from benchmark import scene, rust_bridge
    if Path(scene.__file__).resolve() != root/'benchmark/scene.py' or scene.mj.__version__ != '4.2.0':
        raise ValueError('Expected the pinned benchmark and MuJoCo 4.2.0')
    return scene, rust_bridge


def selection(trials, keys):
    return list(dict.fromkeys(key for arg in keys for key in trials
                             if arg == 'all' or key == arg or key.startswith(arg+'-')))


def read_rows(file):
    return {v['case']:v for line in Path(file).read_text().splitlines()
            if line.strip() and (v := json.loads(line))}
