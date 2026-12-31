"""Package the pinned simulation subtree and the pure Python part of PyYAML."""
from __future__ import annotations

import argparse
import gzip
import hashlib
import importlib.metadata
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / 'docs/lab/so101'
REV = 'f6b09f1932af9f056fcb77642997f609bcb102b6'
REPO = 'https://github.com/XuyangZz/heuristic-learning-swap-stack-so101'
SIM = '__init__ rehearse world swap slots stack rings'.split()
AGENT = ('__init__ arm_cal camera_cal checks config drag kinematics motion rings safety '
         'seek skills slot_eye slots stack swap table vision wrist').split()
FILES = [f'sim/{name}.py' for name in SIM] + [f'gso101/{name}.py' for name in AGENT] + [
    'sim/assets/so101.xml', 'tests/data/sim_table.json', 'config/rig.yaml',
    'config/tasks/slot_swap.yaml', 'config/tasks/ring_stack.yaml',
]
NOTICES = ['LICENSE', 'NOTICE', 'sim/assets/LICENSE', 'sim/assets/NOTICE', 'sim/assets/UPSTREAM_README.md']


def sha(b):
    return hashlib.sha256(b).hexdigest()


def pack(b):
    return gzip.compress(b, compresslevel=9, mtime=0)


def js(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('upstream', type=Path)
    parser.add_argument('--write', action='store_true', help='regenerate after checking the original SHA-256 manifest')
    a = parser.parse_args()

    def put(rel, buf):
        path = TARGET / rel
        if a.write:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(buf)
        else:
            assert path.read_bytes() == buf, rel

    names = FILES + sorted(str(p.relative_to(a.upstream)) for p in (a.upstream/'sim/assets/meshes').glob('*.stl'))
    assert len(names) == len(FILES) + 13
    original = {n: (a.upstream/n).read_bytes() for n in names + NOTICES}
    assert {n: sha(b) for n, b in original.items()} == json.loads((HERE/'upstream.json').read_text())
    for name in NOTICES:
        put(name, original[name])
    source = {n: original[n].decode() for n in FILES}
    yaml = importlib.metadata.distribution('PyYAML')
    assert yaml.version == '6.0.5'
    for p in sorted(yaml.files, key=str):
        if str(p).startswith('yaml/') and p.suffix == '.py':
            source[str(p)] = p.locate().read_bytes().decode()
        if str(p).endswith('licenses/LICENSE'):
            put('PyYAML-LICENSE.txt', p.locate().read_bytes())
    assert 'yaml/__init__.py' in source
    meshes = b''.join(original[n] for n in names if n.endswith('.stl'))
    meta = {'repo': REPO, 'commit': REV,
            'meshes': {n: len(original[n]) for n in names if n.endswith('.stl')}}
    for key, blob in [('program', js(source)), ('meshes', meshes)]:
        put(key + '.bin', pack(blob))
        meta[key + 'Sha'] = sha(blob)
    put('release.js', b'export const release = ' + js(meta) + b';\n')
    print(REV, len(FILES), 'files + 13 STL, raw mesh bytes', len(meshes))


if __name__ == '__main__':
    main()
