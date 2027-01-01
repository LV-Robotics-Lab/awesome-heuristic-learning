"""Read-only consistency check of this package. No simulator, network or checkout."""
from collections import Counter
from itertools import combinations
import csv
import gzip
import json
import sys

from source import COMMIT, HERE, SITE, ORDER, PIN, SPLITS, sha


def data(name):
    return json.loads((HERE/name).read_text())


def rows(name, key):
    with (HERE/name).open(newline='') as f:
        table = list(csv.DictReader(f))
    keyed = {key(row):row for row in table}
    assert len(keyed) == len(table) == 3000, name
    return keyed


def inflated(obj):
    block = gzip.decompress((SITE/obj['name']).read_bytes())
    assert len(block) == obj['size'] and sha(block) == obj['sha']
    return block


def main():
    if not __debug__:
        sys.exit('Run Python without -O to enable checks')
    check = data('checks.json')
    assert check['pin'] == COMMIT
    for name, digest in check['sha256'].items():
        assert sha((SITE/name).read_bytes()) == digest, name
    assert PIN['src/lib.rs'] == check['sha256']['lib.rs.txt']
    assert PIN['LICENSE'] == sha((SITE/'LICENSE-PO.txt').read_bytes())
    models = json.loads((SITE/'files.json').read_text())
    inflated(models['mesh'])
    starts = {}
    for task in ORDER:
        model = models[task]
        inflated(model)
        options = json.loads(inflated(model['starts']))
        assert len(options)==600
        for key, fields in options.items():
            assert key not in starts
            starts[key] = (task, fields[0])
    assert set(starts) == {f'{s}-{i}' for s in SPLITS for i in range(1000)}
    trials = rows('trials.csv', lambda r:r['split']+'-'+r['index'])
    assert starts == {key:(r['task'],r['seed']) for key,r in trials.items()}
    total = check['total']
    names = ('author', 'native', 'chrome')
    ref = (SITE/'reference.js').read_text().split('export const misses=',1)[1]
    archived = json.loads(ref.strip().removesuffix(';'))
    for name in names:
        failures = [k for k,r in trials.items() if r[name+'_passed']=='0']
        assert failures == total[name]['failures'] == archived[name]
        assert total[name]['passed'] == len(trials)-len(failures)
        assert total[name]['actions'] == sum(int(r[name+'_steps']) for r in trials.values())
        assert total[name]['images'] == sum(int(r[name+'_'+c]) for r in trials.values()
                                             for c in ('head','left','right'))
    for a,b in combinations(names,2):
        diff = [k for k,r in trials.items() if r[a+'_passed']!=r[b+'_passed']]
        assert total[a+'_'+b]['disagreements'] == diff
    for task,stats in check['chrome_visual_decisions'].items():
        selected = [r for r in trials.values() if r['task']==task]
        assert len(selected)==stats['trials']==600
        assert all(int(r['chrome_task_line'])==stats['line'] for r in selected)
        if 'moves_per_trial' in stats:
            assert all(int(r['chrome_external_moves'])==stats['moves_per_trial'] for r in selected)
            assert Counter(r['chrome_change_waits'] for r in selected)==stats['waits_per_trial']
    align = data('alignment.json')
    detail = rows('alignment.csv', lambda r:r['case'])
    assert detail.keys() == trials.keys()
    assert align['rust_sha256']==check['sha256']['lib.rs.txt']
    assert align['wasm_sha256']==check['sha256']['controller.wasm']
    for key,row in detail.items():
        trial = trials[key]
        assert row['task']==trial['task'] and row['commands']==trial['native_steps'], key
        assert row['requests_aligned']==row['repeat_equal']==row['within_1e_11']=='1', key
        assert int(row['camera_returns'])==sum(int(trial['native_'+c]) for c in ('head','left','right'))
        assert int(row['scalars'])==int(row['commands'])*14
        assert 0 <= float(row['max_abs']) <= 1e-11
    assert all(align[k]==sum(int(r[k]) for r in detail.values())
               for k in ('commands','camera_returns','scalars','exact_scalars'))
    assert max(float(r['max_abs']) for r in detail.values())==align['max_abs']
    same = {r['case']:r for r in data('identical.json')}
    for key,row in same.items():
        proof = detail[key]
        assert int(proof['scalars'])==row['values'] and float(proof['max_abs'])==row['error']
    steps = data('steps.json')
    assert sorted(r['case'] for r in steps)==sorted(same)==check['fresh_worker_cases']
    for row in steps:
        trial = trials[row['case']]
        assert row['success']==bool(int(trial['chrome_passed']))
        assert row['steps']==int(trial['chrome_steps']) and row['masks']>0
        assert row['frames']==sum(int(trial['chrome_'+c]) for c in ('head','left','right'))
        assert row['changeWaits']==int(trial['chrome_change_waits'])
        assert row['shifts']==int(trial['chrome_external_moves'] or 0)
    assert Counter(r['case'] for r in data('optics.json'))=={k:r['frame'] for k,r in same.items()}
    for row in data('margins.json'):
        assert row['repeat_equal']
    for row in data('negative.json'):
        for system in ('native','chrome'):
            assert trials[row['case']][system+'_passed']=='1'
            if 'live' in row[system]:
                assert row[system]['live']['success']
            assert not row[system]['gray']['success'] and not row[system]['still']['success']
            if 'stale' in row[system]:
                assert not row[system]['stale']['success']
    automatic = data('auto.json')
    assert len(automatic) == len(ORDER)
    assert {trials[r['case']]['task'] for r in automatic} == set(ORDER)
    for r in automatic:
        trial = trials[r['case']]
        assert r['cameraStops'] == len(r['exposures'])
        assert r['calls'] and r['maskVisits'] > 0 and not r['errors']
        assert r['exposures'][0] == [40, 0]
        assert r['passed'] == bool(int(trial['chrome_passed']))
        assert round(500*r['seconds']) == int(trial['chrome_steps'])
        assert r['waits'] == int(trial['chrome_change_waits'])
        cameras = Counter(camera for step, camera in r['exposures'])
        for i, name in enumerate(('head', 'left', 'right')):
            assert cameras[i] == int(trial['chrome_'+name])
    ui = data('ui.json')
    assert ui['chrome']==check['browser']
    assert all(r['pageOver']<=1 and not r['overflow'] for r in ui['viewports'])
    for test in ui['trials']:
        trial = trials[test['layout']]
        if test['sight']=='live':
            assert (test['result']=='pass')==bool(int(trial['chrome_passed']))
            assert test['elapsed']==f"{int(trial['chrome_steps'])*.002:.3f} s"
    print('Verified package consistency for',len(trials),'starts and',len(steps),'stepped episodes.')


if __name__=='__main__':
    main()
