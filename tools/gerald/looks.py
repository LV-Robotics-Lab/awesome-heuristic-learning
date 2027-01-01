"""Verify Gerald's appearance plans, then run the frozen programs or build starts."""
import argparse
import ast
import csv
import gzip
import json
import math
from pathlib import Path
import platform
import re
import time
import warnings
import zlib
from collections import Counter

import mujoco as mj
import numpy as np

from material import checked, environment, ROOT, sha

REV = 'e713c1adc845c9e34559db93e5a2fa65f9a0c313'
WEB = ROOT / 'docs/lab/gerald'
LOCK = {
    'five/robust.py': '5b50f9c9ed31cd57469b0917585d1b47020424eb964e77ab9e0cab8720db6b41',
    'LICENSE': '777e5d4c88413400b2db65c93036957788a3634156c6ccad9e0d48ce39e5ffea',
    'check.py': 'e6c947cf65eb8f59a7d1d96c5b53ce544d3d348473130ca74c6f78c33635a163',
    'results/looks/all.plan': '091528be9c23e3bd76dd42cae4513772336473447b614cad395edf73c5dc42b4',
    'results/looks/table.plan': 'a8948de4079f5ecd105e685025185d146f5a6a8ef9f1864c38d0ca3d68bc1852',
    'results/looks/table-robust-2880.jsonl': '3c5a31c5bd29cb163076fd57774d2917908bf871721da01bcb4b9f703c2c2a9b',
    'results/looks/table-robust.jsonl': '1a5ec1b4d28d6266236799f313655d87df046c9db4f697cf80d6a24e862acdc4',
    'results/looks/all-robust.jsonl': '744b09f99a9319ac69e184201ae648ab0c612e7e7ef2e7633c33a5789b966471',
}
SPECS = {
    'masked': (2880, 'ce2e8cc9e4225e60e306e78bd40282f64a3b69e908156361d2a971b1c5a38443',
               6606, 'f155632aa4f43c2181fee4213a69c68dba07e3df0ae23f5318dffd86c299276b'),
    'adapt': (2974, LOCK['five/robust.py'],
              6696, '2afb726a2643de1ffdde8bcc6a31c73bfa657a5f4c541147dfd93ae4088ea45b'),
}


def load_programs(root):
    assert checked(root/'LICENSE', LOCK['LICENSE']) == (WEB/'LICENSE-Gerald.txt').read_bytes()
    programs = {}
    for name, (size, tag, length, digest) in SPECS.items():
        raw = checked(WEB/'masked.bin' if name == 'masked' else root/'five/robust.py', tag)
        literal = ast.parse(raw).body[1].value.args[0].args[0].func.value
        dec = zlib.decompressobj(-15)
        code = dec.decompress(literal.value.encode('latin1'), length + 1)
        if not (len(raw) == size and len(code) == length and dec.eof and
                not dec.unused_data and not dec.unconsumed_tail and sha(code) == digest):
            raise ValueError(f'Unexpected compressed policy {name}')
        scope = {'__name__': 'program'}
        exec(compile(code, '/program.py', 'exec'), scope)
        programs[name] = scope
    return programs


def load_archive(root):
    base = 'results/looks/'
    def read(name):
        return checked(root/base/name, LOCK[base + name])
    plans, report = {}, {}
    for name in ('table', 'all'):
        plans[name] = rows = json.loads(read(name+'.plan'))['rows']
        assert len(rows) == 1000 and set(Counter(x['task'] for x, _ in rows).values()) == {200}
        for rev in (['adapt', 'masked'] if name == 'table' else ['adapt']):
            source = name + '-robust' + ('-2880' if rev == 'masked' else '') + '.jsonl'
            data = [json.loads(line) for line in read(source).splitlines()]
            # These lines are in completion order. Preserve Python's full integer seeds.
            by_key = {(r['task'], r['seed']): (i, r) for i, r in enumerate(data)}
            assert len(by_key) == len(data) == len(rows)
            for i, (row, w) in enumerate(rows):
                idx, rec = by_key.pop((row['task'], row['seed']))
                assert rec['w'] == w and w['angle'] == math.pi and w['extra'] == 0
                report[name, i, rev] = (idx, rec)
            assert not by_key
    return plans, report


def make_paint(root):
    # Compile the pinned paint function alone. No checkout, process pool or CLI.
    tree = ast.parse(checked(root/'check.py', LOCK['check.py']))
    tree.body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'paint']
    assert len(tree.body) == 1
    env = dict(re=re, CACHE={})
    exec(compile(tree, 'check.py', 'exec'), env)
    return env['paint']


def appearance(w, surface):
    if surface == 'stock':
        return {}
    if surface == 'table':
        return {'t': w['t']}
    if surface == 'other':
        return {k: w[k] for k in ['arm', 'm', 'q']}
    if surface == 'all':
        return {k: w[k] for k in ['t', 'arm', 'm', 'q']}
    raise ValueError(surface)


