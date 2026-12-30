"""Compile only the fixed workcell text, placement draws and disturbance settings."""
import argparse
from hashlib import sha256
from pathlib import Path
import gzip
import io
import json
import math
import re
import sys
import zipfile

import mujoco
import numpy as np

EARLIER_MISS = 4872946492012544  # Negative control in the release README
PIN = '220c9d79ebeed0d71e7586128f36a83a58465a45'
KIT = '709632d8616f5d57ab1773722c8d255eb3bffc0d060f799ed3fa556b52a8f637'
OUT = Path(__file__).resolve().parents[2] / 'docs/lab/copula'
POLICIES = {'fixed': ('eval/baseline/policy.py', 5099),
            'measured': ('eval/measured/policy.py', 5071), 'center': ('sim/policy.py', 5081)}
TASKS = {'cube': 'rubiks_turn', 'jepa': 'jepa_arrange', 'disturb': 'jepa_perturb',
         'marker': 'marker_insert', 'pods': 'airpods_insert'}
FILES = {
    'eval/plan.json': 'e7aa44836d76cf620775d9df31d6018fe6ce93c082e3460dbaa8513edfe31d08',
    'eval/shifted/plan.json': '7c5781769563b8c8c5abb49d126b30a5a2258a694ca4c1628c423a84b54db058',
    'eval/fixed_seeds.json': '865b26f7cbe94bb859ed0721d27fbc2367cd0db319690aa5ec7c0dfd0fda3838',
    'eval/fixed_stand.json': '8b52b28da9ab47e05bf1bdd13a10eaa06e9310fff2f738d5cd2d34a46c66a442',
    'eval/baseline/policy.py': 'c6951e0fb33648f6b18f12278d1be23014792b2ec2dfeae36fc3762d78837625',
    'eval/measured/policy.py': '46adf66751f3536dd1f47dd9558f36e63da6eca6441cae033add6bdc4312a392',
    'experiments/letters/public/piper.bin.gz': 'a0b9ef9b2fc354743618b012729c937bf474d4287054adde8e805e96c9571cbf',
    'experiments/letters/src/policy.js': '36598c98a1f4a924ef7bd2144d216dee63f4b7584c57301f1444e20096e5baf6',
    'experiments/letters/src/airpods.js': 'f64967dab4dc19673f6ded0eaa8dc496347cd8f05378278628f4c225fd6135c6',
    'experiments/letters/src/earpiece.js': '9a1ce49dfd3408fb81917e4e8f2d0ae697daad080e5e3678d8068dd368939dc4',
    'experiments/letters/src/shapes.js': '2677f8f2c7437710e446a666987b58048c1ef5bbf96f42b913b1b3defa8559c8',
    'experiments/letters/src/outlines.json': '1026ab793d9b5b97b55f24b3a820f9efb2f9ba28b2e127e9af90f4da5f49fd08',
    'experiments/letters/src/view.js': '0a0aac12c0bb13f02325c8c81ce8e4647fabb90ba6ba83a7a5773f62fdf06445',
    'LICENSE': '2bce494ced4bcc505b9c367ca8c15185bd4d4a5ce8cf9be53dd1ac369ab24a67',
    'assets/agilex_piper/LICENSE': 'e32d78fd3761052ab0b2bb42fef8a7a9ad3f298d315d305333c349d2aff1f134',
}
BODY = re.compile(r'(<body name="(item\d+|case)" pos=")([^ ]+) ([^ ]+) ([^"]+)(" euler="0 0 )([^"]+)(">)')


def digest(data):
    return sha256(data).hexdigest()


