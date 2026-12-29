"""Run each released policy on every observation produced by the web solver."""
import argparse
import csv
import hashlib
from importlib.metadata import version
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from envpool.mujoco.gym import heuristic

from scenes import MODELS

HERE = Path(__file__).resolve().parent


def check(scene, expected):
    name = MODELS[scene][0]
    policy = getattr(heuristic, name)()
    with TemporaryDirectory() as tmp:
        path = Path(tmp)/'states.bin'
        raw = subprocess.check_output(['node', HERE/'actions.mjs', scene, path])
        data = json.loads(raw)
        n, m = data['obs'], data['actions']
        rows = np.memmap(path, dtype='<f8', mode='r').reshape(-1, n+m)
        lengths = []
        assert len(data['results']) == 256
        for i, (seed, score, steps, outcome) in enumerate(data['results']):
            assert seed == 60_040_000+i
            assert (score, steps, outcome) == expected[policy.task, seed], (name, seed, score)
            lengths.append(steps)
        assert len(rows) == sum(lengths)
        lengths = np.array(lengths)
        offsets = lengths.cumsum()-lengths
        exact = 0
        largest = 0.
        checked = 0
        for step in range(lengths.max()):
            indices = offsets[lengths > step]+step
            sample = rows[indices]
            action = policy(np.ascontiguousarray(sample[:, :n]), step)
            assert action.shape == (len(indices), m)
            delta = np.abs(action-sample[:, n:])
            if not np.isfinite(delta).all():
                raise ValueError((scene,step))
            largest = max(largest, float(delta.max()))
            exact += int((delta == 0).sum())
            checked += action.size
        assert checked == len(rows)*m
        report = dict(observation=n, motors=m, steps=len(rows), commands=checked,
                      exact=exact, max_abs=largest)
        del rows
    print(name,report,flush=True)
    assert largest < 1e-10, (scene,largest)
    return report


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('bnn',type=Path)
    p.add_argument('--only',nargs='+',choices=MODELS)
    p.add_argument('--write',action='store_true')
    args = p.parse_args()
    assert version('envpool')=='1.4.0' and np.__version__=='2.2.6'
    assert hashlib.sha256(Path(heuristic.__file__).read_bytes()).hexdigest()=='bb5142081a8d59d766355d36c07f97336d39e6b452b141e9fa7f43c8ea235f03'
    archive = args.bnn/'results/mujoco-episodes.csv'
    assert hashlib.sha256(archive.read_bytes()).hexdigest()=='ed6767bd36ad9f7327c46ee596be247c338cb412312f8d1b9b8b3bb6fa3c0ed1'
    with archive.open() as f:
        expected = {(r['task'],int(r['seed'])):(float(r['score']),int(r['steps']),r['outcome'])
                    for r in csv.DictReader(f)}
    results = {scene: check(scene,expected) for scene in args.only or MODELS}
    if args.write:
        assert results.keys()==MODELS.keys()
        (HERE/'actions.json').write_text(json.dumps(results,indent=2)+'\n')
