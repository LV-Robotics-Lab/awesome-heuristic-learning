"""Generate private native reference traces directly from the two source tasks."""
import argparse
import csv
import importlib.util
import json
from pathlib import Path
import numpy as np
import gymnasium as gym

from pack import checked, panels


def original(path):
    spec = importlib.util.spec_from_file_location(path.stem,path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def swimmer(env, mod, gain, mode, seed):
    mod.gain[:] = gain
    # The two coefficient removals are specified in extensions/swimmer/USAGE.md.
    mod.gain[:, :dict(steer=0, blind=1, pulse=6)[mode]] = 0
    obs, _ = env.reset(seed=seed)
    data = env.unwrapped.data
    start = np.r_[data.qpos,data.qvel]
    values = np.empty((1000,13),dtype='<f8')
    for t in range(1000):
        action = mod.action(obs,t)
        obs,reward,terminated,truncated,_ = env.step(action)
        values[t,:2] = action
        values[t,2:7] = data.qpos
        values[t,7:12] = data.qvel
        values[t,12] = reward
        assert not terminated and bool(truncated)==(t==999)
    dx,dy = values[-1,2:4]-start[:2]
    return dict(start=start.tolist(),score=values[:,12].sum(),dx=dx,dy=dy,
                max_drift=abs(values[:,3]-start[1]).max()), values


def quadruped(mod, mode, seed):
    result, frames = mod.trial2(seed,mode)
    assert frames.shape==(1001,41) and result[1]==1000
    stats = dict(zip(('score','steps','dx','initial_up','rolls','end_up','end_speed',
                    'forward_m','acquired_s','path_m','before_up','before_speed',
                    'release_up','remaining_return','regain_s'),result))
    stats['start']=frames[0,:23].tolist()
    # Each source row contains the upcoming command. Rewards and updated
    # observations are in the next row. The terminal command is repeated.
    values = np.column_stack([frames[:-1,23:35],frames[1:,:23],frames[1:,35:]])
    return stats, values.astype('<f8',copy=False)


def table(file):
    with file.open(newline='') as f:
        data = csv.DictReader(f)
        return {(int(row['seed']),row['policy']):
                {('score' if k=='return' else k):float(v) for k,v in row.items()
                 if k not in ('seed','policy','steps')} for row in data}


def run(root, dest, limit):
    checked(root)
    dest.mkdir(exist_ok=True,parents=True)
    seeds=panels(root)
    swim=original(root/'extensions/swimmer/policy.py')
    quad=original(root/'methods/quadruped/restart.py')
    env=gym.make('Swimmer-v5')
    gain=swim.gain.copy()
    with (dest/'native.jsonl').open('w') as out:
        for panel, variants in [('holdout',['steer','blind','pulse']),
                                ('replication',['steer','blind','pulse']),
                                ('quad',['continue','recover','ease'])]:
            dog=panel=='quad'
            lab='quad' if dog else 'swim'
            ref=table(root/('supplement/quadruped.csv' if dog else f'extensions/swimmer/{panel}.csv'))
            for i,seed in enumerate(seeds[panel][:limit]):
                for mode in variants:
                    stats, values = (quadruped(quad,mode,seed) if dog
                                     else swimmer(env,swim,gain,mode,seed))
                    assert np.isfinite(values).all()
                    published=ref.get((seed,mode))
                    assert (published is None)==(panel=='holdout' and mode!='steer')
                    record=dict(kind=lab, panel=panel, seed=seed, mode=mode, stats=stats, published=published)
                    out.write(json.dumps(record,allow_nan=False)+'\n')
                    values.tofile(dest/f'{seed}-{mode}.f64')
                print(panel, i+1, seed, flush=True)
                out.flush()
    env.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('private',type=Path)
    parser.add_argument('--limit',type=int,default=40)
    args=parser.parse_args()
    run(args.source.resolve(),args.private.resolve(),args.limit)
