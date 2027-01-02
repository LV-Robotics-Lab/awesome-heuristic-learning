"""Compare the independently simulated browser pair and original publication.

For a second, stricter check feed the recorded observations to the original
CPython policies. Accumulate the largest discrepancy across all 43 outputs.
"""
import argparse
import csv
import gzip
import json
import platform
import runpy
import sys
from pathlib import Path

import mujoco
import numpy as np

from build import POLICIES, GAME, SIM

HERE = Path(__file__).resolve().parent
NAMES = ('C321', 'A436')


def published(game):
    folder = game / 'evidence/sprint'
    cases = {}
    for name, key in zip(NAMES, ('regression', 'a436')):
        dev = next(row for row in map(json.loads, (folder/(key+'.jsonl')).read_text().splitlines())
                   if row['seed'] == 62055)
        cases[62055,name] = (dev['time'], dev['fouls'])
    for part in sorted((folder/'judge').glob('part*.json')):
        for row in json.loads(part.read_text())['attempts']:
            cases[row['seed'],'C321'] = (row['raw_score'], [f['code'] for f in row['fouls']])
    for row in json.loads((folder/'a436-retest.json').read_text()):
        cases[row['seed'],'A436'] = (row['raw_score'], [f['code'] for f in row['fouls']])
    assert len(cases)==66
    return cases


def run(game, sim, results):
    sys.path.insert(0,str(sim/'src'))
    from olympics.events.sprint_100m.event import Sprint100mEvent
    config = Sprint100mEvent()
    _, meta = config.reset(62055)
    meta.pop('seed')
    expected = published(game)
    policies = {name:runpy.run_path(str(game/path))['SubmittedPolicy'] for name,path in POLICIES.items()}
    seeds = [62055]+json.loads((game/'evidence/sprint/seeds.json').read_text())['seeds']
    records, rows = [], []
    max_error, ticks, substeps = 0., 0, 0
    for seed in seeds:
        with gzip.open(results/(str(seed)+'.json.gz')) as f:
            run = json.load(f)
        assert run['seed']==seed
        for i,label in enumerate(NAMES):
            policy = policies[label]()
            policy.reset(meta)
            steps = run['records'][i]
            assert len(steps)==run['freq'][i]
            for point in steps:
                x = np.asarray(point)
                assert x.shape==(57,) and np.all(np.isfinite(x))
                obs = dict(gun_fired=x[:1],root_quat=x[1:5],root_angvel=x[5:8],
                           root_pos=x[8:11],root_linvel=x[11:14])
                action = policy.act(obs)
                max_error=max(max_error,float(np.max(np.abs(action-x[14:]))))
            ticks+=len(steps)
            substeps+=run['steps'][i]
            score = run['status'][i]
            assert score['done'] and score['integrity'] and abs(score['t']-run['steps'][i]*.002)<1.e-8
            published_time, fouls = expected[seed,label]
            current_time = score['judge']
            both = current_time is not None and published_time is not None
            delta = round(current_time-published_time,4) if both else None
            rows.append(dict(seed=seed,split='dev' if seed==62055 else 'locked',policy=label,
                     native_s=published_time,native_foul='+'.join(fouls),browser_s=current_time,
                     browser_foul='+'.join(score['fouls']),delta_s=delta,controls=len(steps),
                     substeps=run['steps'][i],max_torso_x=round(score['far'],4)))
            if seed!=62055:
                records.append(rows[-1])
    assert max_error < 1.e-12
    with (HERE/'sprints.csv').open('w', newline='') as f:
        writer = csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    verified = dict(program_commit=GAME,olympicbench_commit=SIM,python=platform.python_version(),
                    native_numpy=np.__version__,mujoco=mujoco.__version__,
                    chromium=(results/'browser.txt').read_text().strip(),
                    runs=len(rows),intervals=ticks,physics_steps=substeps,
                    outputs_checked=ticks*43,max_abs_action_error=max_error,
                    dev=rows[:2],locked={})
    for name in NAMES:
        trials=[r for r in records if r['policy']==name]
        deltas=[abs(r['delta_s']) for r in trials if r['delta_s'] is not None]
        verified['locked'][name]=dict(
                starts=len(trials),native_finishes=sum(r['native_s'] is not None for r in trials),
                browser_finishes=sum(r['browser_s'] is not None for r in trials),
                same_outcome=sum(r['browser_foul']==r['native_foul'] for r in trials),
                shared_finishes=len(deltas),identical_times=sum(d==0 for d in deltas),
                mean_abs_delta_s=round(float(np.mean(deltas)),6),max_abs_delta_s=max(deltas))
    text=json.dumps(verified,indent=2)+'\n'
    (HERE/'verified.json').write_text(text)
    print(text)


if __name__ == '__main__':
    p=argparse.ArgumentParser()
    for key in ('game','sim','results'):
        p.add_argument(key,type=Path)
    args=p.parse_args()
    run(args.game.resolve(),args.sim.resolve(),args.results.resolve())
