"""Summarize the browser and dynamics checks without bundling raw rollouts."""
import argparse
import csv
import json
from pathlib import Path
import statistics


def read(path):
    return list(map(json.loads, Path(path).read_text().splitlines()))


def write(file, items):
    with open(file, 'w') as out:
        w = csv.DictWriter(out, fieldnames=list(items[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(items)


def key(r):
    return (r['task'], r['kind'], r['index'], r['seed'])


def checks(whole, isolated, dest):
    rows = read(whole)
    sim = {key(r): r for r in read(isolated)}
    assert len(rows) == len(sim)
    scores = []
    for r in rows:
        s = sim[key(r)]
        n = r['native']
        assert r['publishedMatch'] and not r['error']
        scores.append(dict(
            task=r['task'], group=r['kind'], trial=r['index'], seed=r['seed'],
            native_any=int(n['any']), native_final=int(n['last']), native_first=n['first'],
            native_release=r['nativeRelease'], native_action_sha256=n['action'],
            wasm_first=s['first'] or None, wasm_final=int(s['last']), wasm_different_steps=s['mismatch'],
            wasm_hand_xyz_max_m=s['maxHand'], wasm_object_xyz_max_m=s['maxObject'], wasm_grip_max=s['maxOpening'],
            pyodide_same_input_sha256=r['actorHash'], pyodide_same_input_max=r['actorMax'],
            live_any=int(r['any']), live_final=int(r['last']), live_first=r['first'], live_release=r['release'],
            live_different_steps=r['tickDiff'], live_different_actions=r['actionSteps'], live_action_sha256=r['liveHash'],
            live_hand_xyz_max_m=r['hand'], live_object_xyz_max_m=r['obj'], live_grip_max=r['grip'],
            native_frames=r['nativeReads'], live_frames=len(r['rgb']),
            comparable_rgb_mae=' '.join(f'{k}@{i}={e:.6f}' for k, i, role, e in r['rgb'] if e is not None)))
    write(dest / 'browser.csv', scores)
    print('cases', len(rows), 'native SHA checked', len(scores))
    print('sim', sum(r['mismatch'] for r in sim.values()), 'different verdicts',
          'max object coordinate error', max(r['maxObject'] for r in sim.values()))
    print('Pyodide same input exact', sum(r['exactActor'] for r in rows), 'max', max(r['actorMax'] for r in rows))
    print('live same action bytes', sum(r['liveHash'] == r['native']['action'] for r in rows),
          'changed actions', sum(r['actionSteps'] for r in rows), 'changed verdicts', sum(r['tickDiff'] for r in rows))
    for name in ('first', 'any', 'last'):
        print('live', name, 'matched', sum(r[name] == r['native'][name] for r in rows))
    rgb = [f[-1] for r in rows for f in r['rgb'] if f[-1] is not None]
    print('aligned RGB', len(rgb), 'of', sum(len(r['rgb']) for r in rows), 'channel MAE', statistics.mean(rgb))


def terminal(pairs, dest):
    rows = read(pairs)
    assert len(rows) == 1000 and len(set(map(key, rows))) == 1000
    scores = []
    for r in rows:
        a = r['published']
        assert not r['error']
        scores.append(dict(
            group=r['kind'], trial=r['index'], seed=r['seed'], published_release=a['release'],
            live_release=r['release'], published_first=a['first'], live_first=r['first'],
            published_any=int(a['any']), live_any=int(r['any']), published_final=int(a['last']), live_final=int(r['last']),
            published_streak=a['openStreak'], live_streak=r['openStreak'], published_proxy=int(a['proxy']),
            live_proxy=int(r['proxy']), published_gap_change_px=a['gapChange'], live_gap_change_px=r['gapChange'],
            final_distance_m=r['finalDistance'], final_height_m=r['finalXYZ'][2], steps_differ=r['tickDiff'],
            open_steps_differ=r['openDiff'], cameras_at=' '.join(map(str,r['viewSteps'])), same_action_bytes=int(r['sameAction']),
            live_action_sha256=r['action']))
    write(dest / 'paired.csv', scores)
    for kind in ('paired', 'timed'):
        block = [r for r in rows if r['kind'] == kind]
        vals = lambda k: [r[k] for r in block if r[k] is not None]
        print(kind, 'count', len(block), 'different steps', sum(vals('tickDiff')))
        for k in ('any', 'last', 'openFinal', 'proxy', 'sameAction'):
            print(k, sum(vals(k)))
        for k in ('first', 'release', 'openStreak', 'gapChange', 'finalDistance'):
            v = vals(k)
            print(k, 'min / median / max', min(v), statistics.median(v), max(v))



def quality(suite, dest):
    from itertools import groupby
    rows = read(suite)
    assert len(rows) == 5000 and len(set(map(key, rows))) == 5000
    assert len({r['seed'] for r in rows}) == 500
    assert all(r['kind'] == 'quality' and not r['error'] for r in rows)
    assert sum(r['published']['any'] for r in rows) == 4994
    assert sum(r['published']['last'] for r in rows) == 4488
    scores = []
    summary = []
    for r in rows:
        a = r['published']
        assert r['sameAction'] == (r['action'] == a['action'])
        assert r['hits'] == sum(1 + stop - start for start, stop in r['ranges'])
        assert r['any'] == bool(r['hits']) and r['last'] == r['terminal']['ok']
        scores.append(dict(
            task=r['task'], trial=r['index'], seed=r['seed'], published_first=a['first'], live_first=r['first'],
            published_any=int(a['any']), live_any=int(r['any']), published_final=int(a['last']), live_final=int(r['last']),
            live_success_count=r['hits'], live_ranges=' '.join(f'{i}-{j}' for i, j in r['ranges']),
            policy_reads=' '.join(f'{cam}@{k}' for k, cam in r['cameras']),
            live_minimum_step=r['closest'], live_minimum_m=f"{r['best']:.9f}",
            live_final_inserted=int(r['terminal']['inserted']) if 'inserted' in r['terminal'] else None,
            live_final_grasp=int(r['terminal']['grasp']) if 'grasp' in r['terminal'] else None,
            live_final_measure_m=f"{r['terminal']['gap']:.9f}",
            same_action_bytes=int(r['sameAction']), live_action_sha256=r['action']))
    write(dest / 'suite.csv', scores)

    def totals(name, block):
        def count(k, pair):
            return sum((r['published'][k], r[k]) == pair for r in block)
        def same(k):
            return sum(r['published'][k] == r[k] for r in block)
        return dict(
            task=name, n=len(block), published_any=sum(r['published']['any'] for r in block),
            live_any=sum(r['any'] for r in block), published_any_only=count('any', (True, False)),
            live_any_only=count('any', (False, True)), published_final=sum(r['published']['last'] for r in block),
            live_final=sum(r['last'] for r in block), published_final_only=count('last', (True,False)),
            live_final_only=count('last', (False,True)), same_first=same('first'),
            same_action_bytes=same('action'), images=sum(r['reads'] for r in block),
            changed_verdicts=sum(r['any'] != r['published']['any'] or r['last'] != r['published']['last'] for r in block))
    for name, grouped in groupby(rows, key=lambda r: r['task']):
        block = list(grouped)
        assert len(block) == 500
        assert [r['index'] for r in block] == list(range(1, 501))
        assert [r['seed'] for r in block] == [r['seed'] for r in rows[:500]]
        summary.append(totals(name, block))
    assert len({r['task'] for r in summary}) == 10
    summary.append(totals('All', rows))
    write(dest / 'totals.csv', summary)
    for k in ('first', 'any', 'last', 'action'):
        diff = [r for r in rows if r[k] != r['published'][k]]
        if diff:
            r = diff[0]
            print('first differing', k, r['task'], r['index'], r['seed'], r['published'][k], r[k])
    print(summary[-1])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('browser')
    parser.add_argument('dynamics')
    parser.add_argument('--paired')
    parser.add_argument('--suite')
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parent)
    a = parser.parse_args()
    checks(a.browser, a.dynamics, a.out)
    if a.paired:
        terminal(a.paired, a.out)
    if a.suite:
        quality(a.suite, a.out)
