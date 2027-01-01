"""Verify the pinned inputs, record native rollout calls and check line stepping."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys
from urllib.request import urlopen

import numpy as np

LAB = Path(__file__).resolve().parents[2] / 'docs/lab/classic/luoject'
UPSTREAM = ('https://raw.githubusercontent.com/Luoject/software_as_llm/'
            '91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/')
RELEASE = 'HS_checkpoints/heuristic_lunar_lander_best.json'
RESULTS = 'HS_checkpoints/final_evaluation.json'


def check_sources(directory):
    manifest = json.loads((LAB/'files.json').read_text())
    manifest[RESULTS] = {'bytes': 920,
                         'sha': '6cc4ae6553c434201e601f67727d8300ea711600c7b3560811e04f5455ce8fcb'}
    for name, item in manifest.items():
        file = directory/name
        if not file.exists():
            with urlopen(UPSTREAM + name, timeout=30) as response:
                raw = response.read(item['bytes']+1)
            file.parent.mkdir(exist_ok=True, parents=True)
            if len(raw) != item['bytes'] or sha256(raw).hexdigest() != item['sha']:
                raise ValueError(f'Unexpected download for {file}')
            file.write_bytes(raw)
        data = file.read_bytes()
        if len(data) != item['bytes'] or sha256(data).hexdigest() != item['sha']:
            raise ValueError(f'Unexpected source for {file}')


def reference(engine, policy, evaluate, raw, seed):
    """No edits, including to the environment factory and terminal test."""
    capture = []
    reset = engine.NumpyLunarLander.reset.__code__
    action = policy.select_action.__code__
    step = engine.NumpyLunarLander.step.__code__

    def trace(frame, event, result):
        code = frame.f_code
        if code not in (action, step, reset):
            return None
        if event == 'return':
            loc = frame.f_locals
            if code is reset:
                capture.append({'state': result.tolist()})
            elif code is action:
                capture.append({'action': result, 'scores': loc['scores'].tolist(),
                                'tilt': float(loc['tilt_cmd']), 'thrust': float(loc['thrust_cmd'])})
            elif code is step:
                state, reward, done, _ = result
                capture[-1].update(state=state.tolist(), reward=reward, done=bool(done))
        return trace

    sys.settrace(trace)
    try:
        score, ok = evaluate.rollout(raw, seed)
    finally:
        sys.settrace(None)
    if (score, ok) != evaluate.rollout(raw, seed):
        raise ValueError('The unprobed rollout did not match')
    if not capture[-1]['done'] or any(item['done'] for item in capture[1:-1]):
        raise ValueError('Unexpected termination')
    return dict(seed=seed, score=score, ok=bool(ok), frames=capture,
                params=policy.params_to_dict(policy.raw_to_params(raw)))


def verify_trace(flight, ref):
    assert flight.state == ref['frames'][0]['state']
    assert flight.params == ref['params']
    counts = Counter()
    old_state = flight.state
    while not flight.done:
        file, line = flight.next_line()
        _, _, stack, _ = flight.events[-1]
        assert stack[0] == 'rollout'
        counts['.'.join(stack)] += 1
        if file == 'hl_env.py' and line == 117:
            old_state = ref['frames'][flight.step]['state']
        assert old_state == flight.state, (file, line, flight.step)
        if file == 'hl_eval.py' and line == 36:
            sample = ref['frames'][flight.step+1]
            for attr in ('action', 'scores', 'tilt', 'thrust'):
                assert getattr(flight, attr) == sample[attr], (flight.seed, flight.step, attr)
        if file == 'hl_eval.py' and line == 37:
            assert flight.events[-1][-1] == ref['frames'][flight.step]['reward']
    assert (flight.score, flight.success) == (ref['score'], ref['ok'])
    assert flight.step+1 == len(ref['frames'])
    assert set(counts) == {'rollout', 'rollout.select_action', 'rollout.step', 'rollout.step._shaping'}
    return counts


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path, help='Directory for verified upstream inputs')
    ap.add_argument('out', type=Path, help='Native reference JSON for browser.mjs')
    args = ap.parse_args()
    source = args.source.resolve()
    check_sources(source)
    sys.path.insert(0, str(source))
    import heuristic_lunar_lander as policy
    import hl_env
    import hl_eval

    assert hl_env.backend_name() == 'numpy_fallback', 'Use a clean NumPy-only environment'
    reported = json.loads((source/RESULTS).read_text())
    native = []
    parameters = [policy.load_raw(source/RELEASE), policy.default_raw()]
    for initial, raw in enumerate(parameters):
        for i in range(30):
            run = reference(hl_env, policy, hl_eval, raw, 10999 + 17*i)
            run['initial'] = bool(initial)
            run['reported'] = None if initial else reported['returns'][i]
            native.append(run)
        group = native[-30:]
        scores = [r['score'] for r in group]
        print('initial' if initial else 'released', f"{sum(r['ok'] for r in group)}/30",
              f"mean={np.mean(scores):.10f}", f"min={min(scores):.10f}",
              f"steps={sum(len(r['frames'])-1 for r in group)}")
        if not initial:
            print('Maximum difference from released sequence',
                  max(abs(r['reported']-r['score']) for r in group))
    bridge = runpy.run_path(str(LAB/'bridge.py'))
    counts = Counter()
    for ref in native:
        flight = bridge['Flight'](ref['seed'], parameters[ref['initial']])
        counts.update(verify_trace(flight, ref))
    print('Calls', counts)
    args.out.write_text(json.dumps(dict(python=sys.version.split()[0], numpy=np.__version__,
                                        counts=counts, runs=native), allow_nan=False))


if __name__ == '__main__':
    main()
