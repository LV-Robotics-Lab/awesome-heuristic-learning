"""Check one-to-one matches by seed, task and perturbation. Never drop failures."""
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

TASKS = {'cube': 'rubiks_turn', 'jepa': 'jepa_arrange', 'disturb': 'jepa_perturb',
         'marker': 'marker_insert', 'pods': 'airpods_insert'}


def load(f):
    return json.loads(f.read_text())


def report(release, native, rows, count, out):
    plan = load(release/'results/plan.json')
    assert plan == load(native/'plan.json')
    assert 1 <= count <= 300
    seen = {}
    for text in rows.read_text().splitlines():
        v = json.loads(text)
        k = v['task'], v['layout'], v['shifted']
        assert v['layout'] in range(1, 301) and k not in seen
        assert v['result']['seed'] == v['seed']
        assert v['result']['seconds'] == v['ticks'] / 500
        assert v['ops'] >= v['ticks'] * 5
        if v['layout'] == 1:
            assert 'tick › mj_step' in v['calls']
            assert 'tick › Policy.step › run › M' in v['calls']
            assert ('tick › Policy.step › run › pair › F' if v['task'] == 'cube'
                    else 'tick › Policy.step › run › pick › F') in v['calls']
            assert 'next(s.plan, None)' in v['lines']
        seen[k] = v
    results, total = [], Counter()
    gaps = [0.0, 0.0]
    for key, task in TASKS.items():
        ids = plan['seeds'][task]
        assert len(set(ids)) == len(ids) == 300
        for split in ['standard', 'shift5']:
            f = Path(split)/(task+'.json')
            ours, published = load(native/f), load(release/'results'/f)
            assert len(ours) == len(published) == 300
            for i, (a, p) in enumerate(zip(ours, published), 1):
                assert a['seed'] == p['seed'] == ids[i-1]
                assert a['task'] == p['task'] == task
                if split == 'shift5':
                    for xy, orig in zip(a['offset_mm'], p['offset_mm'], strict=True):
                        assert max(abs(x-y) for x, y in zip(xy, orig, strict=True)) < 1e-10
                outrow = dict(task=key, layout=i, split=split, seed=ids[i-1],
                              author=int(p['passed']), native=int(a['passed']),
                              author_error_mm=p['max_error_mm'], native_error_mm=a['max_error_mm'],
                              native_s=a['seconds'])
                total['native'] += a['passed']
                total['native_matches'] += a['passed'] == p['passed']
                total['native_duration_matches'] += a['seconds'] == p['seconds']
                gaps[0] = max(gaps[0], abs(a['max_error_mm'] - p['max_error_mm']))
                if i <= count:
                    v = seen[key, i, split == 'shift5']
                    assert v['seed'] == ids[i-1]
                    b = v['result']
                    outrow.update(chrome=int(b['passed']), chrome_s=b['seconds'],
                                  chrome_error_mm=b.get('max_error_mm'), operations=v['ops'],
                                  chrome_reason=b.get('reason', ''))
                    total['steps'] += v['ticks']
                    total['browser'] += b['passed']
                    total['browser_matches'] += b['passed'] == p['passed']
                    total['browser_duration_matches'] += a['seconds'] == b['seconds']
                    if b['passed']:
                        gaps[1] = max(gaps[1], abs(a['max_error_mm'] - b['max_error_mm']))
                    for field in ['push_mm', 'push_step', 'push_target', 'lid_contact', 'lid_gap_deg']:
                        if field in a:
                            outrow['native_'+field] = a[field]
                            outrow['chrome_'+field] = b.get(field)
                results.append(outrow)
    assert len(results) == 3000 and sum('chrome' in row for row in results) == count*10
    print(dict(total), 'max final error differences (mm)', *gaps)
    with out.open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, list(dict.fromkeys(k for r in results for k in r)), lineterminator='\n')
        writer.writeheader()
        writer.writerows(results)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release', type=Path)
    parser.add_argument('native', type=Path)
    parser.add_argument('browser', type=Path)
    parser.add_argument('--count', type=int, default=300)
    parser.add_argument('--out', type=Path, default=Path(__file__).with_name('results.csv'))
    args = parser.parse_args()
    report(args.release, args.native, args.browser, args.count, args.out)