def plans(root):
    assert (mujoco.__version__, np.__version__) == ('4.2.0', '2.5.5')
    for file, want in FILES.items():
        assert digest((root/file).read_bytes()) == want, file
    plans = []
    for file in ('eval/plan.json', 'eval/shifted/plan.json'):
        obj = json.loads((root/file).read_bytes())
        for path, want in obj['sha256'].items():
            assert digest((root/path).read_bytes()) == want, path
        plans.append(obj['seeds'])
    dev = json.loads((root/'eval/fixed_seeds.json').read_bytes())
    assert dev == [r['seed'] for r in json.loads((root/'eval/fixed_stand.json').read_bytes())]
    seeds = {}
    for key, task in TASKS.items():
        rows = plans[0][task] + plans[1][task] + (dev if key == 'cube' else [])
        assert len(set(rows)) == len(rows) == (1200 if key == 'cube' else 1000)
        assert all(0 < k < 2**53 for k in rows)
        if key == 'pods':
            assert EARLIER_MISS not in rows
            rows.append(EARLIER_MISS)
        seeds[key] = rows
    sys.path.insert(0, str(root))
    return seeds


def shift_draws(seed, n):
    # eval/shifted.py uses a distinct generator for XY shifts, in millimetres.
    rng = np.random.default_rng([seed, 0x53484946])
    for _ in range(n):
        theta = rng.uniform(-math.pi, math.pi)
        yield (5 * np.array([np.cos(theta), np.sin(theta)])).tolist()


def kick_draws(seed, n):
    # sim/eval.py chooses an approach phase, not an absolute push time.
    rng = np.random.default_rng(seed + 107)
    placed = int(rng.integers(2))
    approach = int(rng.integers(placed, n))
    target = int(rng.integers(approach)) if placed else approach
    delay = int(rng.integers(80, 240))
    return [placed, approach, target, delay,
            rng.uniform(-.012, .012), (-1 if placed else 1) * rng.uniform(.183, .199)]


def spec(task, seed):
    from sim import env
    xml, bases, goals = env.scene(task, seed)
    xyz = []
    def substitute(m):
        opening, name, x, y, z, euler, a, closing = m.groups()
        i = len(xyz)
        assert name == ('case' if i == len(goals) else f'item{i}')
        xyz.append([float(x), float(y), float(a)])
        return f'{opening}@{i}x @{i}y {z}{euler}@{i}a{closing}'
    template = BODY.sub(substitute, xml)
    assert len(xyz) == len(goals) + (task == 'airpods_insert')
    # All earbud target coordinates equal the randomly positioned case datum.
    if task == 'airpods_insert':
        assert goals == [[*xyz[-1][:2], .035, xyz[-1][2]]]
        goals = [[0, 0, .035, 0]]
    draws = [xyz, list(shift_draws(seed, len(goals)))]
    if task == 'jepa_perturb':
        draws.append(kick_draws(seed, len(goals)))
    return dict(xml=template, bases=bases, goals=goals), draws


def compact(obj):
    return json.dumps(obj, separators=(',', ':'), allow_nan=False).encode()


def gzip_bytes(data):
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode='wb', filename='', mtime=0, compresslevel=6) as f:
        f.write(data)
    return buf.getvalue()


def visuals(root, save):
    """Keep the authors' rendering geometry separate from dynamics."""
    path = root/'experiments/letters/src'
    for name in ('shapes.js', 'airpods.js', 'earpiece.js'):
        s = (path/name).read_text().replace("from 'three'", "from '../vendor/three.module.min.js'")
        s = re.sub(r"from 'three/addons/\w+/", "from './", s)
        save(name, ("// Copula Lab, MIT. Local Three.js imports. See LICENSE.txt.\n" + s).encode())
    src = (path/'view.js').read_text()
    parts = src[src.index('function tube('):src.index('// Link coordinates')]
    parts += src[src.index('function marker('):src.index('function table(')]
    parts = parts.replace('function marker(', 'export function marker(')
    parts = parts.replace('function cube(', 'export function cube(').replace('function cup(', 'export function cup(')
    header = ("// Copula Lab, MIT. Object visuals from experiments/letters/src/view.js.\n"
              "import * as T from '../vendor/three.module.min.js'\n"
              "import {mat,mesh,box,paint,contactShadow} from './shapes.js'\n"
              "const {PI}=Math, ink=0x202c40,blue=0x376bf1\n")
    save('objects.js', (header + parts.rstrip() + '\n').encode())
    outlines = json.loads((path/'outlines.json').read_text())
    from sim.letters import COLORS
    drawing = dict(colors=COLORS[:4], outlines={k: outlines[k] for k in 'JEPA'})
    save('letters.js', b'// Copula Lab, MIT. JEPA outlines in millimetres.\nexport default ' + compact(drawing) + b';\n')


