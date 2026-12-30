"""Compare a Chrome run with the author's locked JSON, offline."""
import argparse
from collections import Counter
import csv
from hashlib import sha256
import json
from pathlib import Path

# Neither these documents nor their results are served with the controller.
GOLDEN = {
    'disturb': ('jepa_perturb', '3c3b401d01527cdf7f066987c268d861702c0b05d4af82ac5bf610a7fff5f931'),
    'jepa': ('jepa_arrange', '8f3dfb11c921a17f7c5156b8af09829e5aa8d3ed223b359513e08db01a3c6f1c'),
    'pods': ('airpods_insert', '5525a8ac429d9fa5d8af02fa4704a20018cbd37f5c842ad169b1f8b2c5ff7af1'),
    'marker': ('marker_insert', '03d6977b235aafede7f896fed2444a77f70ed4e7e5182e68edeca3d91d863d37'),
    'cube': ('rubiks_turn', 'f38137fd7dddb8178a3ea47f21af48ab9e1137a657d0c9376078f59c7a27cb9b'),
}
FILM = {
    'active': '2d78b7a1f71c8cf6b062bc28f3079670ceed8f4016f5c6371c5773eb50abab50',
    'placed': 'f782da102f188c65d1d1b242cb3a1df9d5253b875afe33d256899067c98674a5',
    'arrange': '1243c80c4992d6352046ca8c672085b1e8b62ea8ad48493ae2f4cd745876f103',
    'earbud': '027a35d1a2c0750b8931de1c052d515f2ab996eb5c799f28451fb47e3c0413cb',
    'markers': 'be279f347337fde85d2cac584af50f418821d0b8f3ba10d2ab6a1b282b6f4268',
    'cube': '247565cabf5ed22d91f6d556cc247883d12405ba772bf62eadd1decd19b12581',
}
EXPECTED = {'active': ('retry', 87), 'placed': ('regrip', 72), 'cube': ('turn', 61)}
SHASOURCE = 'd48df1956c85b2e67059f6a2d30d6761de1eb7ce440c62eef3773f30765366f8'


def verified(path, digest):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError(path)
    return json.loads(raw)


def read_runs(root, out):
    refs = {}
    for key, (name, digest) in GOLDEN.items():
        data = verified(root/'evidence/holdout-fresh'/(name+'.json'), digest)
        assert len(data) == 500
        for i, row in enumerate(data):
            refs[key, i+1] = row
    ids = {v[0]: k for k, v in GOLDEN.items()}
    films = {}
    for name, digest in FILM.items():
        film = verified(root/'evidence/filmed-trials'/(name+'.json'), digest)
        key = ids[film['task']], film['row']+1
        assert film['record'] == refs[key] and film['policy_sha256'] == SHASOURCE
        films[key] = name, film
    versions = json.loads((out/'versions.json').read_text())
    assert versions['files']['source'] == SHASOURCE
    runs = {}
    for line in (out/'browser.jsonl').read_text().splitlines():
        r = json.loads(line)
        key = r['task'], r['layout']
        assert key not in runs and r['seed'] == r['result']['seed'] == refs[key]['seed'], key
        runs[key] = r
    return refs, films, versions, runs


def differences(result, ref):
    return {k: [ref.get(k), result.get(k)] for k in sorted(set(ref) | set(result))
            if k not in result or k not in ref or result[k] != ref[k]}


def compare(root, out, *, complete=False, save=None):
    refs, films, versions, runs = read_runs(root, out)
    if complete:
        missing = sorted(set(refs) - set(runs))
        if missing:
            raise ValueError(f'Missing {len(missing)} of 2,500 runs')
    records, examples, audit = [], {}, set()
    tasks = {}
    for key, r in sorted(runs.items()):
        ref = refs[key]
        result = r['result']
        task, layout = key
        if task not in tasks:
            tasks[task] = dict(trials=0, published_passed=0, browser_passed=0, same_verdict=0,
                               same_record=0, same_duration=0, warnings=0, steps=0, operations=0,
                               audited_trials=0, audited_steps=0, worst_error_mm=0,
                               differing_fields=Counter(), max_abs_difference={}, decisions=Counter())
        rec = tasks[task]
        rec['trials'] += 1
        rec['steps'] += r['steps']
        rec['operations'] += r['ops']
        rec['warnings'] += result.get('reason') == 'solver warning'
        rec['published_passed'] += ref['passed']
        rec['browser_passed'] += result['passed']
        rec['same_verdict'] += result['passed'] == ref['passed']
        rec['same_record'] += result == ref
        rec['same_duration'] += result['seconds'] == ref['seconds']
        rec['worst_error_mm'] = max(rec['worst_error_mm'], result.get('max_error_mm', 0))
        assert abs(r['steps']*.002-result['seconds']) < 1e-9
        diff = differences(result, ref)
        rec['differing_fields'].update(diff.keys())
        for field, (a, b) in diff.items():
            if type(a) in (float, int) and type(b) in (float, int):
                prev = rec['max_abs_difference'].get(field, 0)
                rec['max_abs_difference'][field] = max(prev, round(abs(a-b), 9))
        if task == 'disturb':
            rec['decisions'][result.get('push_target','missing')] += 1
        if 'trace' in r:
            trace = r['trace']
            for path in ('tick › mj_step', 'tick › ctrl.set', 'tick › measure'):
                assert trace['calls'][path] == r['steps'], (key, path)
            assert any(path.endswith(' › go') for path in trace['calls']), key
            assert any(path.endswith(' › ik') for path in trace['calls']), key
            approach = trace['checkpoint']
            if task == 'disturb' and result['passed']:
                if result['push_target'] == 'placed':
                    assert (approach['kind'], approach['at']) == ('regrip', 72), key
                else:
                    assert (approach['kind'], approach['at']) == ('retry', 87), key
            rec['audited_trials'] += 1
            rec['audited_steps'] += r['steps']
            audit.add(key)
        if key in films:
            name, film = films[key]
            tr = r['trace']
            where = tr['checkpoint']
            assert (where['kind'], where['at']) == EXPECTED.get(name, ('slip', 103)), name
            examples[name] = dict(task=task, layout=layout, seed=r['seed'],
                                  phase_events=len(tr['phases']), same_phases=tr['phases']==film['phases'],
                                  steps=r['steps'], checkpoint=where, differences=diff)
        records.append(dict(task=task, layout=layout, seed=r['seed'], steps=r['steps'],
                            passed=int(result['passed']), published_passed=int(ref['passed']),
                            same_record=int(result==ref), published_max_error_mm=ref.get('max_error_mm'),
                            **{k: v for k, v in result.items() if k not in {'passed', 'seed'}},
                            differences=json.dumps(diff, separators=(',',':'))))
    if complete:
        required = set(films) | {(t, i) for t in GOLDEN for i in range(1,501,50)}
        assert audit.issuperset(required)
    report = dict(versions=versions, tasks=tasks, filmed_starts=examples)
    if save:
        save.mkdir(parents=True, exist_ok=True)
        (save/'checks.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
        with (save/'results.csv').open('w', newline='') as f:
            fields = list(dict.fromkeys(k for r in records for k in r if k != 'differences'))
            w = csv.DictWriter(f, fieldnames=fields+['differences'], lineterminator='\n')
            w.writeheader()
            w.writerows(records)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--complete', action='store_true')
    parser.add_argument('--save', type=Path)
    args = parser.parse_args()
    compare(args.source, args.out, complete=args.complete, save=args.save)
