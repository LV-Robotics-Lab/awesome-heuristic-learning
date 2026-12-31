"""Match (task, force group, zero-based source index). Keep each verdict distinct."""
import csv
import hashlib
import json
import os
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
KORI = Path(os.environ.get('KORI_CSV', HERE.parent / 'kori/browser.csv'))
NAMES = ('jepa', 'cube', 'pen', 'airpods')
GROUPS = ('clean', 'mild', 'strong')
CASES = {(t, g, i) for t in NAMES for g in GROUPS for i in range(80)}


def rows(file, web=False):
    records = {}
    for r in map(json.loads, file.read_text().splitlines()):
        key = ((r['task'], r['condition'], r['layout'] - 1) if web
               else (r['task'], r['group'], r['index']))
        assert key not in records
        records[key] = r
    assert records.keys() == CASES, file
    return records


def positions(first, other):
    assert first.keys() == other.keys()
    delta = (sum((a-b)**2 for a, b in zip(p[:3], other[k][:3]))**.5 for k, p in first.items())
    return round(max(delta) * 1000, 6)


def summarize(work, out):
    author = rows(Path(os.environ['GERALD']) / 'results/push/pose-public.jsonl')
    native = rows(work / 'native.jsonl')
    web = rows(work / 'browser.jsonl', True)
    with KORI.open() as file:
        shuai = {(r['task'], r['condition'], int(r['layout']) - 1): r for r in csv.DictReader(file)
                 if r['condition'] in GROUPS}
    assert shuai.keys() == CASES
    out.mkdir(exist_ok=True, parents=True)
    checks = out / 'comparison.csv'
    by_cell = defaultdict(Counter)
    changed, fields, trace = [], Counter(), {}
    comparisons = []
    with checks.open('w', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow('task group index layout author native chrome shuai_native shuai_chrome '
                        'native_steps chrome_steps native_final10 chrome_final10 '
                        'author_native_max_mm native_chrome_max_mm joint_abs_max_rad jaw_abs_max_m '
                        'first_decision_above_1e-6 native_command_sha256 chrome_command_sha256'.split())
        for key in sorted(CASES):
            t, g, i = key
            a, n, w, s = author[key], native[key], web[key], shuai[key]
            assert w['native_hash'] == n['command_sha256']
            assert len(bytes.fromhex(w['hash'])) == 32
            assert w['ok'] == (w['final10'] == 10)
            assert w['stops'] and all(1 <= line <= 111 for line in w['stops'])
            if i == 0:
                paths = [p for p in w['paths'] if p.startswith('tick › next › ')]
                for part in ('play', 'ik', 'move', 'mj_jac', 'np.linalg.solve'):
                    assert any(p.endswith(' › '+part) for p in paths), (key, part)
                trace[t+'/'+g] = {'paths': paths, 'suspended_lines': sorted(w['stops'])}
            different = [k for k in n.keys() & a.keys() if n[k] != a[k]]
            fields.update(different)
            source, cpu, chrome = map(int, [a['success'], n['success'], w['ok']])
            s_cpu, s_web = int(s['native_success']), int(s['chrome_success'])
            if not (source == cpu == chrome and a['steps'] == n['steps'] == w['steps']
                    and a['final10'] == n['final10'] == w['final10']):
                changed.append(dict(task=t, group=g, layout=i+1, author=source, native=cpu, chrome=chrome,
                                    steps=[a['steps'], n['steps'], w['steps']],
                                    final10=[a['final10'], n['final10'], w['final10']]))
            by_cell[t+'/'+g].update(
                trials=1, author_pass=source, native_pass=cpu, chrome_pass=chrome,
                native_commands=n['steps'], chrome_commands=w['steps'],
                author_native_verdict=int(source == cpu), author_chrome_verdict=int(source == chrome),
                author_native_common_fields=int(not different), chrome_native_verdict=int(chrome == cpu),
                chrome_native_steps=int(n['steps'] == w['steps']),
                chrome_native_final10=int(n['final10'] == w['final10']),
                chrome_native_exact_commands=int(w['hash'] == w['native_hash']),
                chrome_native_within_1e_6=int(w['first'] is None),
                shuai_native_pass=s_cpu, shuai_chrome_pass=s_web,
                native_both_pass=cpu*s_cpu, native_neither_pass=(1-cpu)*(1-s_cpu),
                native_gerald_only=cpu*(1-s_cpu), native_shuai_only=s_cpu*(1-cpu),
                chrome_gerald_only=chrome*(1-s_web), chrome_shuai_only=s_web*(1-chrome))
            author_native=positions(a['end'], n['end'])
            native_chrome=positions(n['end'], w['end'])
            comparisons.append([author_native, native_chrome, w['maxJoint'], w['maxGrip']])
            writer.writerow([t, g, i, i+1, source, cpu, chrome, s_cpu, s_web, n['steps'], w['steps'],
                             n['final10'], w['final10'], author_native, native_chrome,
                             format(w['maxJoint'],'.9g'), format(w['maxGrip'],'.9g'), w['first'] or '',
                             w['native_hash'], w['hash']])
    total = Counter()
    for counters in by_cell.values():
        total.update(counters)
    result = dict(totals=total, cells=by_cell, author_native_fields_changed=fields,
                  maxima=dict(zip(['author_native_mm', 'native_chrome_mm', 'joint_rad', 'jaw_m'],
                                  map(max, zip(*comparisons)))),
                  outcome_or_length_or_final10_changes=changed,
                  comparison_sha256=hashlib.sha256(checks.read_bytes()).hexdigest(),
                  shuai_baseline_sha256=hashlib.sha256(KORI.read_bytes()).hexdigest())
    for name, obj in [('summary', result), ('calls', trace)]:
        (out / (name+'.json')).write_text(json.dumps(obj, indent=2, sort_keys=True) + '\n')
    print(total, result['maxima'], changed[:3])


if __name__ == '__main__':
    summarize(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else HERE)