def export(root, seeds, write):
    # Three.js r180 addons are versioned here, with local imports.
    if not write:
        for name, checksum in {
            'MarchingCubes.js': 'e545341a7d0cc9863837c7570f78867de54b3f546021eb417d998239d53fa655',
            'RoundedBoxGeometry.js': 'dbc8ce53318b45622687eea69a6a22c8736f425a9985c2fe3fb9c3b3be0631b9'
        }.items():
            assert digest((OUT/name).read_bytes()) == checksum, name
    def save(name, raw, zipped=False):
        path = OUT/name
        if write:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(gzip_bytes(raw) if zipped else raw)
        else:
            old = path.read_bytes()
            assert (gzip.decompress(old) if zipped else old) == raw, name
        print(name, path.stat().st_size, flush=True)
        return digest(raw)

    visuals(root, save)
    files = {}
    for key, task in TASKS.items():
        base, _ = spec(task, 0)
        rows = []
        for seed in seeds[key]:
            scene, draws = spec(task, seed)
            assert scene == base, (key, seed)
            rows.append(draws)
        payload = compact(dict(task=task, **base, rows=rows))
        files[key] = save(key+'.bin', payload, True)
    programs = {}
    for key, (path, size) in POLICIES.items():
        src = (root/path).read_bytes()
        assert len(src) == size
        programs[key] = dict(path=path, size=size, digest=save(key+'.txt', src))
    files['piper'] = save('piper.bin', (root/'experiments/letters/public/piper.bin.gz').read_bytes())
    save('LICENSE.txt', (root/'LICENSE').read_bytes())
    save('PiPER-LICENSE.txt', (root/'assets/agilex_piper/LICENSE').read_bytes())
    tag = b'// Generated from Copula Lab release inputs by tools/copula/prepare.py\nexport default '
    save('manifest.js', tag + compact(dict(commit=PIN, files=files, programs=programs)) + b';\n')
    save('seeds.js', tag + compact(seeds) + b';\n')


def records(root, seeds, kit, output):
    """Read JSON only. No release kit source is installed or executed."""
    assert digest(kit.read_bytes()) == KIT
    values = []
    with zipfile.ZipFile(kit) as z:
        for group, path in [('standard', 'eval/plan.json'), ('shifted', 'eval/shifted/plan.json')]:
            folder = f'verification/full-cube/centered/records/{group}/'
            assert json.loads(z.read(folder+'plan.json')) == json.loads((root/path).read_bytes())
            for key, name in TASKS.items():
                selected = json.loads(z.read(folder+name+'.json'))
                shifted = group == 'shifted'
                assert [r['seed'] for r in selected] == seeds[key][500*shifted:500*(shifted+1)]
                for r in selected:
                    if shifted:
                        offset = r.pop('offset_mm')
                        assert list(shift_draws(r['seed'], len(offset))) == offset
                        assert r.pop('task') == name
                    values.append(dict(task=key, revision='center', shifted=shifted, result=r))
    for r in json.loads((root/'eval/fixed_stand.json').read_bytes()):
        assert next(shift_draws(r['seed'], 1)) == r['xy_mm']
        for j, revision in enumerate(POLICIES, 1):
            reason = r['v'+str(j)]
            result = {'seed': r['seed'], 'passed': reason == 'pass'}
            if not result['passed']:
                result['reason'] = reason
            values.append(dict(task='cube', revision=revision, shifted=True, result=result))
    assert len(values) == 5600
    output.write_bytes(compact(values)+b'\n')
    print('Public test and development references', len(values))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--kit', type=Path)
    parser.add_argument('--records', type=Path)
    args = parser.parse_args()
    root = args.checkout.resolve()
    seeds = plans(root)
    if args.kit and args.records:
        records(root, seeds, args.kit, args.records)
    else:
        export(root, seeds, args.write)
