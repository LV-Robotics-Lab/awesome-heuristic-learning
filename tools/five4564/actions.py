"""Check every browser input and command in selected episodes, one row at a time."""
from hashlib import sha256
from pathlib import Path
import argparse, gzip, json, sys
import mujoco
import numpy as np
from inputs import TASKS, examples, group, verify


def setup(name, seed, shifted):
    from sim import eval as benchmark
    from eval.shifted import run
    if not shifted:
        return benchmark.start(name, seed, 'JEPA')
    # Reuse shifted.run's exact initializer, then stop before its own rollout.
    original = benchmark.trial
    try:
        benchmark.trial = lambda args: {'start': benchmark.start(*args)}
        return run((name, seed, 5))['start']
    finally:
        benchmark.trial = original


def check(root, folder):
    jobs, _ = verify(root)
    sys.path.insert(0, str(root))
    ids = group(jobs)
    required = set(examples(jobs))
    assert (mujoco.__version__, np.__version__) == ('4.2.0','2.5.5')
    states = {x['seed']:x for x in map(json.loads,(folder/'browser.jsonl').read_text().splitlines())}
    report = {'python':sys.version.split()[0], 'numpy':np.__version__, 'mujoco':mujoco.__version__,
              'tolerance':1e-11, 'checks':{}}
    for seed in sorted(required):
        rec = states[seed]
        task, layout, condition = (rec[k] for k in ('task','layout','condition'))
        shifted = condition == 'shifted'
        assert ids[task][int(shifted)][layout-1] == seed
        name = f'{task}-{condition}-{layout}'
        model, data, agent = setup(TASKS[task],seed,shifted)
        n = len(agent.g)
        q = model.nq
        v = q+model.nv
        p = v+3*n
        r = p+9*n
        worst = 0.
        phases = []
        digest = sha256()
        with gzip.open(folder/(name+'.f64.gz'), 'rb') as stream:
            for i in range(rec['steps']):
                b = stream.read((r+14)*8)
                digest.update(b)
                row = np.frombuffer(b, '<f8')
                assert row.size == r+14 and np.isfinite(row).all() and not row.flags.writeable
                if i == 0:
                    expected = np.r_[data.qpos,data.qvel,data.xpos[19:19+n].ravel(),data.xmat[19:19+n].ravel()]
                    start = float(np.abs(expected-row[:r]).max())
                    assert start < report['tolerance'], (name,start)
                ctrl = agent.step(row[:q],row[q:v],row[v:p].reshape(-1,3),row[p:r].reshape(-1,9))
                delta = float(np.abs(ctrl-row[r:]).max())
                worst = max(worst,delta)
                assert delta < report['tolerance'], (name, i, delta)
                if not phases or (agent.phase,agent.i) != (phases[-1]['phase'],phases[-1]['item']):
                    phases.append(dict(step=i,seconds=round(.002*i,3),phase=agent.phase,item=agent.i))
            assert not stream.read(1)
        assert phases == rec['trace']['phases'], name
        report['checks'][name] = dict(seed=seed,steps=rec['steps'],transitions=len(phases),
            max_start_delta=start,max_ctrl_delta=worst,observation_command_sha256=digest.hexdigest())
        print(name,rec['steps'],start,worst,flush=True)
    report['steps'] = sum(x['steps'] for x in report['checks'].values())
    report['max_ctrl_delta'] = max(x['max_ctrl_delta'] for x in report['checks'].values())
    report['max_start_delta'] = max(x['max_start_delta'] for x in report['checks'].values())
    return report


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('folder',type=Path)
    args = parser.parse_args()
    report = check(args.root.resolve(),args.folder)
    (args.folder/'actions.json').write_text(json.dumps(report,indent=2)+'\n')
