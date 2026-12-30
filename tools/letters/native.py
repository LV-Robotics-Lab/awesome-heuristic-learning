"""Measure Ken Wu's frozen policy in Foreloop's simulator without loading the network."""
import argparse
import ast
import csv
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace
import sys

import numpy as np
from PIL import Image

from build import checked


def functions(file, env, names):
    """Use the released definitions. Avoid importing PyTorch or entering either CLI."""
    parsed = ast.parse(file.read_bytes())
    defs = [x for x in parsed.body if isinstance(x, (ast.FunctionDef, ast.ClassDef)) and x.name in names]
    if len(defs) != len(names):
        raise ValueError(file)
    exec(compile(ast.Module(defs, type_ignores=[]), str(file), 'exec'), env)


def setup(source, release, gl410=False):
    checked(source, 'foreloop')
    checked(release, 'release')
    sys.path.insert(0, str(source))
    from simulation.env import Env
    from simulation import optics
    if gl410:
        create = optics.gl.create_standalone_context

        def context(require=430, **kwargs):
            assert require == 430
            return create(require=410, **kwargs)

        optics.gl.create_standalone_context = context
        for field in ['VTX', 'SHADE', 'CAST']:
            shader = getattr(optics, field)
            assert shader.startswith('#version 430')
            setattr(optics, field, shader.replace('#version 430', '#version 410'))
    env = {'np': np, 'Image': Image, 'hashlib': hashlib, 'file': str(release / 'policy.py')}
    mod = SimpleNamespace()
    exec(compile((release / 'policy.py').read_bytes(), env['file'], 'exec'), vars(mod))
    env['mod'] = mod
    functions(source / 'policy/loader.py', env, ['resize', 'check'])
    functions(source / 'simulation/rollout.py', env, ['rollout'])
    functions(release / 'evaluate.py', env, ['Code'])
    return Env('prism'), env['rollout'], env['Code']()


fields = ['seed', 'mode', 'steps', 'strict', 'precise', 'valid', 'done', 'floor', 'arms', 'limit',
          'blocks', 'blockedA', 'revoked', 'renew', 'task_success', 'task_precise']
fields.extend(k + '_' + v for k in 'JEPA' for v in ('mm', 'deg', 'pick', 'last', 'attempt'))


def trial(runner, seed, mode, output):
    env, rollout, code = runner
    assert code.n % 50 == 0
    first = code.n
    frames, previous, chunks, stages = [], [], [], []

    def call(rgb, last):
        frames.append(rgb[0])
        previous.append(last.copy())
        chunk = code(rgb, last)
        chunks.append(chunk)
        stages.append([*code.p.k, *code.p.j])
        return chunk

    row = rollout(env, call, seed, mode, None, SimpleNamespace(trace=False, video=False))
    assert code.n == first + 50 and len(frames) == 50 and env.r.t == 800
    rec = env.r.archive()
    assert np.array_equal(np.array(previous)[1:], rec['cmd'][15:-1:16].reshape(-1, 14))
    assert np.array_equal(np.array(chunks).reshape(800, 2, 7), rec['cmd'])
    if output:
        output.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(output / f'{mode}-{seed}.npz', head=frames, previous=previous, phases=stages,
                            commands=rec['cmd'], applied=rec['applied'], q=rec['q'], raw=rec['raw'])
    report = {k: row[k] for k in fields}
    report['events'] = [[x['t'], x['event'], x['valid']] for x in json.loads(row['events'])]
    return report


def author_rows(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != '5c64502a9619161267188553b2fb08d167f39dc33cd1a31823d429c67686043b':
        raise ValueError('Unexpected reference results')
    rows = {}
    for r in csv.DictReader(path.open()):
        k = (int(r['seed']), r['mode'])
        assert k not in rows
        rows[k] = {f: int(r[f]) for f in ['strict', 'precise', 'valid', 'renew']}
    assert len(rows) == 800 and sum(r['precise'] for r in rows.values()) == 785
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('source', type=Path)
    ap.add_argument('release', type=Path)
    ap.add_argument('--gl410', action='store_true', help='macOS GL context and GLSL version directive only')
    ap.add_argument('--traces', type=Path, help='local test files, never used by the demo')
    ap.add_argument('--seeds', type=int, nargs='+', default=[3640001, 3640007])
    ap.add_argument('--modes', nargs='+')
    ap.add_argument('--all', action='store_true')
    args = ap.parse_args()
    rows = author_rows(args.release / 'results/code_800.csv')
    runner = setup(args.source.resolve(), args.release.resolve(), args.gl410)
    with runner[0]:
        for (seed, mode), ref in rows.items():
            if not args.all and (seed not in args.seeds or (args.modes and mode not in args.modes)):
                continue
            row = trial(runner, seed, mode, args.traces)
            print(json.dumps(dict(row, release=ref), separators=(',', ':'), default=lambda a: a.item()), flush=True)


if __name__ == '__main__':
    main()
