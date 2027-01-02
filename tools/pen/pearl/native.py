"""Run the upstream Φ7 score sheet with the unmodified Unitree evaluator."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from runpy import run_path
import sys

import mujoco as mj
import numpy as np


def digest(p):
    return sha256(p.read_bytes()).hexdigest()


def main(root, out):
    public, = (root / 'source').glob('*/unitree')
    records = [json.loads(t) for t in (root / 'records/formal.jsonl').read_text().splitlines()]
    header = records[0]
    assert header['versions'] == [np.__version__, mj.__version__] and sys.version_info[:2] == (3,12)
    assert digest(public / 'eval.py') == header['entry']
    assert digest(public / 'scene.npz') == '04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc'
    assert records[-1]['complete'] and len(records[1:-1]) == 320
    api = run_path(str(public / 'eval.py'))
    assert api['CONTROL_HZ'] == 50 and api['TICKS'] == 3000
    engines = {}
    with np.load(public / 'scene.npz', allow_pickle=False) as z:
        for wide in (True,False):
            blob = z['mjb_thick' if wide else 'mjb'].tobytes()
            m = mj.MjModel.from_binary_path('hand.mjb', {'hand.mjb':blob})
            engines[wide] = (m,mj.MjData(m),(z['static'],z['dynamic'],z['speed'].item()))

    def source(src,arm):
        if arm != 'base':
            return root / 'players' / f'{src}_{arm}.py'
        return public / '365b.py' if src == 'demo' else root / 'source/old/handoff.py'

    def save(path, obj):
        path.write_text(json.dumps(obj, allow_nan=False, separators=(',',':'))+'\n')

    out.mkdir(parents=True,exist_ok=True)
    drops = {}
    schedule = {}
    for r in records[1:-1]:
        seed,src,arm,wide = (r[k] for k in ('seed','src','arm','thick'))
        m,d,f = engines[wide]
        m.dof_frictionloss[:22] = f[0]
        eye = api['drop'](m,d,seed)
        sample = {'seed':seed,'eye':eye,'position':d.qpos[22:].tolist()}
        assert drops.setdefault(seed,sample)==sample
        path = source(src,arm)
        intro, loop = run_path(str(path))['play'](eye)
        commands = np.array(intro+loop,dtype='<f8')
        key=f'{seed}/{src}/{arm}'
        ref=dict(intro=len(intro),loop=len(loop),sha256=sha256(commands.tobytes()).hexdigest())
        assert ref==schedule.setdefault(key,ref)
    save(out/'releases.json',list(drops.values()))
    save(out/'commands.json',schedule)
    passed = defaultdict(int)
    with (out/'native.jsonl').open('w') as log:
        for i,r in enumerate(records[1:-1]):
            seed,src,arm,wide = (r[k] for k in ('seed','src','arm','thick'))
            ok,turns = api['evaluate'](*engines[wide],source(src,arm),seed,None)
            row = dict(**r,nativePass=bool(ok),nativeTurns=float(turns))
            print(json.dumps(row,allow_nan=False),file=log,flush=True)
            passed[f'{src}/{arm}'] += int(ok)
            if (i+1)%20 == 0:
                print(i+1,dict(passed),flush=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('benchmark',type=Path)
    parser.add_argument('out',type=Path)
    options=parser.parse_args()
    main(options.benchmark.resolve(),options.out.resolve())
