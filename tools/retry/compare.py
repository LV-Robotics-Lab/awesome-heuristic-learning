"""Match every physical event and tool request by case, sensor view and rule."""
import csv
from hashlib import sha256
import json
from pathlib import Path
import sys

arms = ['B', 'B-timer', 'Immediate', 'Delayed', 'Two-read']


def digest(v):
    return sha256(json.dumps(v, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def read(path, *keys):
    data = {}
    for line in Path(path).read_text().splitlines():
        r = json.loads(line)
        k = tuple(r[v] for v in keys)
        if k in data:
            raise ValueError(f'Repeated trial {k}')
        data[k] = r
    return data


def main(timed, native, chrome, dest):
    keys = ['id', 'view']
    upstream = read(Path(timed) / 'results.jsonl', *keys)
    baseline = read(native, *keys)
    web = read(chrome, *keys, 'arm')
    views = ['clear', 'partial']
    ids = [f'T{i:03d}' for i in range(1, 101)]
    assert set(baseline) == set(upstream) == {(i, v) for i in ids for v in views}
    assert set(web) == {(i, v, a) for i in ids for v in views for a in arms}
    rows = []
    count = 0
    for i in ids:
        clear = baseline[i, 'clear']
        for v in views:
            b = baseline[i, v]
            assert b == upstream[i, v], (i, v, 'native')
            assert all(b[k] == clear[k] for k in ('start_sha256', 'offset_mm', 'seed'))
            for arm in arms:
                x, y = b[arm], web[i, v, arm]['result']
                assert x == y, (i, v, arm, [k for k in x if x[k] != y[k]])
                assert x['deadline'] == 12000 and x['stopped'] <= x['deadline']
                assert x['first_delivery'] == clear['B']['first_delivery']
                if arm in ('B-timer', 'Delayed', 'Two-read'):
                    peer = 'B' if arm == 'B-timer' else 'Immediate'
                    assert x['retry'] == b[peer]['retry']
                    assert x['events'] == b[peer]['events']
                reads = sum(k.get('action', {}).get('tool') in ('observe', 'check_bin') for k in x['history'])
                count += len(x['history'])
                rows.append([i, v, arm, b['offset_mm'], x['first_delivery'], x['retry'], reads, x['delivery'],
                             x['stopped'], x['stop'], x['claim'], digest(x)])
    with Path(dest).open('w') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow('case view rule offset_mm initial_delivery retry reads delivery stopped stop claim report_sha256'.split())
        w.writerows(rows)
    print(f'Identical reports across upstream, Python and Chrome for {len(rows)} branches, {count} history records.')
    for v in views:
        for a in arms:
            subset = [r for r in rows if r[1:3] == [v, a]]
            print(v, a, *[sum(r[10] == label for r in subset) for label in ('verified', 'early', None)],
                  sum(r[6] for r in subset))


if __name__ == '__main__':
    main(*sys.argv[1:])
