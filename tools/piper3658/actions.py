"""Re-evaluate every 14-channel browser command on identical observations."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np

from compare import differences, read_runs, GOLDEN
from prepare import plan


def run(root, folder, save):
    plan(root)
    refs, films, versions, runs = read_runs(root, folder)
    sys.path.insert(0, str(root))
    from sim.eval import trial
    from sim.env import scene
    from sim.policy import Policy
    import mujoco
    report = {'native': {'python': sys.version.split()[0], 'numpy': np.__version__,
                         'mujoco': mujoco.__version__},
              'browser': versions, 'tolerance': 1e-11, 'trials': {}}
    for key, (name, film) in films.items():
        task, layout = key
        steps = runs[key]['steps']
        env_name = GOLDEN[task][0]
        published = refs[key]
        # First run the release's own end-to-end evaluator independently.
        native = trial((env_name, published['seed'], 'JEPA'))
        print(name, native['passed'], native.get('reason', ''), file=sys.stderr, flush=True)
        _, bases, goals = scene(env_name, published['seed'])
        assert goals == film['goals']
        agent = Policy(env_name, bases, goals)
        n = len(goals)
        qend = 16+7*n+(task == 'cube')
        vend = qend+16+6*n+(task == 'cube')
        pend = vend+3*n
        rend = pend+9*n
        checksum = sha256()
        phases = []
        stride = (rend + 14) * 8
        worst = 0.
        with gzip.open(folder / f'{task}-{layout}.f64.gz', 'rb') as stream:
            for i in range(steps):
                chunk = stream.read(stride)
                assert len(chunk) == stride
                checksum.update(chunk)
                row = np.frombuffer(chunk, dtype='<f8')
                assert np.isfinite(row).all() and not row.flags.writeable
                q, v = row[:qend], row[qend:vend]
                p, rot = row[vend:pend].reshape(n, 3), row[pend:rend].reshape(n, 9)
                expected = agent.step(q, v, p, rot)
                delta = float(np.abs(expected - row[rend:]).max())
                assert delta < report['tolerance'], (name, i, delta)
                worst = max(worst, delta)
                if not phases or (agent.phase, agent.i) != (phases[-1]['phase'], phases[-1]['item']):
                    phases.append(dict(step=i, seconds=round(i*.002, 3), phase=agent.phase, item=agent.i))
            assert stream.read(1) == b''
        assert phases == runs[key]['trace']['phases'], name
        report['trials'][name] = dict(task=task, layout=layout, steps=steps,
                                       native_pass=native['passed'],
                                       native_release_differences=differences(native, published),
                                       max_abs_difference=worst,
                                       same_phases_as_release=phases==film['phases'],
                                       observation_command_sha256=checksum.hexdigest())
    report['steps'] = sum(r['steps'] for r in report['trials'].values())
    report['max_abs_difference'] = max(r['max_abs_difference'] for r in report['trials'].values())
    info = json.dumps(report, ensure_ascii=False, indent=2)+'\n'
    print(info, end='')
    if save:
        save.write_text(info)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--save', type=Path)
    args = parser.parse_args()
    run(args.source.resolve(), args.folder, args.save)
