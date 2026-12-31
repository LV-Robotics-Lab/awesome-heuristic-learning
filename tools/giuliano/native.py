"""Run the unmodified upstream trial, including its camera, paddle and judge.

The comparison uses upstream evidence only *after* each simulation. Optional
binary dumps are transient testing aids, never deployed with the playground.
"""
import argparse
from collections import Counter
import io
import json
from pathlib import Path
import platform
import sys

import cv2
import mujoco as mj
import numba
import numpy as np

from prepare import compact, require, sha, TASKS, verify, REVISION

PROOFS = (
    'ffc48fa2ba571330aaf81398203e96b57c665aa0f4707751e796070e3b54bc59',
    '4a2bebc51f123633868b730564b05f88bfecd3ce08a617e669d43f06c3a42c3e',
    '1d137ff8bfb5c411632c05bb79b79ea479e21e04f8212f5cc96d1e7497544fd9',
    '960e7666d3b085f76205477962aba5325b72124601c99acfe5641f7fb78b41c4',
    'ced608766cc0432ad9ee7fa744de74e19f43d43e523041b8e9f06e2e11f54620',
)


def compare_trace(source, ref, local):
    i = TASKS.index(ref['task'])
    base = source/'media/full'/f'{i+1:02}-{ref["task"]}'
    raw = base.with_suffix('.json').read_bytes()
    require(sha(raw) == PROOFS[i], 'media metadata')
    proof = json.loads(raw)
    require(proof['reference'] == proof['replay'] == ref, 'first shifted record')
    archive = base.with_suffix('.npz')
    require(sha(archive.read_bytes()) == proof['trace_sha256'], 'media trace')
    out = {}
    with np.load(archive, allow_pickle=False) as orig:
        require(sha(orig['commands'].astype('<f8').tobytes()) == ref['robot_sha256'], 'command hash')
        require([sha(x) for x in orig['rgb']] == [r['sha256'] for r in ref['observations']], 'RGB')
        for key in ('rgb', 'commands', 'q', 'contact', 'forces'):
            a, b = orig[key], local[key]
            if a.shape != b.shape:
                out[key] = {'shapes': [a.shape, b.shape]}
            elif key == 'rgb':
                out[key] = {'pixels_changed': [int((x != y).any(2).sum()) for x, y in zip(a,b)]}
            elif key == 'contact':
                out[key] = {'changed_flags': int((a != b).sum())}
            else:
                delta = np.abs(a - b)
                out[key] = {'max_abs': float(delta.max()), 'changed': int(np.count_nonzero(delta))}
    return out


def run(source, dest, indices, dumps, films):
    groups = verify(source)
    sys.path.insert(0, str(source))
    from trial import trial
    require(mj.__version__ == '3.3.7', 'Python MuJoCo 3.3.7')
    dest.mkdir(exist_ok=True, parents=True)
    counts = Counter()
    results = []
    with (dest/'native.jsonl').open('w') as rows:
        for layout in indices:
            for (task, wide), group in groups.items():
                ref = group[layout]
                movie = films and wide and layout == 0
                stream = io.BytesIO() if movie or dumps else None
                actual = trial(task, bool(wide), ref['seed'], save_trace=stream)
                a, b = actual['initial'], ref['initial']
                require(a.keys() == b.keys() and actual['side'] == ref['side'], 'different objects')
                initial = max(float(np.max(np.abs(np.subtract(a[k], b[k])))) for k in a)
                require(initial < 1e-14, 'start mismatch')
                notes = {
                    'task': task, 'shift': wide, 'layout': layout, 'seed': str(ref['seed']),
                    'start_max_abs': initial, 'ticks': actual['ticks'], 'passed': actual['passed'], 'errors': actual['failures'],
                    'matches': {k: actual[k] == ref[k] for k in
                                ('passed', 'ticks', 'observations', 'commands_sha256', 'robot_sha256')},
                }
                counts['tested'] += 1
                counts['passed'] += actual['passed']
                counts['frame_count'] += len(actual['observations'])
                counts['matching_frames'] += sum(a == b for a, b in
                    zip(actual['observations'], ref['observations']))
                for k, v in notes['matches'].items():
                    counts['matching_' + k] += v
                if stream:
                    stream.seek(0)
                    with np.load(stream, allow_pickle=False) as local:
                        if movie:
                            notes['vs_film_trace'] = compare_trace(source, ref, local)
                        if dumps:
                            # Fixed little-endian comparison streams, consumed by browser.mjs.
                            for key in ('q', 'commands', 'contact', 'forces'):
                                ext = '<i4' if key == 'contact' else '<f8'
                                local[key].astype(ext).tofile(dest/(str(ref['seed'])+'.'+key))
                actual['seed'] = str(actual['seed'])
                rows.write(compact(dict(layout=layout, result=actual))+'\n')
                rows.flush()
                print(task, wide, layout, actual['ticks'], actual['passed'],
                      'publication SHA', notes['matches']['robot_sha256'], flush=True)
                results.append(notes)
    info = dict(revision=REVISION, python=platform.python_version(), system=platform.system(),
                arch=platform.machine(), mujoco=mj.__version__, numpy=np.__version__,
                opencv=cv2.__version__, numba=numba.__version__, totals=counts, cases=results)
    print(json.dumps(counts))
    (dest/'native-check.json').write_text(json.dumps(info, indent=2, allow_nan=False)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--layouts', default='0', help='Comma-separated indices, 0..499, or all')
    parser.add_argument('--dumps', action='store_true', help='Save test-only local comparison streams')
    parser.add_argument('--films', action='store_true', help='Compare first shifts to .npz proof files')
    args = parser.parse_args()
    indices = range(500) if args.layouts == 'all' else [int(x) for x in args.layouts.split(',')]
    require(not args.dumps or len(indices) <= 10, 'Only save detailed dumps for a small panel')
    require(len(indices) == len(set(indices)) and min(indices) >= 0 and max(indices) < 500, 'layout')
    run(args.source.resolve(), args.output.resolve(), indices, args.dumps, args.films)
