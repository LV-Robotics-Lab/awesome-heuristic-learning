"""Fresh OpenGL reruns using the release's bench.Experiment, RGB adapter and judges."""
import sys, json, gzip, hashlib, random, os
from pathlib import Path

root = Path(sys.argv[1]).resolve() / 'five'
for path, expected in json.loads(Path(__file__).with_name('sources.json').read_text()).items():
    assert hashlib.sha256((root.parent / path).read_bytes()).hexdigest() == expected, path
sys.path.insert(0, str(root))
import numpy as np
import cv2, mujoco
from bench import Camera, Experiment, TASKS
from isolated import Worker

cv2.setNumThreads(1)
cv2.ocl.setUseOpenCL(False)
assert (mujoco.__version__, np.__version__, cv2.__version__) == ('4.2.0','2.6.0','5.1.0')
def sample():
    """A diagnostic subsample. Deliberately independent of the recorded scores."""
    rng = random.Random(4050)
    for task in TASKS:
        for shift in (False, True):
            name = task + ('-ood' if shift else '-standard')
            # Draw 50 distinct positions before reading this cell's file.
            indices = sorted(rng.sample(range(5000), 50))
            wanted = set(indices)
            with gzip.open(root / 'evidence' / 'primary' / (name+'.jsonl.gz')) as f:
                for i, line in enumerate(f):
                    if i in wanted:
                        row = json.loads(line)
                        assert i == row['index']
                        yield task, shift, row['seed'], 'release'


def suite():
    for task in TASKS:
        for shift in (False, True):
            name = task + ('-ood' if shift else '-standard')
            with gzip.open(root / 'evidence' / 'primary' / (name+'.jsonl.gz')) as f:
                first = json.loads(next(f))['seed']
            yield task, shift, first, 'release'
            yield task, shift, 1, 'release'
    yield 'shoves', False, 5765513359403292, 'release'
    for revision in ('once','rescan'):
        for shifted in (False, True):
            for task in ('shoves','letters','cube'):
                yield task, shifted, 1, revision

paths = {'release':'policy.py','once':'history/01_once.py','rescan':'history/02_rescan.py'}
if __name__ == '__main__':
    cam = Camera()
    try:
        trials = sample if os.environ.get('SAMPLE') == '1' else suite
        for task, shifted, seed, rev in trials():
            with Worker(root/paths[rev], in_process=True) as w:
                exp = Experiment(task, shifted, seed, cam, capture=True)
                row = exp.run(w)
                row.update(revision=rev, actions=exp.actions, frames=exp.views)
                print(json.dumps(row, separators=(',',':')), flush=True)
                print(task, int(shifted), seed, rev, row['ok'], row['moves'], row['views'], file=sys.stderr)
    finally:
        cam.close()
