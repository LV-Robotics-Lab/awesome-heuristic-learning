"""Run verified Python programs against native EnvPool, one instance at a time."""
import argparse
from contextlib import contextmanager
import hashlib
import importlib
import json
from pathlib import Path
import sys
import tempfile

import envpool
import numpy as np

from prepare import cohorts, gather, TASKS, sha

@contextmanager
def actor(project, timed):
    bundle = gather(project)
    files = bundle['timed' if timed else 'quality']
    with tempfile.TemporaryDirectory() as tmp:
        for name, path in files.items():
            (Path(tmp) / name).write_text(bundle['source'][path])
        sys.path.insert(0, tmp)
        try:
            yield importlib.import_module('dispatch').make_policy
        finally:
            sys.path.remove(tmp)
            for name in files:
                if name.endswith('.py'):
                    sys.modules.pop(name[:-3], None)

def key(task, kind, index):
    return f'{task}-{kind}-{index}'

def cases(project, kind, group, indices, misses):
    seeds, rows, normal, sync = cohorts(project)
    if kind == 'quality':
        for task in group:
            tests = [r for r in rows if r['task'] == task]
            for i, r in enumerate(tests, 1):
                if i in indices or misses and r['any'] == 'False':
                    yield task, i, int(r['seed']), r
    elif 'Basketball' in group:
        for i, r in enumerate(sync if kind == 'timed' else normal, 1):
            if i in indices:
                yield 'Basketball', i, int(r['seed']), r

def run_case(task, i, kind, seed, expected, make_policy, dest):
    name = key(task, kind, i)
    env = envpool.make_gymnasium('MetaWorld/' + task + '-v3', num_envs=1, num_threads=1,
                                 seed=[seed], render_mode='rgb_array', render_width=384, render_height=384)
    assert list(env.config['env_seed']) == [seed]
    timeline, commands, successes, images, marks = [], [], [], [], []
    release = None
    estimates = {}
    def grab(camera=0, reason='policy'):
        rgb = env.render(env_ids=np.array([0], np.int32), camera_id=int(camera))[0].copy()
        assert rgb.shape == (384, 384, 3)
        buf = rgb.tobytes()
        digest = sha(buf)
        images.append(dict(k=len(commands), camera=int(camera), reason=reason, sha=digest))
        # Save private inputs for an isolated sensor comparison, never for the live runner.
        path = dest / (digest + '.rgb')
        if not path.exists():
            path.write_bytes(buf)
        return rgb
    def profile(frame, event, value):
        if event != 'return':
            return
        fn, module = frame.f_code.co_name, frame.f_globals.get('__name__')
        if (fn, module) in {('tip', 'tip_geometry'), ('cap', 'override_stickpull')}:
            estimates.setdefault(len(commands), {})[fn] = None if value is None else np.asarray(value).tolist()
        if value is not None and fn == 'locate' and module == 'policy':
            marks.append([len(commands), [np.asarray(x).tolist() for x in value]])
    try:
        obs, _ = env.reset()
        timeline.append(obs[0, :18].copy())
        policy = make_policy(task)
        stream = policy.actions(grab)
        for t in range(1, 501):
            sys.setprofile(profile)
            try:
                action = next(stream)
            finally:
                sys.setprofile(None)
            if kind != 'quality' and t > 1 and commands[-1][3] > 0 and action[3] < 0:
                release = t
                grab(4, 'release')
            commands.append(action.copy())
            obs, reward, term, trunc, info = env.step(action[None])
            timeline.append(obs[0, :18].copy())
            successes.append(bool(info['success'][0]))
            assert bool(term[0] or trunc[0]) == (t == 500)
        if kind != 'quality':
            grab(4, 'end')
        actions = np.asarray(commands, dtype='<f4')
        action_sha = sha(actions.tobytes())
        first = successes.index(True) + 1 if any(successes) else None
        last = successes[-1]
        success = any(successes)
        author = dict(first=int(expected['first'] or 0) or None,
                      last=str(expected.get('last', expected.get('final'))) == 'True',
                      any=str(expected['any']) == 'True', action=expected['actions_sha256'])
        assert not policy.last_error, policy.last_error
        actions.tofile(dest / (name + '.f32'))
        np.asarray(timeline, dtype='<f8').tofile(dest / (name + '.f64'))
        ticks = [j+1 for j, ok in enumerate(successes) if ok]
        observed = dict(first=first, any=success, last=last, action=action_sha)
        return dict(task=task, kind=kind, index=i, seed=seed, images=images, marks=marks, ticks=ticks,
                    release=release, author=author, native=observed, exact=author == observed, estimates=estimates)
    finally:
        env.close()

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('project', type=Path)
    cli.add_argument('output', type=Path, help='Private scratch directory outside the served site')
    cli.add_argument('--indices', default='1,2,3,250,500')
    cli.add_argument('--tasks', default=','.join(TASKS))
    cli.add_argument('--kinds', default='quality,paired,timed')
    cli.add_argument('--skip-misses', action='store_true')
    cli.add_argument('--select', type=Path, help='Optional CSV with task, group, trial columns')
    args = cli.parse_args()
    chosen = None
    if args.select:
        import csv
        with args.select.open() as src:
            chosen = {(r['task'],r['group'],int(r['trial'])) for r in csv.DictReader(src)}
    print('EnvPool', envpool.__version__, 'NumPy', np.__version__, flush=True)
    assert envpool.__version__ == '1.4.0' and np.__version__ == '2.6.0'
    args.output.mkdir(exist_ok=True, parents=True)
    with (args.output / 'reference.jsonl').open('w') as log:
        for phase in args.kinds.split(','):
            with actor(args.project, phase == 'timed') as make:
                for task, i, seed, expected in cases(args.project, phase, args.tasks.split(','),
                                                     range(1,501) if chosen else set(map(int, args.indices.split(','))), not args.skip_misses):
                    if chosen and (task,phase,i) not in chosen:
                        continue
                    row = run_case(task, i, phase, seed, expected, make, args.output)
                    print(json.dumps(row, separators=(',', ':')), file=log, flush=True)
                    print(task, i, phase, len(row['images']), row['native']['first'], row['native']['last'],
                          row['release'], 'exact' if row['exact'] else 'differs', flush=True)
