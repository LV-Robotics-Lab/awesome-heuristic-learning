"""Verify the four frozen EvoCode programs and export their test inputs.

Pass a checkout of zirui/evocode, a directory with the four MNIST archives
and an empty scratch directory. Only reviewed files with exact hashes run.
"""
from __future__ import annotations

import contextlib
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import numpy as np

BASE = Path(__file__).resolve().parents[2] / 'docs/lab/ink396'
PIN = '40d7a94ca043237208373d194be26032eb807c36'
SOURCES = {
    'v1.py': '8b5dd7a38bd87417380b3c5f9ab2c9844785f980369c838b3770fd98485ce1d7',
    'v2.py': '070915cd4bdecfc74c858d8a7c9dadf2ba4a9d67e95d8d36b798b464d6570658',
    'v3.py': '5725c1279141a3c0f715c39a7fcff2fd91aa5d221fc3334fafa2afb63eb9b4ba',
    'solution.py': '112f3597e0725d49f0436adf14fceabc05fecf0950a391d6fd3209638f152439',
}
ARCHIVES = {
    'train-images-idx3-ubyte.gz': '440fcabf73cc546fa21475e81ea370265605f56be210a4024d2ca8f203523609',
    'train-labels-idx1-ubyte.gz': '3552534a0a558bbed6aed32b30c495cca23d567ec52cac8be1a0730e8010255c',
    't10k-images-idx3-ubyte.gz': '8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6',
    't10k-labels-idx1-ubyte.gz': 'f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6',
}


def verified(path, digest):
    data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f'Source mismatch in {path}')
    return data


def prepare(data, scratch):
    # Identical class-stratified draw order to diffusion/prepare.py.
    rng = np.random.default_rng(42)
    for split, prefix in [('dev', 'train'), ('test', 't10k')]:
        def read(kind, offset):
            name = f'{prefix}-{kind}-ubyte.gz'
            raw = gzip.decompress(verified(data / name, ARCHIVES[name]))
            return np.frombuffer(raw, 'u1', offset=offset)
        images = read('images-idx3', 16).reshape(-1, 28, 28)
        labels = read('labels-idx1', 8)
        ids = np.stack([rng.choice(np.flatnonzero(labels == c), 500, replace=False) for c in range(10)])
        np.save(scratch / f'{split}.npy', images[ids])


def run(src, data, scratch):
    frozen = src / 'diffusion'
    scratch.mkdir(parents=True, exist_ok=True)
    BASE.mkdir(parents=True, exist_ok=True)
    code = {name: verified(frozen / name, digest) for name, digest in SOURCES.items()}
    report = verified(frozen / 'results.jsonl', 'e1ca31bb71529be8a21226d5cc374431d418df13ef0f79363a21b42facfd1ae0')
    grader = verified(frozen / 'evaluate.py', '69d082fc272078b784cef34361eaf6ab9d58b043b373d7eba0f93889abbbfa72')
    license_text = verified(src / 'LICENSE', 'fd8c6ff386fb0e30aeedf006c9e58b9fe3111ea864cfe8fc1f09e944c8be135d')
    env = {}
    exec(compile(grader, 'evaluate.py', 'exec'), env)
    prepare(data, scratch)
    manifest = dict(commit=PIN, inputs={}, programs=[], test=None)
    (BASE / 'LICENSE-EvoCode.txt').write_bytes(license_text)
    for split, seed in [('dev', 101), ('test', 202)]:
        # The only stored numerical inputs are the evaluator's Gaussian draws.
        noise = np.random.default_rng(seed).normal(0, 8, (10, 100, 21)).astype('<f8')
        (BASE / f'{split}.bin').write_bytes(noise.tobytes())
        manifest['inputs'][split] = sha256(noise.tobytes()).hexdigest()
        for pos, (name, raw) in enumerate(code.items(), 1):
            if split == 'test' and name != 'solution.py':
                continue
            args = SimpleNamespace(task='diffusion', split=split, solution=frozen/name, grid=None)
            with contextlib.redirect_stdout(io.StringIO()) as out:
                env['evaluate'](args, scratch)
            result = json.loads(out.getvalue())
            key = f'diffusion/{name}'
            saved = next(x for x in map(json.loads, report.splitlines()) if x['split']==split and x['solution']==key)
            for field in ('reward', 'mmd2_by_digit'):
                np.testing.assert_allclose(saved[field], result[field], atol=1e-12, rtol=0)
            print(name, split, result['reward'], flush=True)
            if split == 'dev':
                manifest['programs'].append(dict(path=key, raw=raw.decode('ascii'), reward=saved['reward']))
            else:
                manifest['test'] = saved['reward']
            prog = compile(raw, name, 'exec')
            with (scratch / f'{split}{pos}.bin').open('wb') as f:
                for c, batch in enumerate(noise):
                    for n in batch:
                        state = {'c': c, 'X': n.copy()}
                        shrunk = state['X']
                        exec(prog, state)
                        # State of all 21 noise channels, complex samples, grid and final image.
                        for a in (shrunk, state['q'], state['z'], state['X']):
                            f.write(a.astype('<c16' if np.iscomplexobj(a) else '<f8').tobytes())
    (BASE / 'programs.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+'\n')


if __name__ == '__main__':
    run(*map(Path, sys.argv[1:]))
