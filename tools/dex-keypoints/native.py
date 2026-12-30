"""Reference the exact data generator, candidate and evaluator in evocode/dex5s."""
import argparse
import builtins
import json
from pathlib import Path
import sys

import numpy as np
import mujoco as mj

from prepare import verify


def run(root, name, split, out):
    verify(root)
    if sys.version_info[:2] != (3, 12) or (mj.__version__, np.__version__) != ('4.2.0', '2.6.0'):
        raise ValueError('Use the pins in dex5s/uv.lock')
    sys.path.insert(0, str(root))
    import lab
    if not out:
        return lab.evaluate(root / (name + '.py'), split)
    # Capture arguments and results without substituting any arithmetic.
    # Post-forward XYZ and rotations exercise the complete hand-link poses.
    rows = []
    original = lab.mj.mj_forward
    pose = None

    def capture(code, scope):
        builtins.exec(code, scope)
        predict = scope['predict']

        def record(p, prev):
            nonlocal pose
            q = predict(p, prev)
            pose = [*p.flat, *q]
            return q

        scope['predict'] = record

    def forward(m, d):
        original(m, d)
        sites = d.site_xpos[np.arange(1, 26).reshape(5, 5)[:, [0, 2, 3, 4]]] * 1000
        rows.append([*pose, *d.qpos, *sites.flat, *d.xpos.flat, *d.xmat.flat])

    lab.exec = capture
    lab.mj.mj_forward = forward
    try:
        result = lab.evaluate(root / (name + '.py'), split)
    finally:
        lab.mj.mj_forward = original
        del lab.exec
    assert len(rows) == result['frames']
    np.asarray(rows, dtype='<f8').tofile(out)
    result.pop('seconds')
    return result


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path)
    p.add_argument('candidate', choices=('solution', 'curl', 'static'))
    p.add_argument('split', choices=('dev', 'test'))
    p.add_argument('out', type=Path, nargs='?')
    a = p.parse_args()
    print(json.dumps(run(a.checkout.resolve(), a.candidate, a.split, a.out)))
