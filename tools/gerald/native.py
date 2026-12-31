"""Run the original controller and patched source simulator with native MuJoCo RGB."""
import argparse
import json
from pathlib import Path
import time
import mujoco
import numpy as np
from material import SPECS, cases, environment, sha, unpack


class Record:
    def __init__(self):
        self.controls, self.states, self.images, self.schedule, self.lines = [], [], [], [], []

    def __call__(self, model, d):
        self.controls.append(d.ctrl.copy())
        if len(self.controls) % 20 == 0:
            self.states.append(d.qpos.copy())

    def on_frame(self, camera, rgb):
        self.schedule.append([camera, len(self.controls)])
        self.images.append(rgb.copy())

    def trace(self, program):
        # Each send is forwarded once. The innermost Python generator identifies the real yield.
        g, packet = program(), None
        try:
            while True:
                try:
                    output = g.send(packet)
                except StopIteration:
                    return
                node = g
                while hasattr(node.gi_yieldfrom, 'gi_frame'):
                    node = node.gi_yieldfrom
                self.lines.append(node.gi_frame.f_lineno)
                packet = yield output
        finally:
            g.close()

    def save(self, base, result):
        result['schedule'] = self.schedule
        result['rgb_sha'] = [sha(im.tobytes()) for im in self.images]
        np.savez(str(base)+'.npz', ctrl=self.controls, qpos=self.states, rgb=self.images,
                 lines=np.asarray(self.lines, dtype=np.int16))
        Path(str(base)+'.json').write_text(json.dumps(result, allow_nan=False))


def controller(root, revision):
    _, code = unpack(root, revision)
    namespace = {'__name__': 'program'}
    exec(compile(code, '/program.py', 'exec'), namespace)
    return namespace['policy']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('brian', type=Path)
    parser.add_argument('gerald', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--only', help='Comma-separated layout keys')
    args = parser.parse_args()
    if mujoco.__version__ != '4.2.0':
        raise ValueError('Use MuJoCo 4.2.0')
    args.out.mkdir(parents=True, exist_ok=True)
    policies = {k: controller(args.gerald, k) for k in SPECS}
    with environment(args.brian, args.gerald) as scene:
        for layout, row, span in cases(args.gerald):
            if args.only and str(layout) not in args.only.split(','):
                continue
            scene.ANGLE, scene.EXTRA = span
            for revision, program in policies.items():
                t = time.monotonic()
                rec = Record()
                try:
                    outcome = scene.run(row, lambda: rec.trace(program), rec)
                except (ArithmeticError, ValueError, IndexError) as exc:
                    outcome = {'success': False, 'error': type(exc).__name__, 'message': str(exc)}
                item = dict(layout=layout, revision=revision, task=row['task'],
                            seed=str(row['seed']), verdict=outcome)
                rec.save(args.out/f'{layout}-{revision}', item)
                print(layout, revision, row['task'], outcome['success'], outcome.get('error', '-'),
                      len(rec.controls), len(rec.images), round(time.monotonic()-t, 2), flush=True)


if __name__ == '__main__':
    main()
