"""Call the reviewed upstream evaluator once, optionally recording its real post-step data."""
import argparse
import ast
from contextlib import chdir
import importlib.util
import json
from pathlib import Path

import numpy as np

from inputs import NAMES, inputs


def run(root, key, path=None):
    offset = inputs(root)[key]
    spec = importlib.util.spec_from_file_location('zirui', root / 'lab.py')
    lab = importlib.util.module_from_spec(spec)
    with chdir(root):
        spec.loader.exec_module(lab)
    rows = ['static', 'low', *NAMES[:-2]]
    line = (root / 'results.txt').read_text().splitlines()[rows.index(key)]
    published = ast.literal_eval(line[line.index('{'):])
    file = 'low_amplitude.py' if key == 'low' else 'controller.py'
    code = 'd.ctrl=.5' if key == 'static' else (root / file).read_text()
    if path:
        reference = np.empty((10000, 82), dtype='<f8')
        count = 0
        step = lab.mj.mj_step

        def capture(model, d):
            nonlocal count
            step(model, d)
            ball = d.body('ball')
            reference[count, :] = (d.time, *d.ctrl, *d.qpos, *d.qvel, *ball.xpos, ball.cvel[2],
                                   int(model.geom('ball_geom').id not in d.contact.geom))
            count += 1

        lab.mj.mj_step = capture
    try:
        result = lab.evaluate(code, 20, offset)
    finally:
        if path:
            lab.mj.mj_step = step
    if path:
        reference[:count].tofile(path)
    print(json.dumps(dict(key=key, code=code, offset=offset, published=published, result=result)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path, help='pinned evocode/revo3 directory')
    parser.add_argument('trial', choices=NAMES)
    parser.add_argument('out', nargs='?', type=Path)
    args = parser.parse_args()
    run(args.root.resolve(), args.trial, args.out)
