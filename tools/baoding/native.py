"""Check and run the pinned 40 × 50 mm feedback study. Do not search for a new plan."""
from contextlib import chdir
from pathlib import Path
from hashlib import sha256
import argparse
import csv
import io
import json
import platform
import sys
import numpy
import mujoco

HERE = Path(__file__).resolve().parent
SRC = '6e837972484fa42f2a102599fedc9b19871c5134'
SUMMARY = HERE / 'native.csv'


def verify(root):
    for name, digest in json.loads((HERE/'inputs.json').read_text()).items():
        if sha256((root/name).read_bytes()).hexdigest() != digest:
            raise ValueError(f'Use commit {SRC}. Source mismatch in {name}')


def run(root):
    verify(root)
    sys.path.insert(0, str(root))
    from scripts.plan_baoding import valid_orbit, verify_motion
    from scripts.eval_baoding_feedback import evaluate
    from src.baoding_policy import FastOrbitPolicy
    from copy import copy
    from dataclasses import replace

    closed = FastOrbitPolicy(40, 50)
    if not valid_orbit(verify_motion(closed, None)):
        raise ValueError('Published 40 by 50 mm motion failed its rehearsal')
    open_loop = copy(closed)
    open_loop.feedback = None
    cases = [('nominal', closed.config, None)]
    for t in (2, 4, 6, 8, 8.7, 9.3):
        cases.append((f'miss_{t}s', closed.config, t))
    for mm in (-.5, -.1, .1, .5):
        config = replace(closed.config, ball_a_offset_local=(mm/1000, 0., 0.))
        cases.append((f'initial_x_{mm}mm', config, None))
    for label, config, at in cases:
        yield label, [evaluate(policy, config, at) for policy in (open_loop, closed)]


def render(report):
    s = io.StringIO()
    table = csv.writer(s, lineterminator='\n')
    table.writerow(('condition','feedback','retained','two_turns','net_degrees','hold_s',
                    'corrections','peak_penetration_mm','joint_violations','warnings','violation','drop_reason'))
    for label, pair in report:
        assert [x['closed_loop'] for x in pair] == [False, True]
        for row in pair:
            t = row['protective_hold_s']
            table.writerow((label, int(row['closed_loop']), int(row['retained']), int(row['two_laps']),
                            f"{row['degrees']:.6f}", '' if t is None else f'{t:.3f}',
                            row['corrected_ticks'], f"{row['penetration_mm']:.6f}", row['joint_violations'],
                            row['warnings'], row['violation'], row['drop_reason']))
    return s.getvalue()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--record', type=Path, help='write results to a new CSV instead of checking native.csv')
    args = parser.parse_args()
    print(platform.system(), platform.machine(), platform.python_version(), numpy.__version__, mujoco.__version__)
    root = args.root.resolve()
    with chdir(root):
        content = render(run(root))
    if args.record:
        with args.record.open('x', newline='') as stream:
            stream.write(content)
    elif SUMMARY.read_text() != content:
        sys.stdout.write(content)
        raise SystemExit('Different results. See rows above.')
    print('22 runs completed')
