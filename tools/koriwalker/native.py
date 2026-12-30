"""Recompute the Walker panels with Gymnasium. Generate no demonstration tracks."""
import argparse
import csv
import hashlib
import inspect
import json
from pathlib import Path

import Box2D
import gymnasium as gym
import numpy as np
from gymnasium.envs.box2d import bipedal_walker as bw

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'docs/lab/koriwalker'
REV = '1eee18e784b768a96a762386da5f245502f4fa72'
PANELS = {
    'holdout': 'd0a4330945f99c30f33f05ca726803635e055595e63f69fe27feb0d246226822',
    'replication': 'cc94f0733d6a5271fe0c3e8d661b95eadbd89a023730f77a6bed64314467c242',
}
SOURCES = {
    'policy.py.txt': '3fc090b1aae46eeab356cbb180399f8fe12ac655633c9f95c0cf55e342582479',
    'gym.py.txt': '18d52dcb793ed0221aac861c6f3be7103d1195ff628040c3d90811f8218354dd',
    'Policy-LICENSE.txt': '05d2a1c0a0a281fa9548b0b6a2738b5f1c6d5827d02ce155d2049ffaef1cb36b',
    'Gymnasium-LICENSE.txt': '7dacaa9772e856aee6943b32ef663d3634d91d72ec7bbc74d136943673f91e18',
}


def check(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Expected sha256 {expected}')
    return data


def prepare(repo, write):
    from importlib.metadata import distribution
    assert gym.__version__ == '1.4.0' and Box2D.__version__ == '2.3.10'
    check(Path(bw.__file__).read_bytes(), '54f806993ca792e84273588edd4d57d5f90d1f7537e339c08531c49fcf610368')
    folder = repo/'extensions/locomotion'
    files = {
        'policy.py.txt': (folder/'biped_policy.py').read_bytes(),
        'gym.py.txt': inspect.getsource(bw.BipedalWalkerHeuristics).encode(),
        'Policy-LICENSE.txt': (repo/'LICENSE').read_bytes(),
        'Gymnasium-LICENSE.txt': distribution('gymnasium').read_text('licenses/LICENSE').encode(),
    }
    for name, data in files.items():
        check(data, SOURCES[name])
    original = {}
    exec(files['policy.py.txt'], original)
    seeds, rows = {}, {}
    for panel, sha in PANELS.items():
        data = check((folder/f'{panel}_box.csv').read_bytes(), sha)
        seeds[panel] = {}
        for row in csv.DictReader(data.decode().splitlines()):
            seed = int(row['seed'])
            state = np.random.PCG64(seed).state['state']
            seeds[panel][seed] = [str(state['state']), str(state['inc'])]
            if row['policy'] != 'catch':
                rows[(seed, row['policy'])] = row
        assert len(seeds[panel]) == 40
    assert len(rows) == 200
    streams = {panel: list(batch.items()) for panel, batch in seeds.items()}
    files['seeds.json'] = (json.dumps(streams, separators=(',', ':')) + '\n').encode()
    for name, data in files.items():
        if write:
            (DEST/name).write_bytes(data)
        elif (DEST/name).read_bytes() != data:
            raise ValueError(f'{name} does not match its source')
    return seeds, rows, original


def episode(seed, policy, original):
    env = gym.make('BipedalWalker-v3')
    obs, _ = env.reset(seed=seed)
    p = original['PARAMS'].copy()
    if policy == 'nofoot':
        p[16] = p[17] = 0
    actor = bw.BipedalWalkerHeuristics() if policy == 'gym' else original['Step'](p)
    hull = env.unwrapped.hull
    x0 = hull.position.x
    effort = 0
    score = 0.
    trace = np.zeros((1601, 32), dtype='<f8')
    trace[0, :24] = obs
    trace[0, 29] = x0
    for t in range(1, 1601):
        a = actor.step_heuristic(obs)
        obs, reward, done, limit, _ = env.step(a)
        score += float(reward)
        effort += np.abs(a).sum()
        trace[t, :24] = obs
        trace[t, 24:28] = a
        trace[t, 28:] = reward, hull.position.x, score, effort*.028
        if done or limit:
            break
    fall = bool(env.unwrapped.game_over or hull.position.x < 0)
    finish = hull.position.x > (bw.TERRAIN_LENGTH - bw.TERRAIN_GRASS) * bw.TERRAIN_STEP
    dx = hull.position.x - x0
    env.close()
    return {
        'steps': t, 'return': score, 'dx': dx,
        'fall': fall, 'finish': finish, 'effort': str(effort*.028),
    }, trace[:t+1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', type=Path, help=f'Heuristic Learning Experiments at {REV}')
    parser.add_argument('output', type=Path, help='temporary folder outside the website')
    parser.add_argument('--write', action='store_true', help='refresh the pinned source, licenses and reset seeds')
    parser.add_argument('--limit', type=int, default=80, help='first n seeds for a quick smoke test')
    args = parser.parse_args()
    seeds, archive, original = prepare(args.repo, args.write)
    args.output.mkdir(parents=True, exist_ok=True)
    print('Gymnasium', gym.__version__, 'Box2D', Box2D.__version__, 'NumPy', np.__version__)
    count = matches = compared = 0
    with (args.output/'episodes.jsonl').open('w') as handle:
        for panel, batch in seeds.items():
            for seed in batch:
                if count >= args.limit:
                    break
                count += 1
                for policy in ['feedback', 'nofoot', 'gym']:
                    expected = archive.get((seed, policy))
                    stats, trace = episode(seed, policy, original)
                    if expected:
                        compared += 1
                        if all(str(v) == expected[key] for key, v in stats.items()):
                            matches += 1
                        else:
                            print('Diff', seed, policy, stats, expected)
                    trace.tofile(args.output/f'{seed}-{policy}.f64')
                    record = dict(seed=seed, policy=policy, panel=panel, native=stats, expected=expected)
                    print(json.dumps(record), file=handle, flush=True)
                print(count, 'seeds', matches, '/', compared, 'archived rows exact', flush=True)


if __name__ == '__main__':
    main()
