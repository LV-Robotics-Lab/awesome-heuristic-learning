"""Condense the independent runs into a per-seed CSV and small audit summary."""
import argparse
import csv
import json
from pathlib import Path

from prepare import require, sha, verify, REVISION, TASKS

PANEL = (0, 124, 249, 374, 499)
TASK_COLUMNS = (
    'task', 'split', 'layout', 'seed', 'published_pass', 'native_pass', 'native_ticks',
    'native_ticks_match_published', 'native_frames', 'native_frames_match_published',
    'native_tape_match_published', 'native_robot_match_published', 'native_failures',
)
WEB_COLUMNS = (
    'chrome_pass', 'chrome_ticks', 'chrome_frames', 'chrome_frames_match_native',
    'chrome_frames_match_published', 'chrome_tape_match_native', 'chrome_robot_match_native',
    'chrome_tape_match_published', 'chrome_robot_match_published', 'changed_contact_flags_vs_native',
    'command_max_m_vs_native', 'command_max_rad_vs_native', 'chrome_failures',
)


def load(p):
    return json.loads(p.read_bytes())


def key(row):
    return row['task'], row['shift'], row['layout']


def tally(rows):
    return dict(tested=len(rows), published_pass=sum(x['published_pass'] for x in rows),
                native_pass=sum(x['native_pass'] for x in rows),
                chrome_tested=sum('chrome_pass' in x for x in rows),
                chrome_pass=sum(x.get('chrome_pass', 0) for x in rows))


def report(source, full, panel, out):
    original = verify(source)
    native = load(full/'native-check.json')
    browser = load(panel/'browser-check.json')
    raw_native = (full/'native.jsonl').read_bytes()
    web = {key(x): x for x in browser['cases']}
    expected = {(task, shift, i) for task in TASKS for shift in (0,1) for i in PANEL}
    require(set(web) == expected and len(browser['cases']) == len(expected), 'Chrome selection')
    require(native['revision'] == REVISION, 'revision')
    manifest = {}
    films = []
    native_pushes = 0
    native_penetration = 0.
    published_ticks = 0
    for item, line in zip(native['cases'], raw_native.splitlines(), strict=True):
        run = json.loads(line)
        row = run['result']
        task, shift, index = k = key(item)
        ref = original[task,shift][index]
        require(k not in manifest and index == run['layout'], 'duplicate or mismatched index')
        require(task == row['task'] and row['condition'] == ref['condition'], 'condition')
        require(item['seed'] == row['seed'] == str(ref['seed']), 'seed')
        require(row['passed'] == (not row['failures']), 'verdict')
        require(row['ticks'] == item['ticks'], 'clock')
        published_ticks += ref['ticks']
        native_pushes += len(row.get('pushes', []))
        native_penetration = max(native_penetration, row['max_pen_mm'])
        def same(field):
            return int(row[field] == ref[field])
        observations = row['observations']
        info = dict(task=task, split=row['condition'], layout=index, seed=row['seed'],
                    published_pass=int(ref['passed']), native_pass=int(row['passed']),
                    native_ticks=row['ticks'], native_ticks_match_published=same('ticks'),
                    native_frames=len(observations), native_frames_match_published=sum(
                        a == b for a,b in zip(observations, ref['observations'])),
                    native_tape_match_published=same('commands_sha256'),
                    native_robot_match_published=same('robot_sha256'),
                    native_failures='|'.join(row['failures']))
        if 'vs_film_trace' in item:
            require(index == 0 and shift == 1, 'film selection')
            films.append({'task': task, 'seed': row['seed'], **item['vs_film_trace']})
        if k in web:
            x = web[k]
            require(x['seed'] == row['seed'], 'browser seed')
            require(not any('lengths' in d for d in x['diffs'].values()), 'different sample lengths')
            def frames(y):
                return sum(a == [b['tick'], b['sha256']] for a,b in zip(x['exposure'],y['observations']))
            require(frames(row) == x['matching_frames'], 'browser and native panel mismatch')
            def tape(y):
                return int(x['commands'] == y['commands_sha256'])
            def robot(y):
                return int(x['robot'] == y['robot_sha256'])
            require(tape(row) == x['matching_commands'] and robot(row) == x['matching_robot'],
                    'different native controls')
            by_unit = x['diffs']['commands']['by_unit']
            info.update(
                chrome_pass=int(x['passed']), chrome_ticks=x['ticks'],
                chrome_frames=x['frames'], chrome_frames_match_native=frames(row),
                chrome_frames_match_published=frames(ref), chrome_tape_match_native=tape(row),
                chrome_robot_match_native=robot(row), chrome_tape_match_published=tape(ref),
                chrome_robot_match_published=robot(ref),
                changed_contact_flags_vs_native=x['diffs']['contact']['changed'],
                command_max_m_vs_native=by_unit['metres'], command_max_rad_vs_native=by_unit['radians'],
                chrome_failures='|'.join(x['errors']))
        manifest[k] = info
    require(len(manifest) == 5000 and {r['task'] for r in films} == set(TASKS), 'incomplete full run')
    rows = list(manifest.values())
    totals = tally(rows)
    for field in (*TASK_COLUMNS[7:12], *WEB_COLUMNS[2:10]):
        totals[field] = sum(x.get(field, 0) for x in rows)
    sums = {
        'source': 'https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/tree/'+REVISION,
        'native': {k:v for k,v in native.items() if k not in ('cases','revision')},
        'published_ticks': published_ticks,
        'native_ticks': sum(x['native_ticks'] for x in rows),
        'native_pushes': native_pushes,
        'native_max_penetration_mm': native_penetration,
        'native_max_initial_delta': max(r['start_max_abs'] for r in native['cases']),
        'native_jsonl_sha256': sha(raw_native),
        'chrome': browser['chrome'], 'chrome_layouts_per_stratum': PANEL,
        'chrome_vs_native': browser['totals'],
        'chrome_max_force_delta_N': max(x['diffs']['forces']['max_abs'] for x in web.values()),
        'chrome_max_qpos_delta_raw': max(x['diffs']['q']['max_abs'] for x in web.values()),
        'totals': totals,
        'by_group': [
            {'task':t, 'split':group, **tally([x for x in rows if x['task']==t and x['split']==group])}
            for t in TASKS for group in ('regular','shift')
        ],
        'native_vs_published_npz': films,
    }
    out.mkdir(parents=True, exist_ok=True)
    with (out/'results.csv').open('w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=(*TASK_COLUMNS, *WEB_COLUMNS), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    sums['results_csv_sha256'] = sha((out/'results.csv').read_bytes())
    (out/'checks.json').write_text(json.dumps(sums, indent=2, allow_nan=False)+'\n')
    print(json.dumps(totals, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('full', type=Path)
    parser.add_argument('panel', type=Path)
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parent)
    args = parser.parse_args()
    report(args.source, args.full, args.panel, args.out)
