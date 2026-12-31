"""Join three independent INTACT runs by layout and policy, after simulation."""
import argparse
import csv
import hashlib
import itertools
import json
import math
from pathlib import Path


MODES = ('fixed', 'side', 'reset_only', 'reset')
ORDERS = [''.join(x) for x in itertools.permutations('EJPA')]
SHA = '01e621d706407ade51a6683da500d578942907c19d109b886ecddb9bed7e086b'


def load(path):
    for line in path.read_bytes().splitlines():
        if line:
            yield json.loads(line)


def index(records, extract):
    picked = {}
    for r in records:
        key = extract(r)
        if key in picked:
            raise ValueError(f'Duplicate key {key}')
        picked[key] = r
    return picked


def decimals(values):
    return ' '.join(f'{v:.2f}' for v in values)


def bits(checks):
    return ''.join(str(int(v)) for v in checks)


def delta(x, y):
    assert len(x) == len(y) == 4
    return round(max(abs(a - b) for a, b in zip(x, y)), 3)


def compare(layout, method, published, native, chrome):
    old = published[method]
    assert native['valid'] and old['valid'] and chrome['warnings'] == 0
    assert chrome['rgb'] == published['rgb_sha']
    assert len(chrome['arms']) == 4 and not set(chrome['arms']) - set('LR')
    for k, n in {'look': 1, 'arm': 4, 'go': 32, 'act': 1208, 'hold': 25,
                 'step': 1233, 'check': 5, 'verdict': 1}.items():
        assert chrome['counts'][k] == n
    for r in (old, native):
        assert len(r['hold']) == 5 and all(len(v) == 4 for v in r['hold'])
        assert [all(v) for v in zip(*r['hold'])] == r['per_letter']
        assert r['ok'] == all(r['per_letter'])
    assert len(chrome['holds']) == 5 and chrome['ok'] == all(chrome['holds'])
    assert all(math.isfinite(v) for k in ['mm', 'deg', 'peaks'] for v in chrome[k])
    return dict(layout=layout, policy=method, arms_JEPA=chrome['arms'],
                upstream=int(old['ok']), native=int(native['ok']), chrome=int(chrome['ok']),
                upstream_checks=bits(map(all, old['hold'])),
                native_checks=bits(map(all, native['hold'])), chrome_checks=bits(chrome['holds']),
                rgb_sha256=chrome['rgb'], native_targets_sha256=native['actions'],
                chrome_targets_sha256=chrome['actions'], same_targets=int(native['actions'] == chrome['actions']),
                upstream_mm=decimals(old['end_mm']), native_mm=decimals(native['end_mm']),
                chrome_mm=decimals(chrome['mm']), upstream_deg=decimals(old['angle_deg']),
                native_deg=decimals(native['angle_deg']), chrome_deg=decimals(chrome['deg']),
                max_native_chrome_mm=delta(native['end_mm'], chrome['mm']),
                max_native_chrome_deg=delta(native['angle_deg'], chrome['deg']),
                max_native_chrome_z_mm=delta(native['lift_mm'], chrome['peaks']))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('repo', type=Path)
    p.add_argument('out', type=Path)
    p.add_argument('csv', type=Path)
    p.add_argument('--layout', action='append', help='Restrict to all four policies for each named layout.')
    args = p.parse_args()
    path = args.repo / 'results/arms/holdout/scores.jsonl'
    assert hashlib.sha256(path.read_bytes()).hexdigest() == SHA
    released = index((r for r in load(path) if r.get('group') == 'orders' and 'label' in r),
                     lambda r: f"{r['block']+1:02}-{r['order']}")
    layouts = [f'{i:02}-{s}' for i in range(1, 17) for s in ORDERS]
    assert set(released) == set(layouts)
    assert [sum(r[m]['ok'] for r in released.values()) for m in MODES] == [89, 46, 156, 378]
    native = index(load(args.out / 'native.jsonl'), lambda r: (r['label'], r['mode']))
    chrome = index(load(args.out / 'browser.jsonl'), lambda r: (r['key'], r['mode']))
    chosen = args.layout or layouts
    assert len(chosen) == len(set(chosen)) and set(chosen) <= set(layouts)
    if not args.layout:
        assert len(native) == len(chrome) == 1536
    rows = []
    for key in chosen:
        original = released[key]
        for mode in MODES:
            rows.append(compare(key, mode, original, native[original['label'], mode], chrome[key, mode]))
    for mode in MODES:
        group = [r for r in rows if r['policy'] == mode]
        print(mode, len(group), {k: sum(r[k] for r in group) for k in ('upstream','native','chrome','same_targets')})
    for a, b in [('upstream','native'), ('upstream','chrome'), ('native','chrome')]:
        diff = [(r['layout'],r['policy']) for r in rows if r[a] != r[b]]
        print(f'{a}/{b} {len(rows) - len(diff)}/{len(rows)}', diff[:15])
    with args.csv.open('w', newline='') as fp:
        writer = csv.DictWriter(fp, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__ == '__main__':
    main()
