"""Capture digests from the unmodified HalfCheetah comparison entry points."""
import csv
from hashlib import sha256
import inspect
import json
from pathlib import Path
import sys
from unittest.mock import patch

import envpool
import gymnasium as gym
import mujoco
import numpy as np

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1]/'docs/lab/envpool'
root = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(root/'env'))
import halfcheetah as run
import lbg_halfcheetah as old

assert (gym.__version__, mujoco.__version__, np.__version__, envpool.__version__) == (
    '1.2.3', '3.6.0', '2.2.6', '1.4.0')
assert sha256((root/'env/lbg_halfcheetah.py').read_bytes()).hexdigest() == (
    'b46cfd59a7cd0770229e98dd16e37db8fe2a3168dda97b4d83e7a1bfcae29fa5')
assert inspect.getsource(run.HalfCheetah) == (WEB/'cheetah.py.txt').read_text()
make = gym.make


class Observer(gym.Wrapper):
    """Observe only the reset and what crosses Gymnasium's step boundary."""
    def __init__(self, *args, **kwargs):
        super().__init__(make(*args, **kwargs))
        assert Path(self.unwrapped.fullpath).read_bytes() == (WEB/'cheetah.xml.txt').read_bytes()
        self.count = 0
        self.trace = sha256()
        records.append(self)

    def reset(self, **kwargs):
        out = super().reset(**kwargs)
        d = self.unwrapped.data
        self.start = [*d.qpos.tolist(), *d.qvel.tolist()]
        return out

    def step(self, action):
        assert action.dtype == np.float32 and action.shape == (6,)
        result = super().step(action)
        obs, reward, terminated, timeout, _ = result
        self.count += 1
        assert obs.shape == (17,) and not terminated and timeout == (self.count == 1000)
        row = np.array([*action, reward, *obs], dtype='<f8')
        assert np.isfinite(row).all()
        self.trace.update(row.tobytes())
        return result


replays = []
initial = []
with patch.object(gym, 'make', Observer):
    with (root/'results/halfcheetah.csv').open() as src:
        for row in csv.DictReader(src):
            seed = int(row['seed'])
            assert seed == 100+len(initial)
            records = []
            for key, policy, source in [('lbg_asym_pd_cpg', 'cpg', lambda: old.rollout('asym-pd-cpg', seed)),
                                        ('envpool_1_4_0', 'gallop', lambda: run.episode(run.HalfCheetah(), seed))]:
                score = source()
                record = records[-1]
                assert record.count == 1000 and score == float(row[key])
                replays.append(dict(seed=seed, policy=policy, steps=record.count, score=score,
                                    sha256=record.trace.hexdigest()))
                print(seed, policy, score, record.trace.hexdigest()[:12])
            assert len(records) == 2 and records[0].start == records[1].start
            initial.append(records[0].start)
assert len(initial) == 5
raw = old.default_raw('asym-pd-cpg').tolist()
assert len(raw) == 32
files = {
    HERE/'episodes.json': json.dumps(replays, indent=2)+'\n',
    WEB/'cheetah.json': json.dumps(dict(raw=raw, resets=initial), separators=(',', ':'))+'\n'
}
for file, text in files.items():
    if '--write' in sys.argv:
        file.write_text(text)
    else:
        assert file.read_text() == text, file.name
