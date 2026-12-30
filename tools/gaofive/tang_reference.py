"""Run the 500 first-approach probes against audited upstream Python. No labels in the browser assets."""
import argparse
import hashlib
import json
import math
import random
from pathlib import Path
import runpy
import numpy as np

TANG = '30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee'
PROBE = '6402cba55cbae6da38d64b5d070769702174fd423bf3a4a21d7d628c7a0a77ee'
IMAGES = Path(__file__).resolve().parents[2]/'docs/lab/gaofive'


def verified(path, sha):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError('Unexpected source '+str(path))
    return data.decode('utf-8')


def main():
    p = argparse.ArgumentParser()
    p.add_argument('policy', type=Path)
    p.add_argument('probe', type=Path)
    p.add_argument('results', type=Path)
    p.add_argument('--out', type=Path, default=IMAGES)
    args = p.parse_args()
    verified(args.policy, TANG)
    raw = verified(args.probe, PROBE)
    # Only the pinned synthetic renderer / approach and check functions.
    # The other two policy packages and the multi-process launcher are unused.
    env = dict(np=np, math=math, random=random, PATHS=['tang'],
               cloud_probe=None, state_probe=None,
               tang=type('Policy', (), runpy.run_path(str(args.policy))))
    code = raw[raw.index('TASKS = ('):raw.index('def state_probe')]
    code += raw[raw.index('# Ray intersection'):raw.index('if __name__')]
    exec(compile(code, str(args.probe), 'exec'), env)
    inputs = {key:[] for key in env['TASKS']}
    with args.results.open('w') as out:
        for test in env['cases']():
            row = env['check'](test)
            task = row['task']
            row.update(seed=str(row['seed']), index=len(inputs[task]))
            inputs[task].append([row['seed'],row['origin'],row['shift']])
            print(json.dumps(row, allow_nan=False), file=out)
    args.out.mkdir(parents=True,exist_ok=True)
    (args.out/'pairs.json').write_text(json.dumps(inputs, separators=(',',':'))+'\n')
    rows = list(map(json.loads,args.results.read_text().splitlines()))
    print(len(rows), 'cases',sum(r['tracked'] for r in rows),'tracked')
    for key in inputs:
        group = [r for r in rows if r['task']==key]
        print(key, len(group),sum(r['tracked'] for r in group),sum('error' in r for r in group))
    if len(rows)!=500 or sum(r['tracked'] for r in rows)!=460:
        raise ValueError('Probe counts changed')


if __name__ == '__main__':
    main()
