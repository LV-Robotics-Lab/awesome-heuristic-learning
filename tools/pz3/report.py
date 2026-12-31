"""Pair author, fresh native Python, and fresh browser runs by named start."""
import argparse
import csv
import json
from pathlib import Path

from cases import jobs


def read(paths):
    rows = {}
    for path in paths:
        for line in path.read_text().splitlines():
            if not line:
                continue
            row = json.loads(line)
            if row['key'] in rows:
                raise ValueError(f"Duplicate case {row['key']}")
            rows[row['key']] = row
    return rows


def report(source, native_path, browser_paths, output):
    native = read([native_path])
    browser = read(browser_paths)
    runs = list(jobs(source))
    assert {c['key'] for c, _ in runs} == native.keys() == browser.keys()
    assert len(runs) == len(native) == 851
    fields = ('passed', 'seconds', 'max_error_mm', 'min_grip_steps', 'degrees',
              'dual_steps', 'insertion_steps', 'physical_error_mm', 'yaw_error_deg',
              'push_step', 'reason')
    rows = []
    for case, author in runs:
        key = case['key']
        other, web = native[key]['score'], browser[key]
        chrome = web['score']
        assert all(r['seed'] == case['seed'] for r in (other, chrome))
        assert round(chrome['seconds'] * 500) == web['steps']
        row = dict(case=key, **{f'{k}_{suffix}': score.get(k, '')
                   for k in fields for suffix, score in
                   [('published', author), ('native', other), ('chrome', chrome)]})
        row.update(physics_steps=web['steps'], operations=web['ops'], measurements=web['scans'],
                   intervention_tick=web['move'] or '', first_new_scan=web['rescan'] or '')
        rows.append(row)
    with output.open('w', newline='') as fp:
        w = csv.DictWriter(fp, fieldnames=rows[0].keys(), lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    for prefix in ['aoi-', 'first-', 'state-', '']:
        group = [r for r in rows if r['case'].startswith(prefix)]
        print(prefix or 'all', len(group), 'passes in published/native/chrome order',
              *(sum(r['passed_'+s] for r in group) for s in ('published', 'native', 'chrome')))
        print('physics, operations, measurements', *(sum(r[s] for r in group)
              for s in ('physics_steps', 'operations', 'measurements')))
        for metric in ('passed', 'seconds', 'max_error_mm', 'min_grip_steps', 'dual_steps'):
            selected = [r for r in group if any(r[metric+'_'+s] != ''
                        for s in ('published', 'native', 'chrome'))]
            print(metric, 'exact matches with Chrome',
                  *(sum(r[metric+'_'+s] == r[metric+'_chrome'] for r in selected)
                    for s in ('published', 'native')), 'of', len(selected))
        for r in group:
            if r['passed_published'] != r['passed_chrome'] or r['passed_native'] != r['passed_chrome']:
                print('disagreement', r['case'])


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('native', type=Path)
    p.add_argument('browser', type=Path, nargs='+')
    p.add_argument('--output', type=Path, default=Path(__file__).with_name('results.csv'))
    args = p.parse_args()
    report(args.source, args.native, args.browser, args.output)
