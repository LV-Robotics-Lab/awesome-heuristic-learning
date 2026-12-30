"""Diagnostic for trial 1372 only. Does the native rig follow the same commands?"""
import json
import sys
from pathlib import Path

from native import Experiment

seed = 5765513359403292
out = Path(sys.argv[2])
for backend in ('native', 'auto', 'software'):
    runs = (json.loads(line) for line in (out/(backend+'.jsonl')).read_text().splitlines())
    row = next(r for r in runs if int(r.get('result',r)['seed']) == seed)
    actions = row['actions']
    if backend == 'native':
        native = actions
    diff = next(([i+1, *[b-a for a,b in zip(x[1:],y[1:])]]
                 for i,(x,y) in enumerate(zip(native,actions))
                 if any(abs(b-a)>1e-9 for a,b in zip(x[1:],y[1:]))),None)
    env = Experiment('shoves', False, seed, None)
    for start, *arguments in actions:
        assert abs(start - (env.d.time-env.start)) < 1e-9
        env.move(*arguments)
    env.settle()
    score = env.judge.score()
    print(json.dumps(dict(backend=backend, native_physics=True, observed_moves=len(actions),
                          first_delta=diff, score=score, forbidden=bool(env.collision),
                          penetration_mm=env.deepest*1e3)))
