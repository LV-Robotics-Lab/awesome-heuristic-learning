"""Compare selected runs with upstream play.trial, never with an example video."""
from pathlib import Path
from argparse import ArgumentParser
import hashlib
import json
import sys
import numpy as np
import mujoco

HERE = Path(__file__).resolve().parent
TICKS = [1, 2, 4, 10, 20]

def reference(skill, policy, world, seed):
    from code2control.play import trial, find, program
    name = skill.split('_')[0]
    frames = []

    def record(w, task):
        k = len(task.commands)
        if k in TICKS:
            frames.append(dict(k=k, q=w.q.tolist(), u=task.commands[-1].tolist()))

    score, _ = trial(find(name), program(name, policy), world, seed, skill, record)
    return dict(result=score, frames=frames)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('upstream', type=Path)
    parser.add_argument('browser', type=Path, help='JSON from browser.mjs')
    parser.add_argument('--native', type=Path, help='directory of saved native runs to reuse')
    args = parser.parse_args()
    src = args.upstream.resolve()
    assert mujoco.__version__ == '3.15.0'
    for path, digest in json.loads((HERE/'sha256.json').read_text()).items():
        assert hashlib.sha256((src/path).read_bytes()).hexdigest() == digest, path
    sys.path.insert(0, str(src))
    report = dict(source='https://github.com/pengwei07/Code2Control/tree/61eff7814de4e5d4760f817ad25715b201f464ca',
                  engine='MuJoCo 3.15.0', checked_ticks=TICKS, trials=[])
    for key, browser in json.loads(args.browser.read_text()).items():
        skill, policy, world, seed = key.split('/')
        if args.native:
            assert world == 'nominal'
            native = json.loads((args.native/f'{skill}-{seed}-{policy}.json').read_text())
        else:
            native = reference(skill, policy, world, int(seed))
        result = native['result']
        assert result['seed'] == int(seed)
        # The cube's job scheduler includes actual solver wall time.
        for field in (['success', 'fell'] if skill=='cube' else ['success', 'fell', 'seconds']):
            assert browser['score'][field] == result[field], (key, field)
        delta = np.zeros(3)
        for k in TICKS:
            n = next(item for item in native['frames'] if item['k'] == k)
            b = next(item for item in browser['frames'] if item['k'] == k)
            q = n['q']
            nq = q[:22] + q[24:27] if skill.startswith('bulb') else q[:25]
            if skill.startswith('balls'):nq += q[29:32]
            dq = np.abs(np.asarray(b['q']) - nq)
            du = np.abs(np.asarray(b['u']) - n['u'])
            delta = np.maximum(delta, [max(dq[:22]), max(dq[22:]), max(du)])
        assert max(delta) < 1e-6, (key, delta)
        report['trials'].append(dict(
            skill=skill, policy=policy, world=world, seed=int(seed),
            native={k:v for k,v in result.items() if k != 'seed'},
            chrome=browser['score'], chrome_rollouts=browser['plans'],
            chrome_inner_physics_steps=browser['steps'],
            max_abs_joint_rad=delta[0], max_abs_position_m=delta[1], max_abs_target_rad=delta[2]))
    assert report['trials']
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
