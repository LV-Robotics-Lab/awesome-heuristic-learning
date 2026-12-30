"""Check the committed measurements without launching MuJoCo or downloading assets."""
import csv
import hashlib
import json
import random
import re
from collections import Counter
from pathlib import Path

here = Path(__file__).resolve().parent
client = here.parent.parent / 'docs' / 'lab' / 'missfive'
for rel, sha in json.loads((here / 'sources.json').read_text()).items():
    if rel in ('LICENSE','NOTICE'):
        target = client / (rel+'.txt')
    elif rel.endswith('.py') and rel not in ('five/bench.py','five/isolated.py'):
        target = client / Path(rel).name
    else:
        continue
    assert hashlib.sha256(target.read_bytes()).hexdigest() == sha, target


def read(name, n):
    rows = list(csv.DictReader((here / name).open()))
    assert len(rows) == n and len({(r['task'],r['seed'],r['camera'],r['revision'],r['shifted']) for r in rows}) == n
    for r in rows:
        assert len(r['seed']) <= 16 and 0 <= int(r['seed']) <= 2**53-1
        assert int(r['guards']) == round(500 * (float(r['browser_seconds']) + .6))
        assert int(r['observations']) * 5 == int(r['guards']) + 5
        assert int(r['same_rgb_fields']) == 8 * int(r['browser_moves'])
        assert 0 <= int(r['same_rgb_exact']) <= int(r['same_rgb_fields'])
        assert int(r['tests']) > 0 and int(r['steps']) > int(r['observations'])
        assert all(re.fullmatch('[0-9a-f]{64}', r[k]) for k in r if k.endswith('_sha256'))
        assert all(float(r[k]) >= 0 for k in ('same_rgb_rad','same_rgb_mm','same_rgb_seconds'))
    return rows


def report(rows):
    totals = {k:sum(int(r[k]) for r in rows) for k in
              ('native_ok','browser_ok','native_moves','browser_moves','browser_views',
               'steps','guards','same_rgb_exact','same_rgb_fields','same_rgb_action_hash')}
    print(totals)
    print('Same RGB · largest absolute deviations',
          {k:max(float(r[k]) for r in rows) for k in ('same_rgb_mm','same_rgb_rad','same_rgb_seconds')})
    for key in sorted({r['task'] for r in rows}):
        task = [r for r in rows if r['task'] == key]
        print(key, len(task), 'native / browser', Counter((int(r['native_ok']),int(r['browser_ok'])) for r in task))


focused = read('results.csv',66)
assert all(r['direct_match']=='1' for r in focused)
for camera in ('software','webgl2'):
    group = [r for r in focused if r['camera']==camera]
    assert Counter(r['revision'] for r in group) == {'release':21,'once':6,'rescan':6}
    assert [r['seed'] for r in group if r['native_ok']!=r['browser_ok']] == ['5765513359403292']
    assert all(r['native_ok']==r['published_ok'] for r in group if r['published_trial'])
    print('Focused',camera)
    report(group)

sample = read('sample.csv',500)
assert all(r['direct_match']=='' and r['revision']=='release' and r['camera']=='webgl2' for r in sample)
rng = random.Random(4050)
for task in ('letters','cube','pens','earbuds','shoves'):
    for shift in ('0','1'):
        expected = sorted(i+1 for i in rng.sample(range(5000),50))
        actual = [int(r['published_trial']) for r in sample if r['task']==task and r['shifted']==shift]
        assert actual == expected, (task,shift)
# These assertions describe this checked-in sample only. New hardware and
# renderer versions can change fresh measurements, even at the same seed.
assert all(r['published_ok']==r['native_ok']==r['browser_ok']=='1' for r in sample)
assert all(r['native_rgb_sha256']!=r['browser_rgb_sha256'] for r in sample)
assert [r['seed'] for r in sample if r['native_moves']!=r['browser_moves'] or
        r['native_views']!=r['browser_views']] == ['1278718703604549']
assert [r['task'] for r in sample if float(r['same_rgb_rad'])>1e-6] == ['earbuds']*5
assert all(float(r['same_rgb_seconds'])==0 for r in focused+sample)
assert max(float(r['same_rgb_mm']) for r in sample)<=0.00009222
assert max(float(r['same_rgb_rad']) for r in sample)<=0.000002878
assert sum(int(r['browser_moves']) for r in focused)==1968
assert sum(int(r['browser_moves']) for r in sample)==15109
print('Stratified sample')
report(sample)
