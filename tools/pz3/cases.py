"""PzMNo1 v3. Name distinct test conditions, skipping repeated smoke trials."""
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
PIN = json.loads((HERE / 'pins.json').read_text())
NAMES = dict(jepa_arrange='jepa', jepa_perturb='disturb', airpods_insert='pods',
             rubiks_turn='cube', marker_insert='marker')


def verify(root):
    for name, expected in PIN['files'].items():
        if hashlib.sha256((root / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f'Expected {name} from {PIN["repo"]} at {PIN["sha"]}')


def jobs(root):
    verify(root)
    def case(name, seed, word='JEPA', variant='state', wide=False, push=False):
        task = NAMES[name]
        key = '-'.join([variant, task, str(seed), word, 'kick' if push else 'wide' if wide else 'normal'])
        return dict(task=task, name=name, seed=seed, word=word, revision=variant,
                    wide=wide, push=push, key=key)

    checks = json.loads((root / 'aoi/results/disturbance_comparison.json').read_text())
    for name, pair in checks.items():
        for label, variant in [('continuous','aoi'),('initial_frame','first')]:
            yield case(name, 73, variant=variant, push=True), pair[label]

    def batch(folder, prefix, variant):
        path, = (root / folder).glob(prefix+'*.json')
        report = json.loads(path.read_text())
        for name, task in report['tasks'].items():
            for run in task['runs']:
                yield case(name, run['seed'], report['word'], variant, 'wide' in prefix), run
    for group in ['continuous_rgb_', 'continuous_regression_', 'continuous_wide_']:
        yield from batch('aoi/results', group, 'aoi')
    for group in ['fresh_state_', 'fresh_wide_', 'dev_perturb_', 'fresh_words_BANANA_',
                  'fresh_words_PANDA_', 'fresh_words_THANK_', 'fresh_words_THROWN_']:
        yield from batch('results/final', group, 'state')
