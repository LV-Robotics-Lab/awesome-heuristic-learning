"""Compare every traced, unclipped return with the original program at native observations."""
import argparse
import json
from pathlib import Path
import numpy as np

LAB = Path(__file__).resolve().parents[3] / 'docs/lab/fetch/golf'


class Buffer:
    def __init__(self, vector):
        self.v = vector

    def to_py(self):
        return self.v


def check(folder, tag, count):
    interface = {}
    exec(compile((LAB/'trace.py').read_bytes(), 'trace.py', 'exec'), interface)
    interface['prepare']((LAB/(tag+'.py.txt')).read_text(), tag, True)
    seen = set()
    steps = 0
    cases = 0
    for path in sorted(folder.glob(tag+'-*.npz')):
        with np.load(path, allow_pickle=False) as p:
            observed, acts = p['obs'], p['act']
        for obs, act in zip(observed, acts):
            if cases == count:
                break
            interface['restart']()
            for o, original in zip(obs, act):
                interface['begin'](Buffer(o))
                while True:
                    row, value, *_ = json.loads(interface['advance']())
                    seen.add(row)
                    if row == 'action':
                        break
                assert np.array_equal(original, np.clip(np.asarray(value, dtype=np.float32), -1, 1))
                steps += 1
            cases += 1
    assert cases == count, (tag, cases)
    print(tag, steps, sorted(seen), flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder', type=Path)
    p.add_argument('--tasks', nargs='+', default=['reach','reach30','pick','push','slide','hand'])
    p.add_argument('--count', type=int, default=500)
    args = p.parse_args()
    for tag in args.tasks:
        check(args.folder, tag, args.count)
