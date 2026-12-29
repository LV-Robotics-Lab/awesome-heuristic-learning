"""Cross-check the two policies using Weng's pinned native CPU evaluator.

Requires local copies of eval.py, 365b.py and scene.npz. Only the reviewed
revision of each input is accepted. Run this in the environment of prepare.py.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from csv import DictReader, writer
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
from runpy import run_path
import subprocess
import sys

from prepare import PROGRAM, SCENE, release
from sweep import START, N, TEST, M, check_grid, read

EVAL = '9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205'
HERE = Path(__file__).resolve().parent


def evaluate(args):
    player, evaluator, begin, *counts = args
    count = counts[0] if counts else 16
    result = subprocess.run(
        [sys.executable, '-I', str(evaluator), str(player),
         '--seed', str(begin), '--trials', str(count)],
        text=True, stdout=subprocess.PIPE, check=True)
    outputs = re.findall(r'^(\d+) +([\d.]+) effective turns +(PASS|FAIL)$',
                         result.stdout, re.MULTILINE)
    assert [int(item[0]) for item in outputs] == list(range(begin, begin+count))
    return [(int(seed), turns, verdict == 'PASS') for seed, turns, verdict in outputs]


def write_fixed(fixed, original, tick):
    """Keep the original targets and advance one step at every 20 ms tick."""
    assert 0 <= tick < 48
    packed = original.read_text().split("'")[1]
    assert len(packed) == 176
    fixed.write_text(
        f'packed = {packed!r}\n'
        'def play(_):\n'
        '    return [], [[((ord(c)+26)%226-127)*.014 for c in '
        f'packed[((i+{tick})%48)//6::8]] for i in range(48)]\n')


def check_targets(directory):
    """Compare all 1,152 first cycles before free-running contact dynamics."""
    import mujoco
    import numpy as np

    drop = run_path(str(directory/'eval.py'))['drop']
    policy = directory/'365b.py'
    play = run_path(str(policy))['play']
    with np.load(directory/'scene.npz') as scene:
        model = mujoco.MjModel.from_binary_path('hand.mjb', {'hand.mjb': scene['mjb'].tobytes()})
    data = mujoco.MjData(model)
    digest = sha256()
    inputs = []
    for filename in ['selection.csv', 'validation.csv']:
        with (HERE/filename).open() as f:
            for row in DictReader(f):
                seed = int(row['seed'])
                eye = drop(model, data, seed)
                intro, loop = play(eye)
                assert not intro and np.shape(loop) == (48, 22)
                values = np.rint(np.array(loop)/.014)
                assert np.array_equal(values * .014, loop)
                digest.update((values+127).astype('u1').tobytes())
                initial = release(seed)
                assert np.array_equal(initial['q'], data.qpos[22:])
                if filename == 'validation.csv':
                    inputs.append([seed, initial, eye, int(row['observed_tick'])])
    assert len(inputs) == M
    with TemporaryDirectory() as tmp:
        test = Path(tmp)/'validation.json'
        test.write_text(json.dumps(inputs))
        subprocess.run(['node', str(HERE/'check.mjs'), str(policy), str(test), digest.hexdigest()],
                       check=True)


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('--workers', type=int, default=4)
    p.add_argument('--grid', type=Path, default=HERE/'phase-grid.csv')
    p.add_argument('--validate', action='store_true', help='Check the fresh 1,024 pairs')
    p.add_argument('--targets', action='store_true', help='Compare all first-cycle commands only')
    args = p.parse_args()
    directory = args.source.resolve()
    for name, digest in [('eval.py', EVAL), ('365b.py', PROGRAM), ('scene.npz', SCENE)]:
        if sha256((directory/name).read_bytes()).hexdigest() != digest:
            raise ValueError('Unexpected input: ' + name)
    if args.targets:
        return check_targets(directory)
    _, counts = check_grid(read(args.grid))
    winner = counts.index(max(counts))
    begin, size = (TEST, M) if args.validate else (START, N)
    pairs = HERE/('validation.csv' if args.validate else 'selection.csv')
    with pairs.open() as f:
        expected = {int(r['seed']): (r['observed_outcome'] == 'Pass', r['fixed_outcome'] == 'Pass')
                    for r in DictReader(f)}
    assert len(expected) == size
    with TemporaryDirectory() as tmp:
        fixed = Path(tmp)/'fixed.py'
        original = directory/'365b.py'
        write_fixed(fixed, original, winner)
        jobs = [(file, directory/'eval.py', s) for file in (original, fixed)
                for s in range(begin, begin+size, 16)]
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            results = [row for block in pool.map(evaluate, jobs) for row in block]
    assert len(results) == 2*size
    csv = writer(sys.stdout, lineterminator='\n')
    csv.writerow(['seed', 'observed_turns', 'observed_pass', 'fixed_tick',
                  'fixed_turns', 'fixed_pass'])
    mismatches = []
    for (s, a, pa), (t, b, pb) in zip(results[:size], results[size:]):
        assert s == t
        csv.writerow([s, a, int(pa), winner, b, int(pb)])
        if (pa, pb) != expected[s]:
            mismatches.append(s)
    print(f'Native passes {sum(r[2] for r in results[:size])} observed, '
          f'{sum(r[2] for r in results[size:])} for tick {winner}. '
          f'Different pass flags vs. WASM on {mismatches}', file=sys.stderr)


if __name__ == '__main__':
    main()
