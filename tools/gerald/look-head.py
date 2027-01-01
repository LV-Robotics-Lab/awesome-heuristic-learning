"""Inspect the first Masked head image on table 869. No simulated action is run."""
import csv
import gzip
import hashlib
import json
from pathlib import Path
from statistics import median
import sys

KEY = 'table-869-masked-table'
SIZE = 320 * 240 * 3


def image(directory, kind):
    record = json.loads((directory / f'{KEY}.{kind}.json').read_bytes())
    assert record['cameras'][0] == [0, 60] and record['branch']
    part = '.web' if kind == 'chrome' else ''
    raw = gzip.decompress((directory / f'{KEY}{part}.images.gz').read_bytes())
    assert len(raw) == len(record['cameras']) * SIZE
    assert hashlib.sha256(raw).hexdigest() == record['images']
    return raw[:SIZE], record


def counts(frame, reference):
    """Recompute the first decision only, from Masked lines 38–39, 68–73 and 85–88.

    Keep the fixed crop and all pixel values. Substitute only the vector
    of full-frame medians. The green component alone can change the J count
    in these two images because both median blue values are 57.
    """
    rm, gm, bm = reference
    assert min(reference) > 0
    red = max(frame[0::3]) / rm > 3
    yellow = outer = False
    selected = [0, 0, 0, 0]
    for y in range(66, 240):
        for x in range(21, 300):
            k = (y * 320 + x) * 3
            r, g, b = frame[k] / rm, frame[k+1] / gm, frame[k+2] / bm
            flags = (b-g > .29, g-b > .21 and g-r > .26,
                     r-g > .43, r-b > .39 and g-r > -.27)
            for i, ok in enumerate(flags):
                selected[i] += ok
            yellow |= flags[3]
            outer |= abs(x-159.5) > 55 and any(flags)
    line = 88 if red else 118 if yellow and not outer else 175 if not selected[0] else 189
    return selected, line


def main(directory, destination):
    if not (directory / (KEY + '.native.json')).exists():
        print('Table 869 absent from this discrepancy set. Skipping the optional first-image check.')
        return
    frames = {kind: image(directory, kind) for kind in ('native', 'chrome')}
    medians = {name: [median(frame[i::3]) for i in range(3)] for name, (frame, _) in frames.items()}
    rows = []
    for name, (frame, record) in frames.items():
        for other, reference in medians.items():
            values, line = counts(frame, reference)
            if other == name:
                assert record['branch']['line'] == line
                if name == 'chrome':
                    observed = record['observations'][0]
                    assert observed['counts'] == values and observed['median'] == reference
            rows.append([name, other, *reference, *values, line,
                         'observed' if name == other else 'median substitution'])
    with destination.open('w') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['frame', 'median_source', 'median_r', 'median_g', 'median_b',
                    'J', 'E', 'P', 'A', 'branch_line', 'condition'])
        w.writerows(rows)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
