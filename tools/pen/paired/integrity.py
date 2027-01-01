"""Verify staged source and release data without importing a controller."""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess

from pins import ROOT, PINS, verify, version
from draws import build

p = ArgumentParser(description=__doc__)
p.add_argument('source', type=Path, help='folder containing unitree, conan and noesis')
p.add_argument('scratch', type=Path)
p.add_argument('--assets', type=Path, default=ROOT.parents[2] / 'docs/lab/pen/paired')
p.add_argument('--prepare', type=Path, default=ROOT.parent / 'prepare.py')
p.add_argument('--rebuilt-vm', type=Path, help='compare a local compiler build as well')
args = p.parse_args()
assets = args.assets
scratch = args.scratch
scratch.mkdir(parents=True, exist_ok=True)
for name in PINS:
    verify(name, args.source / name)
manifest = json.loads((assets / 'inputs.js').read_text().split('export const inputs=')[1].strip(';\n'))
for name in manifest['conan']:
    original = args.source / 'conan' / name
    data = (assets / 'seven' / (name+'.txt')).read_bytes()
    assert original.read_bytes() == data
    compile(data, name, 'exec')
for name in manifest['rust']:
    upstream = args.source / 'noesis/examples' / name
    assert upstream.read_bytes() == (assets / (name+'.txt')).read_bytes()
assert (assets / 'LICENSE-noesis').read_bytes() == (args.source / 'noesis/LICENSE-MIT').read_bytes()
assert (assets / 'seven/LICENSE').read_bytes() == (args.source / 'conan/LICENSE').read_bytes()
seed = json.loads((ROOT / 'frontier.json').read_text())['seed']
build(assets, scratch, args.prepare, seed)
for name in ('draws.bin', 'inputs.js'):
    assert (scratch / name).read_bytes() == (assets / name).read_bytes()
vm = json.loads((assets / 'vm.js').read_text().split('export const vm=')[1].strip(';\n'))
blob = gzip.decompress((assets / 'vm.bin').read_bytes())
assert len(blob) == vm['size'] and sha256(blob).hexdigest() == vm['sha256']
if args.rebuilt_vm:
    assert blob == (args.rebuilt_vm / 'vm.wasm').read_bytes()
    assert (assets / 'vm.js').read_bytes() == (args.rebuilt_vm / 'vm.js').read_bytes()
assert b'/Users/' not in blob
for source in [*assets.glob('*.js'), *ROOT.glob('*.mjs')]:
    subprocess.run(['node', '--check', str(source)], check=True)
for source in [*ROOT.glob('*.py'), assets / 'bridge.py.txt']:
    compile(source.read_bytes(), str(source), 'exec')
table = assets / 'bench.json'
if table.exists():
    assert sha256(table.read_bytes()).hexdigest() in (assets / 'table.js').read_text()
    rows = json.loads(table.read_text())
    assert len(rows) == 128 + 1152 + 1
    for r in rows.values():
        for variants in r.values():
            assert len(variants) == 3 and all(row is None or
                len(row) == 4 and all(x is None or isinstance(x, (int, float)) for x in row)
                for row in variants)
print(json.dumps(dict(system=version(), boundary=seed, pinned={k:len(v) for k,v in PINS.items()},
                      wasm=vm['sha256'], rebuilt=args.rebuilt_vm is not None, manifest=manifest), indent=2))
