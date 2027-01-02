"""Crosscheck WASM trajectories and rerun the same trials with native MuJoCo."""
import argparse
import ast
import json
from pathlib import Path
from types import SimpleNamespace
from zipfile import ZipFile
import numpy as np
from prepare import inputs, sources

parser = argparse.ArgumentParser(description=__doc__)
for key in ('archive', 'scene', 'project', 'report', 'positions'):
    parser.add_argument(key, type=Path)
a = parser.parse_args()
inputs(a.archive, a.scene, a.project.resolve())
from workspace.arena import shaft, world

# Use the pinned script's own functions. The only replacements are its
# module loader and storage, so no program or trajectory files are unpacked.
archive = {}
namespace = dict(np=np, shaft=shaft, save=lambda name, **kw: archive.update({name: kw}),
                 read=archive.__getitem__, importlib=SimpleNamespace(import_module=archive.__getitem__))
with ZipFile(a.archive) as z:
    for path in sources:
        policy = {}
        exec(compile(z.read(path), path, 'exec'), policy)
        archive[path] = SimpleNamespace(play=policy['play'])
    src = 'work/hxfull.py'
    script = ast.parse(z.read(src))
    for fn in script.body:
        if isinstance(fn, ast.FunctionDef) and fn.name in ('winds', 'metrics', 'targets', 'simulate'):
            exec(compile(ast.Module(body=[fn], type_ignores=[]), src, 'exec'), namespace)

checks = []
with world(1, seed=1) as env:
    for r in json.loads(a.report.read_text())['results']:
        i, seed = int(r['base']), r['seed']
        raw = np.fromfile(a.positions / f'{i}-{seed}.bin', '<f8')
        touch, floor, warning = raw[:3].astype(bool)
        q = raw[3:].reshape(-1, 7)
        hit = np.zeros(49, dtype=bool)
        hit[0], hit[1] = floor, touch
        archive['trial'] = dict(seed=seed, q=q, hit=hit, flag=warning)
        test = namespace['metrics']('trial')
        assert test['passed'] == r['passed'] and test.get('horizontal', 0) == r['horizontal']
        numbers = dict(net='net', effective='effective')
        if r['steps'] == 12000:
            numbers.update(tilt95='tilt95', tiltMax='tiltmax', drift95='drift95',
                           moving5='moving5min', moving2='moving2min')
            for key, original in [('endTurns', 'wind'), ('end5', 'min5'), ('radius', 'rmin')]:
                test[key] = min(test[original+'0'], test[original+'1'])
                numbers[key] = key
        error = float(max(abs(r[k]-test[v]) for k,v in numbers.items()))
        assert error < 1e-8
        native = namespace['simulate'](env,seed,'paired',sources[i])
        checks.append(dict(base=bool(i), seed=seed, maxMetricError=error,
            nativePass=bool(native['passed']), nativeHorizontal=bool(native.get('horizontal',0)),
            nativeSeconds=native['seconds'], nativeEffective=native['effective']))
        del archive[f'paired/{seed}']
print(json.dumps(checks, indent=2))
