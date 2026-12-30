"""Join independently computed native and Chrome 11M-ACT trials by initial state."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import csv
import json
import sys

SEED = 63497020


def load(path):
    with path.open() as f:
        for line in f:
            yield json.loads(line)


def compare(folder, target):
    native, web = {}, {}
    for name, count in [('episodes', 1500), ('external', 960)]:
        rows = list(load(folder / (name + '.jsonl')))
        assert len(rows) == count
        for row in rows:
            mode = 'push' if row['group'] == 'hard' else row['group']
            n = row['index'] + (1 if name == 'external' else -SEED)
            key = row['task'], mode, n
            assert key not in native
            native[key] = row
    for row in load(folder / 'browser.jsonl'):
        key = row['task'], row['condition'], row['layout']
        assert key not in web and len(bytes.fromhex(row['hash'])) == 32
        web[key] = row
    assert web.keys() == native.keys() | {('jepa', 'replay', n) for n in range(1, 25)}
    groups, differences, summary, pairs = defaultdict(Counter), [], [], Counter()
    for (task, mode, n), row in sorted(native.items()):
        state = web[task, mode, n]
        passed = state['ok'] == row['success']
        same_length = state['steps'] == row['steps']
        assert state['ok'] == (state['final10'] == 10)
        assert state['end'].keys() == row['end'].keys()
        err = max(sum((a-b)**2 for a,b in zip(state['end'][k][:3], p[:3]))**.5
                  for k,p in row['end'].items()) * 1000
        group = groups[task + '/' + mode]
        group.update(trials=1, native_pass=int(row['success']), browser_pass=int(state['ok']),
                     verdict_matches=int(passed), length_matches=int(same_length), last_ten_matches=int(state['final10'] == row['final10']))
        if not passed or not same_length:
            differences.append(dict(task=task, condition=mode, layout=n,
                                    native=row['success'], browser=state['ok'], native_steps=row['steps'], browser_steps=state['steps']))
        summary.append([task, mode, n, row['steps'], state['steps'], row['final10'], state['final10'],
                        int(row['success']), int(state['ok']), round(err, 5), state['hash']])
    seen = set()
    for row in load(folder / 'replay.jsonl'):
        n = row['index'] - SEED
        assert n not in seen
        seen.add(n)
        clean, fixed, feedback = (web['jepa', mode, n] for mode in ('control', 'replay', 'push'))
        assert clean['hash'] == fixed['hash'] != feedback['hash']
        assert clean['ok'] == fixed['clean']
        assert len(fixed['pushes']) == len(feedback['pushes']) == 2
        for name, trial in [('clean', clean), ('replay', fixed), ('feedback', feedback)]:
            assert trial['ok'] == row[name]
            pairs[name] += int(trial['ok'])
        pairs['identical_command_tapes'] += 1
    assert seen == set(range(1, 25))
    target.mkdir(exist_ok=True, parents=True)
    out = target / 'browser.csv'
    with out.open('w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['task','condition','layout','native_commands','chrome_commands','native_final10','chrome_final10',
                    'native_success','chrome_success','max_end_position_delta_mm','chrome_command_sha256'])
        w.writerows(summary)
    result = dict(totals=sum(groups.values(), Counter()), conditions=groups,
                  verdict_or_duration_differences=differences, paired_starts=dict(trials=len(seen), **pairs),
                  csv_sha256=sha256(out.read_bytes()).hexdigest())
    (target / 'browser.json').write_text(json.dumps(result, indent=2) + '\n')
    print(result['totals'], pairs, differences[:10])


if __name__ == '__main__':
    compare(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent)
