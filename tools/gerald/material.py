"""Validate two reviewed policy literals, frozen plans and Brian's scene builder."""
import ast
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zlib
from contextlib import contextmanager

GERALD = '4da5b97aa21bb40cde0b867089b57970fafcbe5c'
BRIAN = 'b1e4271737ced929d0bee74a064f362596ab4372'
SPECS = {
    'small': (1827, 'ca5ff64d1abee98a46ec3494770679274a78690bc546c7743df724a222765e29',
              3711, 'd03ae027d15048d476ade06b8504de695555524c4c428ad58389e6e899a071e7'),
    'robust': (2862, '1de2167cac72ecf3bd4d90009ce6eaccdeeb5fd2b9387720eed71248c8182d23',
               6571, '57fd5857e4c7402a7b3e6f4e1a61e76ae6b2ef0c1963bf070f0ee131ff92c79c')
}
ROOT = Path(__file__).resolve().parents[2]
CASES = {
    'cube_turn': [1, 674, 'wide-3', 'plus-5'],
    'jepa': [4, 9, 'wide-0', 'plus-0'],
    'jepa_perturbation': [12, 14, 'wide-7', 'plus-1'],
    'marker_insertion': [2, 757, 'wide-1', 'plus-2'],
    'airpods_insertion': [0, 2377, 'wide-2', 'plus-11']
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checked(path, digest):
    b = path.read_bytes()
    if sha(b) != digest:
        raise ValueError(f'Unexpected bytes at {path}')
    return b


def unpack(root, revision):
    n, tag, m, code_hash = SPECS[revision]
    raw = checked(root/'five'/f'{revision}.py', tag)
    # Neither execute nor import the Latin-1 self-extracting wrapper.
    literal = ast.parse(raw).body[1].value.args[0].args[0].func.value
    payload = literal.value.encode('latin1')
    decoder = zlib.decompressobj(-15)
    code = decoder.decompress(payload, m + 1)
    if (not decoder.eof or decoder.unconsumed_tail or decoder.unused_data or
            len(raw) != n or len(code) != m or sha(code) != code_hash):
        raise ValueError('Unexpected raw DEFLATE payload')
    return raw, code


def split(layout):
    parts = str(layout).split('-')
    return (parts[0], int(parts[1])) if len(parts) == 2 else ('orig', int(parts[0]))


def cases(root):
    path = root/'results/five'
    seals = json.loads(checked(path/'seal.json', '1b49e4c29973d52e869b04744b40cecad10e2edaa741d36289ca516558813eb2'))
    plans = {key: json.loads(checked(path/f'{key}.plan', s)) for key, s in seals.items()}
    for task, ids in CASES.items():
        for layout in ids:
            key, ix = split(layout)
            row = plans[key]['rows'][ix]
            if row['task'] != task:
                raise ValueError(f'Wrong task at {layout}')
            yield layout, row, plans[key]['range']


@contextmanager
def environment(brian, root):
    """Work on a temporary subset of the upstream files, leaving both checkouts untouched."""
    freeze = json.loads(checked(root/'results/five/freeze.json',
                                '0fd29aeb6d6db00929dfb104913b95ab6308a700ce3cb395c943f9d53a36afd6'))
    patch = checked(root/'patches/brian-wider-range.patch',
                    '52467d84ac5e38e0d45bd245c19dd907dd63ddb23fd312cc1e05ae3ba9f7a48f')
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp)/'benchmark'
        dest.mkdir()
        (dest/'__init__.py').write_text('')
        for file in ('rig.py', 'glyphs.py', 'scene.py'):
            (dest/file).write_bytes(checked(brian/'benchmark'/file, freeze['files'][file]))
        assets = brian/'benchmark/assets'
        manifest = ''.join(p.relative_to(assets).as_posix()+':'+sha(p.read_bytes())+'\n'
                           for p in sorted(assets.rglob('*')) if p.is_file() and not p.name.startswith('.'))
        if sha(manifest.encode()) != 'e57598a855e5f874479e44ada35c33886cb02de674466be423211da8eeb361df':
            raise ValueError('Unexpected PiPER assets')
        shutil.copytree(assets, dest/'assets')
        subprocess.run(['git', 'apply', '--unidiff-zero', '-'], input=patch, cwd=tmp, check=True)
        sys.path.insert(0, tmp)
        try:
            from benchmark import scene
            if Path(scene.__file__).resolve() != (dest/'scene.py').resolve():
                raise RuntimeError('An unrelated benchmark module is already loaded')
            yield scene
        finally:
            sys.path.remove(tmp)
