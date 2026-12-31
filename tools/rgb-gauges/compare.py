"""Give all seven frozen Acrobot policies the exact same initial states."""
from pathlib import Path
import csv
import sys
import json
import statistics
import importlib.util


def replay(policies, cases, judge, output):
    with output.open('w', newline='') as f:
        fields = ('set', 'seed', 'case', 'policy', 'steps', 'won', 'published', 'status')
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator='\n')
        writer.writeheader()
        for group, batch in cases.items():
            for name, (code, reference) in policies.items():
                starts = []
                mismatch = 0
                for seed, fingerprint in batch:
                    g = judge.make(seed, 'standard' if group == 'test' else 'stress')
                    assert g.case_id == fingerprint
                    scope = {}
                    exec(code, scope)
                    while g.status == 'playing':
                        u, _ = scope['decide'](g.image())
                        g.step(u)
                    r = reference[group][str(seed)]
                    assert r['case'] == fingerprint
                    starts.append(g.steps)
                    mismatch += int(g.steps != int(r['steps']) or r['status'] != g.status)
                    writer.writerow(dict(set=group, seed=seed, case=fingerprint, policy=name,
                                         steps=g.steps, won=int(g.status == 'won'),
                                         published=r['steps'], status=r['status']))
                f.flush()
                print(group, name, len(batch), round(statistics.mean(starts), 3), mismatch, flush=True)


def main(root, output):
    base = root / 'experiments/feedback'
    spec = importlib.util.spec_from_file_location('judge', base / 'task/judge.py')
    judge = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(judge)
    assert (judge.gym.__version__, judge.np.__version__) == ('1.2.3', '2.4.1')
    cases = {g: json.loads((base / f'record/{g}.json').read_text())['items'] for g in ('test', 'stress')}
    policies = {}
    for name in ('A', 'B1_2', 'C1_2', 'B2_2', 'C2_2', 'B3_2', 'C3_2'):
        src = base / f'policies/{name}.py'
        reference = {}
        for group in cases:
            with (base / f'results/{group}.{name}.csv').open() as f:
                reference[group] = {r['seed']: r for r in csv.DictReader(f)}
        policies[name] = compile(src.read_bytes(), src.name, 'exec'), reference
    replay(policies, cases, judge, output)


if __name__ == '__main__':
    main(*map(Path, sys.argv[1:]))
