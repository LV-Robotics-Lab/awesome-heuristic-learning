"""Exercise the 286 B hammer formula on the gallery fixtures and a separate seed range."""
import csv
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys
import gymnasium as gym
import gymnasium_robotics
import numpy as np

SOURCE = Path(__file__).resolve().parents[2] / 'docs/lab/adroit/pulse.py.txt'
DIGEST = '05f2eeb73d27cbe8f4f321302c040a4148a04c23f43083939fdcc5e4b47a02d0'


def measure(f, env, seed):
    x, _ = env.reset(seed=seed)
    flags = []
    total = 0.0
    for tick in range(200):
        action = np.asarray(f(tick, x), dtype=np.float32).clip(-1, 1)
        assert action.shape == env.action_space.shape
        x, reward, ended, truncated, info = env.step(action)
        assert not ended and truncated == (tick == 199)
        flags.append(int(info["success"]))
        total += reward
    return dict(seed=seed, first=flags.index(1)+1 if any(flags) else -1,
                success_steps=sum(flags), last=flags[-1], over25=int(sum(flags)>25),
                reward=float(total))


def run(dest):
    assert sha256(SOURCE.read_bytes()).hexdigest() == DIGEST
    actor = runpy.run_path(str(SOURCE))["f"]
    gym.register_envs(gymnasium_robotics)
    env = gym.make("AdroitHandHammer-v2")
    try:
        with dest.open('w', newline='') as output:
            writer = csv.DictWriter(output, fieldnames=['seed','first','success_steps','last','over25','reward'], lineterminator='\n')
            writer.writeheader()
            for start, n in [(10000,64), (0,1024)]:
                cases = [measure(actor, env, i) for i in range(start,start+n)]
                writer.writerows(cases)
                print(start, n, sum(r["last"] for r in cases), sum(r["over25"] for r in cases),flush=True)
    finally:
        env.close()


def compare(dest, results):
    with dest.open() as file:
        gold = {int(row['seed']):row for row in csv.DictReader(file)}
    seen = set()
    delta = 0.0
    with results.open() as file:
        for line in file:
            row=json.loads(line)
            if row['mode']!='pulse':
                continue
            seed=row['seed']
            assert seed not in seen
            seen.add(seed)
            ref=gold[seed]
            assert all(int(ref[k])==row[k] for k in ('first','success_steps','last','over25'))
            delta=max(delta,abs(float(ref['reward'])-row['return']))
            assert row['gates']==1000 and row['physics']==1000
    assert seen == set(range(10000,10064))
    print(len(seen), delta)


if __name__=='__main__':
    dest=Path(sys.argv[1])
    if len(sys.argv)>2:
        compare(dest,Path(sys.argv[2]))
    else:
        run(dest)
