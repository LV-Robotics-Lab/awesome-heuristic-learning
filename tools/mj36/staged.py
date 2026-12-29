"""Record the original staged tree planner without changing actions or scores.

A trace directory, when requested, stays outside the website. The simulator
receives only the initial state, gait parameters and a PCG64 initialization.
"""
import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import sys

import gymnasium as gym
import mujoco
import numpy as np


HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / 'docs/lab/envpool'
NAME = 'mpc-staged-tree-asym-pd-cpg'
SOURCE = 'b46cfd59a7cd0770229e98dd16e37db8fe2a3168dda97b4d83e7a1bfcae29fa5'
RANGE = range(100, 105)


def original(folder):
    path = folder / 'mujoco/halfcheetah/heuristic_halfcheetah_v5.py'
    assert sha256(path.read_bytes()).hexdigest() == SOURCE
    spec = importlib.util.spec_from_file_location('staged_original', path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def draw_state(seed):
    pcg = np.random.default_rng(seed+333).bit_generator
    assert pcg.state['bit_generator'] == 'PCG64'
    return [str(pcg.state['state'][k]) for k in ('state', 'inc')]


def write(path, text, regenerate):
    if regenerate:
        path.write_text(text)
    else:
        assert path.read_text() == text, path


def record(seed, script, start, trace, limit):
    # Observe what the original planner scores. Each real step stores a
    # (509 + 8 × 125)-value score vector and the 24-value Gym transition.
    make = gym.make
    first = script.score_first_actions_with_baseline_tail_batch
    second = script.score_actions_from_states_with_baseline_tail_batch
    batch = script.step_model_env_batch
    actions = []
    scores = []
    state = {}
    calls = 0

    def first_hook(*args):
        nonlocal calls
        assert calls % 29 == 0
        state['inputs'] = np.copy(args[3])
        state['first'] = first(*args)
        return state['first']

    def second_hook(*args):
        state['second'] = second(*args)
        return state['second']

    def batch_hook(*args):
        nonlocal calls
        result = batch(*args)
        if calls % 29 == 14:
            state['top'] = args[-1].copy()
            state['first_reward'] = result[1].copy()
        calls += 1
        return result

    class Monitor(gym.Wrapper):
        def __init__(self, *args, **kwargs):
            super().__init__(make(*args, **kwargs))
            assert Path(self.unwrapped.fullpath).read_bytes() == (WEB/'cheetah.xml.txt').read_bytes()

        def reset(self, **kwargs):
            result = super().reset(**kwargs)
            d = self.unwrapped.data
            assert [*d.qpos, *d.qvel] == start
            return result

        def step(self, action):
            score = state['second'].reshape(8, 125) + state['first_reward'][:, None]
            assert action.dtype == np.float32
            assert np.array_equal(action, state['top'][np.argmax(score)//125].astype('f'))
            assert state['first'].shape == (509,) and score.shape == (8, 125)
            result = super().step(action)
            obs, reward, terminated, ended, info = result
            assert not terminated and ended == (len(actions) == 999)
            actions.append(np.asarray([*action, reward, *obs], dtype='<f8'))
            scores.append(np.concatenate((state['first'], score.ravel())))
            if trace and len(actions) == 1:
                state['inputs'].astype('<f8').tofile(trace / f'inputs-{seed}.bin')
            # Short diagnostics stop after a complete action. Full reference
            # checks always use the unmodified termination condition.
            if limit and len(actions) == limit:
                return obs, reward, terminated, True, info
            return result

    gym.make = Monitor
    script.score_first_actions_with_baseline_tail_batch = first_hook
    script.score_actions_from_states_with_baseline_tail_batch = second_hook
    script.step_model_env_batch = batch_hook
    try:
        total = script.rollout(NAME, seed)
    finally:
        gym.make = make
        script.score_first_actions_with_baseline_tail_batch = first
        script.score_actions_from_states_with_baseline_tail_batch = second
        script.step_model_env_batch = batch
    steps = np.asarray(actions, dtype='<f8')
    plans = np.asarray(scores, dtype='<f8')
    assert calls == 29*len(actions)
    assert steps.shape == (limit or 1000, 24)
    assert plans.shape == (len(steps), 1509)
    assert np.isfinite(plans).all() and np.isfinite(steps).all()
    if trace:
        steps.tofile(trace / f'steps-{seed}.bin')
        plans.tofile(trace / f'scores-{seed}.bin')
    return dict(seed=seed, steps=len(steps), score=total, sha256=sha256(steps.tobytes()).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--init', action='store_true', help='Only check PCG64 initialization')
    parser.add_argument('--trace', type=Path)
    parser.add_argument('--seed', type=int, choices=list(RANGE))
    parser.add_argument('--limit', type=int)
    args = parser.parse_args()
    assert (gym.__version__, mujoco.__version__, np.__version__) == ('1.2.3', '3.6.0', '2.2.6')
    script = original(args.root.resolve())
    base = json.loads((WEB/'cheetah.json').read_text())
    assert base['raw'] == script.ASYM_PD_CPG_RAW.tolist()
    rng = [draw_state(n) for n in RANGE]
    write(WEB/'planner.json', json.dumps(rng, indent=2)+'\n', args.write)
    if args.init:
        return
    if args.trace:
        args.trace.mkdir(exist_ok=True, parents=True)
    results = []
    for s in ([args.seed] if args.seed else RANGE):
        row = record(s, script, base['resets'][s-100], args.trace, args.limit)
        results.append(row)
        print(json.dumps(row), flush=True)
    if not args.seed and not args.limit:
        print('Mean', np.mean([row['score'] for row in results]))
        write(HERE/'staged.json', json.dumps(results, indent=2)+'\n', args.write)


if __name__ == '__main__':
    main()