def tasks(selection):
    # First two layouts are the only joint-appearance rejections in the release.
    if selection == 'yellow':
        for i in (299, 570):
            for surface in ('all', 'other', 'table', 'stock'):
                yield 'all', i, 'adapt', surface
        return
    if selection in ('smoke', 'paired'):
        yield 'all', 299, 'adapt', 'all'
        yield 'all', 570, 'adapt', 'all'
        for i in ([0, 2, 4, 7, 3] if selection == 'smoke' else [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]):
            for rev in ('masked', 'adapt'):
                yield 'table', i, rev, 'table'
        if selection == 'paired':
            for i in (299, 570):
                for surface in ('other', 'table', 'stock'):
                    yield 'all', i, 'adapt', surface
            for i in (0, 1, 2, 7, 8):
                yield 'all', i, 'adapt', 'all'
            for i in (0, 2, 4, 7, 3):
                for rev in ('masked', 'adapt'):
                    yield 'table', i, rev, 'stock'
        return
    if selection != 'full':
        raise ValueError(selection)
    for i in range(1000):
        yield 'table', i, 'masked', 'table'
        yield 'table', i, 'adapt', 'table'
        yield 'all', i, 'adapt', 'all'


def report_csv(dest, report):
    with (dest/'published.csv').open('w') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(['layout','task','seed','revision','line_1based','table_rgb',
                         'arm_rgb','wall_rgb','light_factor','passed','logged_steps','error'])
        for (plan, i, rev), (idx, rec) in sorted(report.items()):
            w = rec['w']
            fmt = lambda k: ' '.join(map(str, w.get(k, [])))
            writer.writerow([f'{plan}-{i}',rec['task'],str(rec['seed']),rev,idx + 1,fmt('t'),
                             fmt('arm'),fmt('q'),w.get('m',1),int(rec['ok']),rec['steps'],rec['err']])
    for plan, rev in [('table','masked'), ('table','adapt'), ('all','adapt')]:
        rows = [r for (p,i,k),(_,r) in report.items() if (p,k)==(plan,rev)]
        hits = Counter(x['task'] for x in rows if x['ok'])
        print(plan, rev, sum(hits.values()), '/', len(rows), dict(hits))


class Samples:
    def __init__(self, record):
        self.steps = 0
        self.cameras = []
        self.frames = []
        self.actions = [] if record else None

    def __call__(self, m, d):
        self.steps += 1
        if self.actions is not None:
            self.actions.append(d.ctrl.copy())

    def on_frame(self, camera, frame):
        self.cameras.append([camera, self.steps])
        self.frames.append(frame.copy())


def masks(program, samples):
    """Run the original image function again on a copy of each native frame."""
    result = []
    for (cam, at), image in zip(samples.cameras, samples.frames, strict=True):
        fg, codes, *_ = program['ea'](image.copy())
        view = program['fa'] if cam == 0 else (program['Y'] > -59.5) | (abs(program['X']) < 70)
        packed = np.packbits(np.asarray([fg, *codes]), axis=0, bitorder='little')[0]
        result.append([at, cam, int(fg.sum()), *(int((m & view).sum()) for m in codes[:4]), sha(packed)])
    return result


def trial(scene, program, case, row, paint, out, detail):
    key = case['id']
    paint(case['look'])
    scene.ANGLE, scene.EXTRA = math.pi, 0
    sample = Samples(detail)
    err, fault = '', 0
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', RuntimeWarning)
        try:
            result = scene.run(row, program['policy'], sample)
            ok = bool(result['success'])
            err = result.get('error', '')
        except (ValueError, IndexError, TypeError) as error:
            ok = False
            err = repr(error)[:140]
            tb = error.__traceback__
            while tb:
                if tb.tb_frame.f_code.co_filename == '/program.py':
                    fault = tb.tb_lineno
                tb = tb.tb_next
    stats = dict(case=case, ok=ok, steps=sample.steps, err=err, fault=fault, cameras=sample.cameras)
    if detail:
        for name, values, fmt in [('images',sample.frames,'u1'),('commands',sample.actions,'<f8')]:
            data = np.asarray(values, dtype=fmt).tobytes()
            stats[name] = sha(data)
            (out/f'{key}.{name}.gz').write_bytes(gzip.compress(data, compresslevel=1, mtime=0))
        if case['revision'] == 'adapt':
            stats['masks'] = masks(program, sample)
    return stats


