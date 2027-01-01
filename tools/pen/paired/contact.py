"""Pipe fresh CPU measurements to contact.mjs for a sample-by-sample check.

The trajectory is read in the original evaluator's return callback, after
the outcome has been determined. No other controller receives this stream.
"""
import base64
import json
from pathlib import Path
import sys

from noesis_native import cpu, world
from pins import capture, monitor, verify, version


def main():
    root, seed = Path(sys.argv[1]).resolve(), int(sys.argv[2])
    verify('unitree', root)
    ev = cpu(root)
    m, d, fr = world(root, True)
    info = dict(env=version(), seed=seed, mm=17.6)

    def finish(frame):
        meta = capture(frame)
        assert meta['steps'] == 12000
        info.update(commands=meta['commands'], eye=meta['eye'], floor=meta['floor'])
        info['path'] = base64.b64encode(frame['trajectory'].astype('<f8', copy=False).tobytes()).decode('ascii')

    with monitor(root / 'eval.py', finish):
        passed, score = ev.evaluate(m, d, fr, root / '365b-thick.py', seed, None)
    print(json.dumps(dict(info, passed=bool(passed), turns=float(score)), allow_nan=False))


if __name__ == '__main__':
    main()
