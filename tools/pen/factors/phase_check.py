"""Select precomputed 16 mm Dex5-S outcomes by the exact 48-command cycle.

Python 3.10+, standard library. Read-only. No integration or upstream code execution.
python phase_check.py --repo /path/to/awesome-heuristic-learning --table selection
python phase_check.py --repo /path/to/awesome-heuristic-learning --table missing
The mixed 'missing' list groups unmeasured (seed,tick) pairs; it has no scores.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import math
import re
import struct
import sys
from collections import Counter, defaultdict
from pathlib import Path

# Palm pose from body 1 of the fixed 16 mm MJB at reset. See check_hades.py.
POS = (0., 0., 0.0945541113615036)
PALM = (0., -0.9848077537110311, -0.17364817370370636,
        0.9999999999999998, 0., 0., 0., -0.17364817370370636, 0.9848077537110311)
CENTER = (-0.10, 0., 0.50)  # midpoint of the published position bounds, metres
RELEASES = {'selection': range(845230, 845358), 'validation': range(1845230, 1846254)}
ACTIVE = ('blind', 'height', 'direction_zero', 'original', 'center_blind', 'direction_center')
MODES = (*ACTIVE, 'fixed13', 'fixed36')
REFS = ('blind', 'height', 'original')
PAIRS = [('blind', 'height'), ('blind', 'direction_zero'), ('height', 'original'),
         ('direction_zero', 'original'), ('center_blind', 'height'),
         ('center_blind', 'direction_center'), ('direction_center', 'original'),
         ('fixed13', 'original'), ('blind', 'original'), ('fixed36', 'height')]
MJB = 'c8e7f83c2552225a2f46370e9b04e6d736e67bd8f725d709502a6dcf58fbcc7b'
RELEASE_HASH = '666cea5e80b1107a8561dd6b03ef6aaa44f2e71dd8949de053ddd23443a2e8bd'


def require(ok, key):
    if not ok:
        raise ValueError(key)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def parse_data(js, key):
    return json.loads(re.search(r'^export const ' + re.escape(key) + r' = (.+);$', js, re.M)[1])


def local(v):
    return tuple(sum(v[j] * PALM[3*j + i] for j in range(3)) for i in range(3))


def position(xyz, bias):
    v = local([x - p for x, p in zip(xyz, POS)])
    return tuple(0.25 * math.tanh(4 * (x + b)) for x, b in zip(v, bias))


# Fixed once, no camera noise, no observed seed or fitted coefficient.
CENTER_E2 = position(CENTER, (0.,) * 3)[2]


def observe(drop):
    q, off, r = (drop[k] for k in ('q', 'offset', 'rotation'))
    w, x, y, z = q[3:]
    axis = local([1 - 2*(y*y + z*z), 2*(x*y + w*z), 2*(x*z - w*y)])
    direction = [sum(r[k+i] * axis[i] for i in range(3)) for k in (0, 3, 6)]
    return (*position(q[:3], off), *direction)


def masked(eye):
    # Only e[2:5] enter the original timing rule. Preserve e[5] with direction.
    return {'blind': (0., 0., 0., 1., 0., 0.),
            'height': (0., 0., eye[2], 1., 0., 0.),
            'direction_zero': (0., 0., 0., *eye[3:]),
            'original': tuple(eye),
            'center_blind': (0., 0., CENTER_E2, 1., 0., 0.),
            'direction_center': (0., 0., CENTER_E2, *eye[3:])}


def phase(e):
    return (complex(e[3], e[4]) ** 1e-6).imag * -15278875 - 139.94 * e[2] + 18.299


def tick(a):
    return math.floor(a) % 48


def phases(eye):
    out = {}
    for key, e in masked(eye).items():
        a = phase(e)
        imag = math.hypot(e[3], e[4]) ** 1e-6 * math.sin(math.atan2(e[4], e[3]) * 1e-6)
        require(tick(a) == tick(-15278875 * imag - 139.94 * e[2] + 18.299), (key, e))
        # Each pose indexes the same 22 target angles, with no state feedback.
        k = tick(a)
        require(all(int(((a+i) % 48) / 6) == ((k+i) % 48) // 6 for i in range(48)), a)
        out[key] = a
    return dict(out, fixed13=13, fixed36=36)


def releases(repo):
    lab = repo / 'docs/lab/pen'
    inputs = (lab / 'inputs.js').read_text(encoding='utf-8')
    require(digest(gzip.decompress((lab / 'dex5s.bin').read_bytes())) == MJB, 'MJB changed')
    raw = gzip.decompress((lab / 'releases.bin').read_bytes())
    require(digest(raw) == parse_data(inputs, 'validationHash') == RELEASE_HASH, 'validation changed')
    all_drops = parse_data(inputs, 'drops')
    require(len(all_drops) == 128 and len(raw) == 1024*19*8, 'release counts')
    mapping = dict(zip(RELEASES['selection'], all_drops, strict=True))
    for seed, values in zip(RELEASES['validation'], struct.iter_unpack('<19d', raw), strict=True):
        mapping[seed] = dict(q=values[:7], offset=values[7:10], rotation=values[10:])
    return mapping


def table(path):
    with path.open(newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def index(rows, *keys):
    data = {tuple(int(x[k]) for k in keys): x for x in rows}
    require(len(rows) == len(data), 'duplicate keys ' + str(keys))
    return data


def grid(repo):
    """Index independently scored native and WASM runs; never infer a missing result."""
    pen = repo / 'tools/pen'
    sim = index(table(pen / 'phase-grid.csv'), 'seed', 'tick')
    native = index(table(pen / 'native-grid.csv'), 'seed', 'tick')
    require(sim.keys() == native.keys() ==
            {(s, t) for s in RELEASES['selection'] for t in range(48)}, 'incomplete grid')
    known = {}
    for k, r in sim.items():
        n = native[k]
        require((r['outcome'] == 'Pass') == bool(int(n['pass'])) and n['same_pass'] == '1', k)
        require((n['turns'] == r['effective_turns']) == bool(int(n['same_turns'])), k)
        known[k] = (r['seconds'], r['effective_turns'], r['outcome'], n['turns'], n['pass'])
    announced = {}
    for group, fname in (('selection', 'native.csv'), ('validation', 'native-validation.csv')):
        scores = index(table(pen / (group + '.csv')), 'seed')
        cpu = index(table(pen / fname), 'seed')
        require(scores.keys() == cpu.keys() == {(s,) for s in RELEASES[group]}, group)
        for (s,), r in scores.items():
            announced[s] = int(r['observed_tick'])
            n = cpu[(s,)]
            require(int(r['fixed_tick']) == int(n['fixed_tick']) == 13, s)
            for p in ['observed_', 'fixed_']:
                k = (s, int(r[p+'tick']))
                values = r[p+'seconds'], r[p+'turns'], r[p+'outcome'], n[p+'turns'], n[p+'pass']
                require((values[2] == 'Pass') == bool(int(values[4])), k)
                require(known.setdefault(k, values) == values, k)
    return known, announced


def compare(data, a, b):
    flags = [(row[a+'_outcome'] == 'Pass', row[b+'_outcome'] == 'Pass') for row in data]
    return {'both': flags.count((True,True)), 'only_'+a: flags.count((True,False)),
            'only_'+b: flags.count((False,True)), 'neither': flags.count((False,False))}


def audit(repo):
    d = releases(repo)
    lookup, official = grid(repo)
    pending = defaultdict(list)
    output = {}
    report = {'center_xyz_m': CENTER, 'noiseless_center_e2': CENTER_E2,
              'mjb_sha256': MJB, 'validation_input_sha256': RELEASE_HASH}
    for group, seeds in RELEASES.items():
        rows = []
        modes, pairs = {}, {}
        for seed in seeds:
            eye = observe(d[seed])
            a = phases(eye)
            require(tick(a['original']) == official[seed], ('phase mismatch', seed))
            row = {'seed': seed, 'z_world_m': d[seed]['q'][2], 'e2': eye[2], 'e3': eye[3], 'e4': eye[4]}
            for mode in MODES:
                k = tick(a[mode])
                row[mode+'_tick'] = k
                record = lookup.get((seed, k))
                if record is None:
                    pending[seed, k].append(mode)
                for field, value in zip(('seconds','turns','outcome','native_turns','native_pass'),
                                        record or ('',)*5, strict=True):
                    row[mode+'_'+field] = value
            rows.append(row)
        output[group] = rows
        for mode in MODES:
            seen = [r for r in rows if r[mode+'_outcome']]
            complete = len(seen) == len(rows)
            stats = {'covered':len(seen), 'missing':len(rows)-len(seen),
                     'ticks':dict(sorted(Counter(r[mode+'_tick'] for r in rows).items()))}
            if complete:
                stats.update(passed=sum(r[mode+'_outcome']=='Pass' for r in rows),
                             dropped=sum(r[mode+'_outcome']=='Dropped' for r in rows),
                             before1s=sum(float(r[mode+'_seconds']) < 1. for r in rows),
                             exactRoundedTurns=sum(r[mode+'_turns']==r[mode+'_native_turns'] for r in rows))
            modes[mode] = stats
        for a, b in PAIRS:
            if modes[a]['missing'] == modes[b]['missing'] == 0:
                pairs[a+'_vs_'+b] = compare(rows, a, b)
        report[group] = {'n':len(rows), 'modes':modes, 'pairs':pairs}
    output['missing'] = [dict(seed=s, tick=k, modes='+'.join(m)) for (s,k),m in sorted(pending.items())]
    report['missing_distinct_integrations_per_backend'] = {
        'all_except_legacy36': sum(any(k!='fixed36' for k in m) for m in pending.values()),
        'hades_only': sum(bool(set(m)&set(REFS)) for m in pending.values()),
        'centered_2x2': sum(bool(set(m)&{'center_blind','height','direction_center'}) for m in pending.values()),
        'direction_center_only': sum('direction_center' in m for m in pending.values()),
        'including_legacy36':len(pending)}
    return output, report


def write_csv(f, rows):
    writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path.cwd())
    parser.add_argument('--table', choices=['selection', 'validation', 'missing'])
    args = parser.parse_args()
    data, info = audit(args.repo)
    if args.table:
        write_csv(sys.stdout, data[args.table])
    else:
        print(json.dumps(info, ensure_ascii=False, indent=2))
