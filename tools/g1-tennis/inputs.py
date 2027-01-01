"""Save reference observations *outside* the site for the cross-runtime check.

Run with the upstream repository and a scratch output directory as arguments.
The upstream policy, environment, and official grader execute as distributed.
Only the policy loader is decorated so we can copy what crosses its interface.
"""
from pathlib import Path
from copy import deepcopy
import argparse
import gzip
import json
import sys

import mujoco
import numpy as np


def convert(obj):
    if isinstance(obj, np.ndarray):
        return {'nd': obj.tolist(), 'dtype': obj.dtype.str}
    if isinstance(obj, np.generic):
        return obj.item()
    raise TypeError(type(obj))


def record(module, count):
    load = module.load_policy_latent
    players = []

    def wrap(path):
        policy = load(path)
        reset, act = policy.reset, policy.act
        turns = []
        player = dict(turns=turns)
        players.append(player)

        def start(obs, info):
            player['initial'] = deepcopy(obs)
            player['info'] = deepcopy(info)
            return reset(obs, info)

        def step(obs, tick):
            watched = tick < count
            if watched:
                sample = deepcopy(obs)
            raw = act(obs, tick)
            if watched:
                assert len(turns) == tick
                turns.append((sample, np.asarray(raw, dtype=np.float64).reshape(29).copy()))
            return raw

        policy.reset, policy.act = start, step
        return policy

    module.load_policy_latent = wrap
    return load, players


def capture(single, dual, path, mode, seed, count):
    module = dual if mode == 'dual' else single
    load, players = record(module, count)
    try:
        if module is dual:
            grade = module.DualG1SelfPlayArena().run_rally(path, path, seed=seed, max_steps=4000)
        else:
            grade = single.evaluate_latent_inproc(path, [seed])['episodes'][0]
            assert grade.get('metrics'), grade
    finally:
        module.load_policy_latent = load
    assert len(players) == (2 if mode == 'dual' else 1) and all(p['turns'] for p in players)
    return dict(mode=mode, seed=seed, variant=path.stem.split('_')[1], players=players,
                native=grade, numpy=np.__version__, mujoco=mujoco.__version__, python=sys.version)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('root', type=Path)
    ap.add_argument('out', type=Path)
    ap.add_argument('--ticks', type=int, default=4000)
    args = ap.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    sys.path.insert(0, str(args.root.resolve()))
    from env import tennis_env, selfplay_arena
    for path in sorted(args.root.resolve().glob('policies/champion_*.py')):
        for mode, seed in [('single', 4000), ('dual', 5009)]:
            tag = f"{path.stem.split('_')[1]}-{seed}"
            dest = args.out / (tag + '.json.gz')
            if dest.exists():
                continue
            data = capture(tennis_env, selfplay_arena, path, mode, seed, args.ticks)
            raw = json.dumps(data, default=convert, allow_nan=False, separators=(',', ':')).encode()
            dest.write_bytes(gzip.compress(raw, compresslevel=1, mtime=0))
            print(tag, [len(p['turns']) for p in data['players']], len(raw), flush=True)


if __name__ == '__main__':
    main()
