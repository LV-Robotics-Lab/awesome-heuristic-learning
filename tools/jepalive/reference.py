"""Run the two original scorers and check every suspension against native code.

The browser never reads this test file or its output. Only one simulation runs
at a time. A second Python generator receives each current RGB frame, and its
command must equal the command about to enter the unmodified environment.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import sys
from types import CodeType, SimpleNamespace

import mujoco as mj
import numpy as np

from pack import SCENES, digest

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / 'docs/lab/jepalive'
POLICY = '02ed572c1cc00cc78d08e3285ffa4f50e856b7d0dc5f6357c21efe87ff8e0b1f'
TRACKING = '4dc256d095458e9324d03fbf083a57735b7d8c111c27314f7400fc768fcb6fe1'
FORCES = 'a8e0d9d7e9649c3aa0b90b5c6680c013e9febdca9971c48d769fe91999753f32'


def load(intact, trinkle):
    assert mj.__version__ == '3.4.0'
    python = trinkle / 'trinkle/tasks/tabletop'
    for path, sha in [(intact / 'policy.py', POLICY), (intact / 'tracking.csv', FORCES),
                      (python / 'tracking.py', TRACKING)]:
        assert digest(path.read_bytes()) == sha
    sys.path[:0] = [str(intact), str(python)]
    import env
    from evaluate import evaluate
    from tracking import evaluate_reactive

    import tracking, policy
    monitor = sys.monitoring
    tool = monitor.DEBUGGER_ID
    monitor.use_tool_id(tool, 'Unmodified Python controller')
    original = []

    def watch(code):
        if code.co_name.startswith('<'):
            return
        monitor.set_local_events(tool, code, monitor.events.LINE)
        for sub in code.co_consts:
            if isinstance(sub, CodeType):
                watch(sub)

    def visit(code, line):
        original.append(line if code.co_filename.endswith('/policy.py') else -line)

    monitor.register_callback(tool, monitor.events.LINE, visit)
    for fn in (policy.run, policy.ik, policy.pts, policy.loc, tracking.run,
               tracking.SettledLetter.__init__, tracking.SettledLetter.update):
        watch(fn.__code__)

    # The original modules remain imported in the unmodified evaluators.
    # The browser version is compiled separately, in its own namespace.
    sys.modules['js'] = SimpleNamespace(piper_enter=lambda path: None)
    bridge = (LAB / 'bridge.py').read_text()
    bridge = bridge.replace("ROOT = Path('/piper')", 'ROOT = INTACT')
    bridge = bridge.replace("path = ROOT / (name + '.py')",
        "path = (ROOT if name == 'policy' else TRINKLE) / (name + '.py')")
    ns = dict(INTACT=intact, TRINKLE=python)
    exec(compile(bridge, 'bridge.py', 'exec'), ns)
    return env, evaluate, evaluate_reactive, SimpleNamespace(**ns), original


class Array:
    def __init__(self, a):
        self.value = a

    def to_py(self):
        return self.value


def starts(intact, trinkle):
    log = (trinkle / 'validation/holdout.jsonl').read_text().splitlines()
    seeds = {}
    for entry in map(json.loads, log):
        seeds.setdefault((entry['task'], entry['group']), entry)
    with (intact / 'results/trials.csv').open() as file:
        rows = {r['task']: r for r in csv.DictReader(file)
                if r['seed'] == '40100' and r['variant'] == 'rgb'}
    for task in SCENES:
        for group in ('standard', 'shifted', 'intact'):
            if group == 'intact':
                recorded = rows[task]
                assert recorded['policy_sha256'] == POLICY
                seed, expected = int(recorded['seed']), recorded['pass_trial'] == 'True'
            else:
                recorded = seeds[task, group]
                seed, expected = recorded['seed'], recorded['passed']
            for variant in (('reactive', 'scheduled') if task == 'tracking' else ('scheduled',)):
                matched = task != 'tracking' or (variant == 'reactive') == (group != 'intact')
                yield task, seed, group, variant, recorded, expected if matched else None


def run(context, case):
    env, evaluate, evaluate_reactive, bridge, original = context
    native_visits = []
    original.clear()
    task, seed, group, variant, recorded, label = case
    reactive, shifted = variant == 'reactive', group == 'shifted'
    oracle = evaluate_reactive if reactive else evaluate
    events = {}
    actions = hashlib.sha256()

    class Checked(env.Scene):
        def reset(self, seed):
            ctrl = super().reset(seed)
            names = env.MOVED[self.task]
            if shifted:
                rng = np.random.default_rng(seed)
                while True:
                    offset = rng.uniform(-.020, .020, (len(names), 2))
                    if np.max(np.abs(offset)) > .012:
                        break
                for k, name in enumerate(names):
                    j = self.m.joint(name + '_free').qposadr[0]
                    self.d.qpos[j:j+2] = self.m.key_qpos[0, j:j+2] + offset[k]
                mj.mj_forward(self.m, self.d)
            offsets = []
            for name in names:
                j = self.m.joint(name + '_free').qposadr[0]
                offsets.append((self.d.qpos[j:j+2] - self.m.key_qpos[0, j:j+2]) * 1000)
            self.offsets = np.round(offsets, 6).flatten().tolist()
            if group != 'intact':
                assert recorded['start'] == self.offsets
            perturb = json.loads(bridge.reset(task, reactive, seed, shifted, Array(ctrl)))
            np.testing.assert_array_equal(np.round(np.ravel(perturb) * 1000, 6), self.offsets)
            self.frame = None
            self.stopped = False
            self.steps = 0
            self.pixels = None
            return ctrl

        def read(self):
            while True:
                event, data, visits = json.loads(bridge.pull(self.frame))
                self.frame = None
                native_visits.extend(visits)
                events[event] = events.get(event, 0) + 1
                if event in ('look', 'act', 'stop'):
                    return event, data

        def rgb(self, cameras):
            assert self.read()[0] == 'look'
            frames = super().rgb(cameras)
            rgb = frames['head']
            if self.pixels is None:
                # Avoid monitoring events from a second detector invocation.
                self.pixels = rgb.copy()
            self.frame = Array(rgb.ravel())
            return frames

        def step(self, action, ms):
            if not self.stopped:
                event, values = self.read()
                if event == 'stop':
                    self.stopped = True
                else:
                    assert event == 'act'
                    # Strict equality, before clipping or physics.
                    np.testing.assert_array_equal(values, action)
            self.steps += 1
            super().step(action, ms)
            actions.update(self.d.ctrl.astype('<f8').tobytes())

    with Checked(task, seed) as scene:
        result, _ = oracle(scene, seed)
        assert scene.stopped and events['look'] == len(result['rgb_times'])
        if group == 'intact' and label is not None:
            assert json.loads(recorded['initial_mm']) == result['initial_mm']
            assert json.loads(recorded['rgb_times']) == result['rgb_times']
        times = result['rgb_times']
        if original != native_visits:
            k = next((k for k, (x, y) in enumerate(zip(original, native_visits)) if x != y),
                     min(len(original), len(native_visits)))
            raise AssertionError((k, original[k-4:k+5], native_visits[k-4:k+5],
                                  len(original), len(native_visits)))
        masks = [int(np.count_nonzero(m)) for m in bridge.policy.pts(scene.pixels)]
        return {
            'task': task, 'seed': seed, 'revision': variant, 'group': group, 'published': label,
            'offsets_mm': scene.offsets,
            'native': {
                'verdict': result['pass_trial'], 'steps': scene.steps,
                'first_masks_px': masks, 'line_visits': len(original),
                'line_sha256': digest(np.asarray(original, dtype='<i2').tobytes()), 'rgb_count': len(times),
                'rgb_centiseconds_sha256': digest(np.rint(np.asarray(times)*100).astype('<u2').tobytes()),
                'triggers_s': result.get('trigger_s', []), 'cycles': result['cycles'],
                'end': result['end'], 'error': result['error'], 'events': events,
                'controls_sha256': actions.hexdigest()
            }
        }


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('intact', type=Path)
    parser.add_argument('trinkle', type=Path)
    parser.add_argument('--task', choices=SCENES)
    parser.add_argument('--seed', type=int)
    parser.add_argument('--revision', choices=('reactive', 'scheduled'))
    options = parser.parse_args()
    intact, trinkle = options.intact.resolve(), options.trinkle.resolve()
    for task, sha in SCENES.items():
        assert digest((intact / (task + '.xml')).read_bytes()) == sha
    context = load(intact, trinkle)
    for case in starts(intact, trinkle):
        if options.task and options.task != case[0]:
            continue
        if options.seed and options.seed != case[1]:
            continue
        if options.revision and options.revision != case[3]:
            continue
        print(json.dumps(run(context, case), separators=(',', ':')), flush=True)
