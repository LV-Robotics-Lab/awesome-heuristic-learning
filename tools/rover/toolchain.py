#!/usr/bin/env python3
"""Rebuild the pinned Go tools in a new directory without changing the site."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess

site = Path(__file__).resolve().parents[2] / 'docs/lab/rover'
pins = json.loads((site / 'pins.json').read_text())
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('destination', type=Path)
dest = parser.parse_args().destination.resolve()
dest.mkdir(parents=True, exist_ok=False)
env = dict(os.environ, GOWORK='off', GOTOOLCHAIN='local', CGO_ENABLED='0',
           GOOS='js', GOARCH='wasm', GOMAXPROCS='1', GOFLAGS='')


def go(*args):
    return subprocess.check_output(['go', *args], cwd=dest, env=env, text=True).strip()


def save(name, data):
    compressed = gzip.compress(data, compresslevel=6, mtime=0)
    # Normalize gzip OS byte across Python versions.
    compressed = compressed[:9] + b'\xff' + compressed[10:]
    path = dest / (name + '.bin')
    path.write_bytes(compressed)
    if [hashlib.sha256(compressed).hexdigest(), len(compressed)] != pins['assets'][name]:
        same = gzip.decompress((site / 'go' / path.name).read_bytes()) == data
        raise SystemExit(f'{name} fingerprint changed. Uncompressed match = {same}')
    print(name, 'verified')


if go('env', 'GOVERSION') != 'go' + pins['go']:
    raise SystemExit('Expected Go ' + pins['go'])
root = Path(go('env', 'GOROOT'))
# This directive sets Go runtime compatibility defaults embedded by the linker.
module = dest / 'go.mod'
module.write_text('module muse-rover-heuristic\n\ngo 1.22\n')
for name in ('compile', 'link'):
    wasm = dest / (name + '.wasm')
    go('build', '-trimpath', '-ldflags=-s -w', '-o', str(wasm), 'cmd/' + name)
    save(name, wasm.read_bytes())
    wasm.unlink()

objects = go('list', '-trimpath', '-deps', '-export', '-f', '{{.ImportPath}} {{.Export}}',
             'container/heap', 'fmt', 'os', 'encoding/json')
index, payload = {}, bytearray()
for line in objects.splitlines():
    name, _, path = line.partition(' ')
    if path:  # unsafe has no archive
        obj = Path(path).read_bytes()
        index[name] = [len(payload), len(obj)]
        payload.extend(obj)
table = json.dumps(index, separators=(',', ':')).encode()
save('stdlib', len(table).to_bytes(4, 'little') + table + payload)
module.unlink()
shutil.copyfile(root / 'lib/wasm/wasm_exec.js', dest / 'wasm_exec.js')
shutil.copyfile(root / 'LICENSE', dest / 'LICENSE')
