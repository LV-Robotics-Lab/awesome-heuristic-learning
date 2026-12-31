"""Compare every target from the JS / Pyodide trace with the uninstrumented program."""
import argparse
from collections import defaultdict
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path
from runpy import run_path

import numpy as np
from native import BATCH, DATA, HERE, NAMES, checked

H0 = .2327753274397071
SENSORS = {'look': 'original', 'look-direction': 'direction_center', 'look-height': 'height',
           'look-center': 'center_blind', 'look-zero': 'direction_zero', 'look-blind': 'blind'}
PROGS = {'catch995': 'spin', 'catch995-spread': 'spin', 'catch995-base': 'base',
         'catch995-spread-base': 'base', 'catch995-wide-thick': 'thick',
         'settle': 'hold', 'settle-skip': 'skip'}


def inputs():
    payload = gzip.decompress((DATA / 'starts.bin').read_bytes())
    assert sha256(payload).hexdigest() == '861053d1dcd3dc181d17e339b23c0a8ba2a58caf4606a7c54a65b9c3877a1e7b'
    raw = np.frombuffer(payload, dtype='<f8').reshape(-1, 13)
    return {(batch, start + i): list(raw[base + i, 7:]) for batch, (start, count), base in
            zip(BATCH, BATCH.values(), (0, 128, 1152, 1664)) for i in range(count)}


def cases(limit):
    for grip in [*PROGS, *SENSORS]:
        groups = ('public', 'new')
        if grip in SENSORS or grip.startswith('settle'):
            groups = ('public', 'validation')
        if '-spread' in grip:
            groups = ('wider',)
        for batch in groups:
            start, count = BATCH[batch]
            for i in range(min(limit, count)):
                yield batch, grip, start + i


def observed(e, grip):
    return {'look': e, 'look-height': [0, 0, e[2], 1, 0, 0],
            'look-direction': [0, 0, H0, *e[3:]], 'look-center': [0, 0, H0, 1, 0, 0],
            'look-zero': [0, 0, 0, *e[3:]], 'look-blind': [0, 0, 0, 1, 0, 0]}.get(grip, e)


def compare(args):
    readings = inputs()
    root = HERE.parent / 'factors' / 'results'
    ticks = {}
    for count in [128, 1024]:
        with (root / f'factors-{count}.csv').open() as inp:
            for row in csv.DictReader(inp):
                ticks[int(row['seed'])] = row
    play = {}
    for key in ['spin', 'base', 'thick', 'hold']:
        p = args.josephi if key == 'spin' else args.gerald if key == 'hold' else args.baseline
        play[key] = run_path(str(checked(p / NAMES[key])))['play']
    by_grip = defaultdict(list)
    with gzip.open(args.binary, 'rb') as f, args.csv.open('w') as out:
        w = csv.writer(out, lineterminator='\n')
        w.writerow('batch grip seed intro loop tick bucket weak native_targets web_targets '
                   'effective_web_targets max_delta float64_changed'.split())
        for batch, grip, seed in cases(args.limit):
            tag, name, n, a, b, tick, bucket, weak = f.readline().decode().strip().split(',')
            assert (tag, name, int(n)) == (batch, grip, seed), (tag, name, n, batch, grip, seed)
            variant = PROGS.get(grip, 'base')
            e = observed(readings[batch, seed], grip)
            start, loop = play['hold' if variant == 'skip' else variant](e)
            assert (int(a), int(b)) == (len(start), len(loop))
            if grip in SENSORS:
                # Independent benchmark tick, never used as a program input.
                col = SENSORS[grip] + '_tick'
                if col in ticks[seed]:
                    assert tick == ticks[seed][col], (grip, seed, tick, ticks[seed][col])
                assert int(tick) == int(np.floor((complex(e[3], e[4]) ** 1e-6).imag
                                                 * -15278875 - 139.94 * e[2] + 18.299)) % 48
            if variant == 'spin':
                assert int(bucket) == int(((e[3] - 1j*e[4])**.03).imag*85 + 8.75) % 8
            if variant in ['hold', 'skip']:
                assert (int(weak), len(start)) == ((1, 31) if -.88 < e[4] / e[3] < 0 else (0, 0))
            reference = np.asarray([*start, *loop], dtype='<f8')
            browser = np.frombuffer(f.read(reference.nbytes), dtype='<f8').reshape(reference.shape)
            delta = float(np.abs(reference - browser).max())
            changed = int(np.count_nonzero(reference != browser))
            assert delta < 1e-12 and (variant == 'spin' or delta == 0), (grip, seed, delta)
            by_grip[grip].append((reference.size, delta, changed))
            drop = len(start) if variant == 'skip' else 0
            w.writerow([batch, grip, seed, a, b, tick, bucket, weak,
                        sha256(reference[drop:]).hexdigest(), sha256(browser).hexdigest(),
                        sha256(browser[drop:]).hexdigest(), delta, changed])
        assert not f.read(1)
    return {name: {'calls': len(rows), 'values': sum(n for n, _, _ in rows),
                   'max_abs_rad': max(d for _, d, _ in rows),
                   'different_values': sum(v for _, _, v in rows),
                   'different_calls': sum(d > 0 for _, d, _ in rows)}
            for name, rows in sorted(by_grip.items())}


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    for name in ['baseline', 'josephi', 'gerald', 'binary', 'csv']:
        ap.add_argument(name, type=Path)
    ap.add_argument('--limit', type=int, default=1024)
    print(json.dumps(compare(ap.parse_args()), ensure_ascii=False, indent=2))
