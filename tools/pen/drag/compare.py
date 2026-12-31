"""Compare all nine paired runs. Optionally check an upstream results.json."""
import csv
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
seeds = range(845230, 845358)
factors = [f'{i / 10:.1f}' for i in range(10, 1, -1)]


def read(file):
    with file.open() as src:
        rows = list(csv.DictReader(src))
    index = {(r['factor'], int(r['seed'])): r for r in rows}
    assert len(index) == len(rows) == len(factors) * len(seeds)
    assert set(index) == {(f, s) for f in factors for s in seeds}
    assert all((r['pass'] == '1') == (r['reason'] == 'ok') for r in rows)
    return index


a, b = [read(root / file) for file in ('native.csv', 'chrome.csv')]
assert all(b[f, s]['start_tick'] == b['1.0', s]['start_tick'] for f in factors for s in seeds)
upstream = None
if len(sys.argv) > 1:
    src = Path(sys.argv[1]).read_bytes()
    assert hashlib.sha256(src).hexdigest() == 'd222e78836da5fc82d04e086722228af29694fcf844f7a8ca17a747c3a5e8dd4'
    upstream = json.loads(src)


def counts(f):
    paired = Counter(a[f,s]['pass']+b[f,s]['pass'] for s in seeds)
    native = paired['11'] + paired['10']
    browser = paired['11'] + paired['01']
    changed = [s for s in seeds if a[f,s]['pass'] != b[f,s]['pass']]
    if upstream:
        report = upstream['nominal128'] if f == '1.0' else upstream['friction128']['x'+f]
        assert report['n'] == 128 and report['passed'] == native
        if 'per_seed' in report:
            for s in seeds:
                row = a[f,s]
                ok, turns, why, tick = report['per_seed'][str(s)]
                assert (str(int(ok)), why, tick) == (row['pass'], row['reason'], int(row['end_tick'])), (f,s)
                assert abs(turns-float(row['turns'])) <= .000051, (f,s)
    return [f,native,browser,paired['11'],paired['00'],paired['10'],paired['01'],' '.join(map(str,changed))]


rows = [counts(f) for f in factors]
with (root/'pairs.csv').open('w',newline='') as out:
    w = csv.writer(out,lineterminator='\n')
    w.writerow(['factor','native','chrome','both_pass','both_fail','native_only','chrome_only','different_seeds'])
    w.writerows(rows)
for row in rows:
    print(*row[:7])
print('Disagreements',sum(v[5]+v[6] for v in rows))

# Keep the clickable disagreement table in sync with both CSVs.
def trials(f, outcome):
    ids = [s for s in seeds if a[f,s]['pass']+b[f,s]['pass'] == outcome]
    return ' · '.join(f'[{s}](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag={f}&seed={s}#pen)' for s in ids) or '—'


table = ['| Joint loss | Native passes | Chrome passes | Only native passed | Only Chrome passed |',
         '| --- | ---: | ---: | --- | --- |']
for f, native, browser, *_ in rows:
    table.append(f'| [×{f}](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag={f}&seed=845230#pen) | '
                 f'{native} | {browser} | {trials(f, "10")} | {trials(f, "01")} |')
doc = root / 'README.md'
start, end = '<!-- paired-runs -->', '<!-- end-paired-runs -->'
head, body = doc.read_text().split(start)
_, foot = body.split(end)
doc.write_text(head + start + '\n\n' + '\n'.join(table) + '\n\n' + end + foot)
