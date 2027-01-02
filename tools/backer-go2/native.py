"""Collect native control and state pairs for the Backer frozen Go2 policy."""
from hashlib import sha256
from pathlib import Path
import json
import platform
import sys

import mujoco
import numpy as np

root = Path(sys.argv[1]).resolve()
dest = Path(sys.argv[2])
dest.mkdir(parents=True, exist_ok=True)

# These digests cover all upstream Python executed below and its model.
pins = {
    'sim_arena.py': '98d813dba5429838f6660119195c100ab888e3168934911dc2e8ec0bb5c9741a',
    'policies/policy_frozen.py': '1254f5079d1ae4a375c65edde8ad53f17ed4c1b9df25cb102cdc97bf583b91c3',
    'assets/unitree_go2/arena_scene.xml': 'f943cf9120a613d9e43ed821e4e2c10af1bb798f5965c70e997d4d08da642d4b',
    'assets/unitree_go2/go2.xml': '50adb09a4365293e2acdaf2010ae35a82b0f09fea18ae51806fef91e310ed04a',
    'results/policy_frozen_holdout.jsonl': '58f051f84d2ec9cb638305edc5cb03fa6cc70ffc5ce78bc9ee7f3fbb65f8c0f1',
}
for path, digest in pins.items():
    if sha256((root / path).read_bytes()).hexdigest() != digest:
        raise ValueError(path)

if mujoco.__version__ != '4.2.0':
    raise RuntimeError('Use MuJoCo 4.2.0')
sys.path.extend([str(root), str(root / 'policies')])
import sim_arena
import policy_frozen

world = sim_arena.Go2Sim2RealArena()
actual_step = mujoco.mj_step
history = np.empty((5000, 31), dtype='<f8')


def capture(m, d):
    global count
    history[count, 19:] = d.ctrl
    actual_step(m, d)
    history[count, :19] = d.qpos
    count += 1


def summary(report):
    del report['telemetry_tail']
    return report


mujoco.mj_step = capture
results = []
archives = [summary(json.loads(row)) for row in
            (root / 'results/policy_frozen_holdout.jsonl').read_text().splitlines()]
for seed in [*range(1000, 1100), *range(2000, 2024)]:
    archive = archives[seed - 1000] if seed < 2000 else None
    regime = 'gauntlet' if seed < 2000 else 'ood_3leg'
    count = 0
    native = summary(world.run_episode(policy_frozen, sim_arena.sample_world(seed, regime=regime)))
    history[:count].tofile(dest / f'{seed}.bin')
    results.append({'native': native, 'archive': archive})
    print(seed, count, archive and archive['pass'], native['pass'], flush=True)
assert len(results) == 124
(dest / 'runs.json').write_text(json.dumps(dict(
    pins=pins,
    host=f'{platform.system()} {platform.machine()}',
    python=platform.python_version(), numpy=np.__version__, mujoco=mujoco.__version__,
    results=results,
)))
