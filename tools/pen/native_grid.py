"""Score the entire 48 × 128 grid independently with the pinned MuJoCo evaluator.

Run python tools/pen/native_grid.py PATH_TO_UNITREE --out /tmp/dex-native.
Re-running the command resumes completed ticks. Run --report with the same
directory after the WebAssembly experiment has finished.
"""
import argparse
import csv
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory

from check_native import EVAL, PROGRAM, SCENE, evaluate, write_fixed
from sweep import N, START, HERE, read, check_grid

HEADER = ['seed', 'tick', 'turns', 'pass']


def evaluate_all(root, out, ticks):
    for filename, sha in [('eval.py', EVAL), ('365b.py', PROGRAM), ('scene.npz', SCENE)]:
        if hashlib.sha256((root/filename).read_bytes()).hexdigest() != sha:
            raise ValueError('Unexpected input ' + filename)
    out.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory() as tmp:
        for tick in ticks:
            path = out / f'tick-{tick:02d}.csv'
            if path.exists():
                continue
            fixed = Path(tmp)/'fixed.py'
            write_fixed(fixed, root/'365b.py', tick)
            rows = evaluate((fixed, root/'eval.py', START, N))
            part = path.with_suffix('.partial')
            with part.open('w', newline='') as stream:
                writer = csv.writer(stream, lineterminator='\n')
                writer.writerow(HEADER)
                writer.writerows([seed, tick, score, int(flag)] for seed, score, flag in rows)
            part.replace(path)
            print('tick', tick, sum(flag for _, _, flag in rows), '/', N, flush=True)


def report(out, grid_path):
    grid, counts = check_grid(read(grid_path))
    rows = []
    for tick in range(48):
        with (out / f'tick-{tick:02d}.csv').open() as stream:
            reader = csv.reader(stream)
            assert next(reader) == HEADER
            records = list(reader)
        assert [int(r[0]) for r in records] == list(range(START, START+N))
        for seed, k, score, flag in records:
            assert int(k) == tick and flag in ('0', '1')
            _, _, _, turns, outcome = grid[tick, int(seed)]
            rows.append([seed, k, score, flag, int(score == turns), int((flag == '1') == (outcome == 'Pass'))])
    native = [sum(int(r[3]) for r in rows if int(r[1]) == tick) for tick in range(48)]
    print('Native best', native.index(max(native)), max(native), '/', N)
    print('Exact counts at', sum(a == b for a, b in zip(native, counts)), '/ 48 ticks')
    print(len(rows), 'drops,', sum(r[4] for r in rows), 'matching rounded turns,',
          sum(r[5] for r in rows), 'matching pass flags')
    with (HERE/'native-grid.csv').open('w', newline='') as stream:
        writer = csv.writer(stream, lineterminator='\n')
        writer.writerow(HEADER + ['same_turns', 'same_pass'])
        writer.writerows(rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--report', action='store_true')
    parser.add_argument('--grid', type=Path, default=HERE/'phase-grid.csv')
    parser.add_argument('--first', type=int, default=0)
    parser.add_argument('--stop', type=int, default=48)
    args = parser.parse_args()
    if args.report:
        report(args.out, args.grid)
    else:
        if not 0 <= args.first < args.stop <= 48:
            parser.error('Expected 0 <= first < stop <= 48')
        evaluate_all(args.root.resolve(), args.out, range(args.first, args.stop))
