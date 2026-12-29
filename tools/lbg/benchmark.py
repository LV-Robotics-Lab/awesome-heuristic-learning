"""Compare the released Gymnasium policies to each individual holdout episode.

Pass the root of a trusted Learning Beyond Gradients checkout at the pinned
revision. --checks writes full numeric traces to a temporary test directory.
Only reset states go into the viewer.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path
import subprocess

REV = '7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15'
CASES = {
    'cart': ('CartPole-v1', ('initial', 'improved')),
    'mountain': ('MountainCar-v0', ('initial', 'improved')),
    'acro': ('Acrobot-v1', ('initial', 'improved', 'tree')),
    'lunar': ('LunarLander-v3', ('tuned',)),
    'walker': ('BipedalWalker-v3', ('improved',)),
}
viewer = Path(__file__).resolve().parents[2] / 'docs/lab/classic'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--checks', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--only', nargs='+', choices=CASES, default=list(CASES))
    args = parser.parse_args()
    root = args.checkout.resolve() / 'heuristic_learning'
    assert subprocess.check_output(['git', '-C', str(root), 'rev-parse', 'HEAD'], text=True).strip() == REV
    if args.checks:
        args.checks.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(root))
    import gymnasium as gym
    import numpy as np
    from hl_benchmark.policies.factory import make_policy
    from hl_benchmark.envs import make_env, get_seeds
    assert gym.__version__ == '1.2.3' and np.__version__ == '1.26.4'
    print('Gymnasium', gym.__version__, 'NumPy', np.__version__)
    rows = [json.loads(s) for s in (root / 'results/trials.jsonl').read_text().splitlines()]
    summary = []
    published = {}
    for key in args.only:
        name, variants = CASES[key]
        seeds = get_seeds('holdout')
        assert seeds == list(range(1000, 1050))
        strict_browser = key in ('cart', 'mountain', 'acro')
        resets = []
        env = make_env(name)
        for version in variants:
            ref = next(x for x in reversed(rows) if x['environment'] == name and
                       x['policy_version'] == version and x['seed_range']['split'] == 'holdout'
                       and x['pass_fail'] == 'pass' and len(x['per_episode']) == len(seeds))
            if strict_browser:
                published[key+'-'+version] = [[v['steps'],v['score']] for v in ref['per_episode']]
            agent = make_policy(name, version, action_space=env.action_space, config=ref['config'])
            if version == 'improved' and key == 'mountain':
                from hl_benchmark.policies.mountain_car import MountainCarPolicy
                table = MountainCarPolicy._build_planner(301, 200)
                assert table.shape == (200,301,301)
                assert hashlib.sha256(table.tobytes()).hexdigest() == '4e42c75cc884da82220066c17d0224500d6f00842d8192869433678c349f94d2'
            scores, steps, runs = [], [], []
            errors, correct = [], 0
            for seed, expected in zip(seeds, ref['per_episode']):
                assert expected['seed'] == seed
                env.action_space.seed(seed)
                agent.reset(seed)
                obs, _ = env.reset(seed=seed)
                if strict_browser:
                    state = list(map(float, env.unwrapped.state))
                    if version == variants[0]:
                        resets.append(state)
                    else:
                        assert resets[seed-1000] == state
                score, length, trace = 0., 0, []
                while True:
                    action = agent.act(obs)
                    obs, reward, finished, capped, _ = env.step(action)
                    length += 1
                    score += float(reward)
                    if args.checks and strict_browser:
                        trace.append([int(action), float(reward), *map(float, env.unwrapped.state)])
                    if finished or capped:
                        break
                scores.append(score)
                steps.append(length)
                errors.append(abs(score - expected['score']))
                correct += int(errors[-1] < 1e-6 and length == expected['steps'])
                if args.checks and strict_browser:
                    runs.append(trace)
            record = dict(task=name, version=version, mean=float(np.mean(scores)),
                          reference=ref['score_stats']['mean'], steps=sum(steps),
                          matching=correct, max_error=max(errors))
            summary.append(record)
            print(record, flush=True)
            if args.checks and strict_browser:
                (args.checks / (key+'-'+version+'.json')).write_text(json.dumps(runs, separators=(',', ':')))
            if correct!=len(seeds):
                print('Differences on', [seed for seed,err in zip(seeds,errors) if err>=1e-6])
        env.close()
        if args.write and strict_browser:
            viewer.mkdir(parents=True, exist_ok=True)
            (viewer/(key+'-resets.json')).write_text(json.dumps(resets,separators=(',',':'))+'\n')

    if args.write and all(key in args.only for key in ('cart','mountain','acro')):
        out = Path(__file__).with_name('classic-returns.json')
        out.write_text(json.dumps(published,separators=(',',':'))+'\n')
    if args.checks:
        (args.checks/'summary.json').write_text(json.dumps(summary, indent=2)+'\n')


if __name__ == '__main__':
    main()
