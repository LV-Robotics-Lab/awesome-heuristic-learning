"""Package only the initial conditions and the unmodified release for JEPA-2985."""
import argparse
import gzip
import json
from hashlib import sha256
from pathlib import Path
import sys

import mujoco
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'tools'))
from copula.prepare import TASKS, spec, compact, gzip_bytes

OUT = ROOT/'docs/lab/moyi'
PIN = '96ac344547080e2eaefc57a8f58d8e3678247c67'
DIGEST = {
    'results/plan.json': '545d7307fdd8cf9143fa22fc4becad6bc09a0437a59ca5ee78d73900ba4cc8de',
    'sim/env.py': 'cc0a385e63d1e0893d3de362cea71667153ef5785e9644c2545e1f41e6da70d8',
    'sim/eval.py': '57b106411bd564967fec73c8418e695dce4e00e7c6042623121e268766c0d6ef',
    'sim/letters.py': '691b4fbf10f3208398852590bc8aff9b06dc1da3372dbb2dbc605254315b3cf5',
    'sim/policy.py': '85afc78ff02575014bfca85a173c5db108813eddfbd8e0f799638727b9046467',
    'eval/shifted.py': '9e641fb33a0ad2b63bf11504e9ea26dbe73160ed05f230726a8da61b43f025aa',
    'assets/agilex_piper/piper.xml': 'acda99733d0fc09ec8f750cf14dd8e1548414d4e51ec670c8ed88def3b410a97',
}


def pack(source, write):
    def save(name, raw, compressed=False):
        path = OUT/name
        if write:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(gzip_bytes(raw) if compressed else raw)
        data = path.read_bytes()
        assert (gzip.decompress(data) if compressed else data) == raw, name
        return sha256(raw).hexdigest()

    for f, digest in DIGEST.items():
        assert sha256((source/f).read_bytes()).hexdigest() == digest, f
    data = json.loads((source/'results/plan.json').read_bytes())
    assert np.__version__ == data['numpy'] and mujoco.__version__ == data['mujoco']
    sys.path.insert(0, str(source))
    from score import validate
    validate(data)
    seeds = {}
    files = {}
    for key, task in TASKS.items():
        ids = data['seeds'][task]
        assert len(set(ids)) == len(ids) == 300 and max(ids) < 2**53
        base, _ = spec(task, 0)
        rows = []
        for seed in ids:
            scene, draws = spec(task, seed)
            assert scene == base
            rows.append(draws)
        files[key] = save(key+'.bin', compact(dict(task=task, **base, rows=rows)), True)
        seeds[key] = ids
    raw = (source/'sim/policy.py').read_bytes()
    assert len(raw) == 2985
    files['source'] = save('policy.py.txt', raw)
    save('LICENSE.txt', (source/'LICENSE').read_bytes())
    save('PiPER-LICENSE.txt', (source/'assets/agilex_piper/LICENSE').read_bytes())
    save('manifest.js', b'// From tools/moyi/prepare.py\nexport default ' +
         compact(dict(commit=PIN, files=files, seeds=seeds)) + b';\n')
    print('Checked the release, source, 1,500 resets and paired 5 mm shifts.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    pack(args.source.resolve(), args.write)