def run(scene, args, plans, report, programs):
    paint = make_paint(args.source)
    work = args.out
    jobs = []
    for name, i, rev, surface in tasks(args.suite):
        record = report.get((name, i, rev)) if name == surface else None
        row, w = plans[name][i]
        key = f'{name}-{i}-{rev}-{surface}'
        jobs.append(dict(id=key, layout=f'{name}-{i}', revision=rev, surface=surface, task=row['task'],
                         seed=str(row['seed']), look=appearance(w, surface),
                         published=record[1]['ok'] if record else None,
                         recorded=record[1]['steps'] if record else None))
    meta = dict(rev=REV, suite=args.suite, native=[platform.python_version(), np.__version__,
                mj.__version__,platform.system(),platform.machine()], detail=args.detail, jobs=jobs)
    logs = work/'plan.json'
    if logs.exists() and json.loads(logs.read_bytes()) != meta:
        raise ValueError('Use a new directory for a different protocol')
    logs.write_text(json.dumps(meta, indent=2)+'\n')
    start = time.monotonic()
    for j, item in enumerate(jobs,1):
        if (work/'pause').exists():
            return
        key = item['id']
        name, i = item['layout'].split('-')
        file = work/f'{key}.native.json'
        if file.exists() and json.loads(file.read_bytes())['case'] == item:
            continue
        out = trial(scene, programs[item['revision']], item, plans[name][int(i)][0], paint, work, args.detail)
        tmp = file.with_suffix('.tmp')
        tmp.write_text(json.dumps(out, indent=2)+'\n')
        tmp.replace(file)
        print(f'{j}/{len(jobs)}', key, item['task'], item['published'], out['ok'], out['steps'],
              out['err'], f'{time.monotonic()-start:.1f}s', flush=True)


def build_starts(args, plans, scene):
    from pack import ORDER, SKIP, Visuals, placement, encode, save

    paint = make_paint(args.source)
    scene.ANGLE, scene.EXTRA = math.pi, 0
    out = args.out
    out.joinpath('adapt.bin').write_bytes(checked(args.source/'five/robust.py', LOCK['five/robust.py']))
    painted = json.loads((WEB/'paint.js').read_text().split('export const painted=')[1].split(';')[0])
    membership = {k: ''.join(str(ORDER.index(r['task'])) for r, _ in rows) for k, rows in plans.items()}
    starts = {k: {} for k in plans}
    mesh = Visuals()
    for task in ORDER:
        row, w = next(rr for rr in plans['all'] if rr[0]['task'] == task)
        paint(w)
        e = scene.Scene(row)
        tinted = mesh.capture(e.m, e.d)['shapes']
        paint({})
        e = scene.Scene(row)
        default = mesh.capture(e.m, e.d)['shapes']
        assert len(default) == len(tinted)
        seen = Counter()
        for normal, changed in zip(default, tinted):
            channel = ('arm' if normal['i'] in painted[task] else
                       'q' if normal['name'].startswith('wall_') else
                       't' if normal['name'] == 'table' else None)
            if channel:
                seen[channel] += 1
                assert {**normal, 'color': changed['color']} == changed
                assert np.array_equal(changed['color'], np.float32([*w[channel], 1])), (changed, w)
            else:
                assert normal == changed, (normal, changed)
        assert seen == Counter(arm=len(painted[task]), q=3, t=1)
        ref = scene._MODEL_CACHE[task]
        bodies = [i for i in range(1, ref.nbody) if not ref.body(i).name.startswith(('L_', 'R_'))
                  and ref.body_mass[i]]
        fixture = {'marker_insertion': 'cup', 'airpods_insertion': 'case'}.get(task)
        dims = dict(skip=SKIP[task], objects=bodies, fixture=ref.body(fixture).id if fixture else None,
                    home=e.d.qpos[:16].tolist(), ctrl=e.d.ctrl.tolist(),
                    mocap=e.d.mocap_pos.flatten().tolist(), mocap_q=e.d.mocap_quat.flatten().tolist())
        for name, rows in plans.items():
            for i, (r, draw) in enumerate(rows):
                if r['task'] != task:
                    continue
                values = placement(scene.Scene(r), ref, dims)
                if fixture == 'case':
                    values.append(scene.mate_side(r))
                if len(values) == 3:
                    values.append(None)
                assert len(values) == 4
                starts[name][str(i)] = [*values, appearance(draw, name)]
        print(task, dict(seen), flush=True)
    assert all(len(v) == 1000 for v in starts.values())
    spec = save(out/'looks.bin', encode(starts))
    with (out/'looks.js').open('w') as f:
        f.write('// Appearance draws from Gerald’s two fixed challenges. Initial states only.\n')
        for key, data in [('lookPlans', membership), ('lookStarts', spec), ('appearanceRev', REV)]:
            f.write('export const '+key+'='+encode(data).decode()+';\n')



def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('brian', type=Path)
    p.add_argument('source', type=Path)
    p.add_argument('out', type=Path)
    p.add_argument('action', choices=('archive','pack','native'))
    p.add_argument('--suite', default='smoke', choices=('paired','yellow','smoke','full'))
    p.add_argument('--detail', action='store_true')
    args = p.parse_args()
    assert mj.__version__ == '4.2.0' and np.__version__ == '2.6.0'
    args.out.mkdir(exist_ok=True, parents=True)
    plans, report = load_archive(args.source)
    if args.action == 'archive':
        report_csv(args.out, report)
        return
    programs = load_programs(args.source)
    with environment(args.brian, args.source) as scene:
        if args.action == 'pack':
            build_starts(args, plans, scene)
        else:
            run(scene, args, plans, report, programs)


if __name__ == '__main__':
    main()
