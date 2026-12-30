"""Build or check the 3,658-byte controller and 2,500 initial conditions."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

from importlib.metadata import version

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from copula.prepare import TASKS, compact, spec, gzip_bytes

OUT = ROOT / 'docs/lab/piper3658'
PIN = 'ef6c4ae88a89514ee3686ba79dee8634691d3392'
EVIDENCE = 'evidence/holdout-fresh/'
PLAN = 'f9450bd537986df19017b6db12bdbb43e045503fef3aa69692280ace60cd3fe4'
FILE = {
    'LICENSE': '9eaf047f3bc133876694b5be7abcddbb8d365075235c56ce5c5fb3f660cc6ee1',
    'assets/agilex_piper/LICENSE': 'e32d78fd3761052ab0b2bb42fef8a7a9ad3f298d315d305333c349d2aff1f134',
    'sim/policy.py': 'd48df1956c85b2e67059f6a2d30d6761de1eb7ce440c62eef3773f30765366f8',
    'sim/env.py': 'ad1a6060f4bc2ea24db872dc6d1418c675d5f57c2caf3d7bb9cbf734038efc3e',
    'sim/eval.py': '6f3740baf475453aeda51557c1b79384bbcc02a669578e75a2e733d6894c985d',
    'sim/letters.py': '691b4fbf10f3208398852590bc8aff9b06dc1da3372dbb2dbc605254315b3cf5',
    'assets/agilex_piper/piper.xml': 'acda99733d0fc09ec8f750cf14dd8e1548414d4e51ec670c8ed88def3b410a97',
}
# The release uses zero-based rows. The selector counts from one.
EXAMPLES = {'disturb': ['placed', 'active'], 'jepa': ['arrange'], 'marker': ['markers'],
            'pods': ['earbud'], 'cube': ['cube']}


def checked(path, want):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != want:
        raise ValueError(f'Unexpected input {path}')
    return raw


def plan(root):
    row = json.loads(checked(root / EVIDENCE / 'plan.json', PLAN))
    assert row['word'] == 'JEPA'
    for k, sha in {**row['sha256'], **FILE}.items():
        checked(root / k, sha)
    seeds = {key: row['seeds'][task] for key, task in TASKS.items()}
    for arr in seeds.values():
        assert len(arr) == len(set(arr)) == 500 and all(0 < n < 2**53 for n in arr)
    return seeds


def pack(root, write):
    def save(name, raw, zipped=False):
        path = OUT / name
        if write:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(gzip_bytes(raw) if zipped else raw)
        data = path.read_bytes()
        assert (gzip.decompress(data) if zipped else data) == raw, name
        return sha256(raw).hexdigest()

    seeds = plan(root)
    assert version('mujoco') == '4.2.0' and version('numpy') == '2.5.5'
    sys.path.insert(0, str(root))
    files, examples = {}, {}
    for key, task in TASKS.items():
        template, _ = spec(task, 0)
        rows = []
        for seed in seeds[key]:
            fixed, draws = spec(task, seed)
            assert fixed == template
            # This protocol has no added XY shift. Keep the Copula row shape.
            draws[1] = [[0, 0] for _ in draws[1]]
            rows.append(draws)
        files[key] = save(key + '.bin', compact(dict(task=task, **template, rows=rows)), True)
        examples[key] = []
        for name in EXAMPLES[key]:
            ref = json.loads((root / 'evidence/filmed-trials' / (name + '.json')).read_bytes())
            j = ref['row']
            assert ref['task'] == task and ref['seed'] == seeds[key][j]
            examples[key].append(j + 1)

    code = (root / 'sim/policy.py').read_bytes()
    assert len(code) == 3658
    files['source'] = save('policy.py.txt', code)
    files['bridge'] = sha256((OUT / 'bridge.py').read_bytes()).hexdigest()
    save('LICENSE.txt', (root / 'LICENSE').read_bytes())
    save('PiPER-LICENSE.txt', (root / 'assets/agilex_piper/LICENSE').read_bytes())
    save('manifest.js', b'// From tools/piper3658/prepare.py\nexport default ' +
         compact(dict(commit=PIN, files=files, seeds=seeds, examples=examples)) + b';\n')
    print('Verified policy, licenses, 2,500 starts and six demonstration indices.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    pack(args.source.resolve(), args.write)
