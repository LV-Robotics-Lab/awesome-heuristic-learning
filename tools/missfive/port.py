"""Audit both later releases, then rerun the paired earbud test and other starts."""
import argparse
import collections
import contextlib
import gzip
import hashlib
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
VERSIONS = ('next', 'frontier')
MODES = ('native', 'shell')


def read(p):
    return json.loads(p.read_text())


def check_archive(folder, name, evidence):
    source = (folder / (name + '.jsonl.gz')).read_bytes()
    assert hashlib.sha256(source).hexdigest() == evidence['gzip_sha256']
    raw = gzip.decompress(source)
    assert hashlib.sha256(raw).hexdigest() == evidence['rows_sha256']
    return [json.loads(line) for line in raw.splitlines()]


def published(root):
    from freeze import CELLS, derive, digest, encode
    from verify import check_row
    cue, starts = {}, {}
    for revision, name in zip(VERSIONS, ('evidence', 'revisit')):
        p = root / revision
        h = digest((p / 'policy.py').read_bytes())
        folder = p / 'evidence' / 'primary'
        report = read(folder / 'summary.json')
        seed = read(folder / 'seed.json')
        draws = derive(seed['root'], 5000)
        assert digest(encode(draws)) == seed['seeds_sha256']
        assert report['policy_sha256'] == h
        good = 0
        for cell in CELLS:
            obs = report['cells'][cell]
            rows = check_archive(folder, cell, obs)
            assert len(rows) == obs['n'] == 5000
            starts[revision, cell] = draws[cell][0]
            for i, r in enumerate(rows):
                check_row(r, cell, i, draws[cell][i], h)
                if not r['ok']:
                    print(revision, cell, r['index'], r['seed'], r['score'], file=sys.stderr)
            n = sum(r['ok'] for r in rows)
            assert n == obs['success']
            good += n
        print(revision, 'primary', good, '/', report['episodes'], file=sys.stderr)
        stress = p / 'evidence' / 'stress'
        tests = read(stress / 'summary.json')['tasks']
        cnt = collections.Counter()
        for task, entry in tests.items():
            with gzip.open(stress / (task + '.jsonl.gz')) as stream:
                records = [json.loads(line) for line in stream]
            assert len(records) == len(entry['counts']) * 64
            for mode, values in entry['counts'].items():
                group = [r for r in records if r['mode'] == mode]
                assert len(group) == values['n'] == 64
                assert all(r['policy_sha256'] == h and r['task'] == task for r in group)
                assert len({r['seed'] for r in group}) == 64
                assert sum(r['ok'] for r in group) == values['success']
                cnt[mode] += values['success']
        print(revision, 'stress per 320', dict(cnt), file=sys.stderr)
        cf = root / 'analysis' / 'cue' / name
        records = check_archive(cf, 'pairs', read(cf / 'summary.json'))
        assert len(records) == 128
        counts = collections.Counter()
        for i, pair in enumerate(records):
            for mode in MODES:
                r = pair[mode]
                assert r['index'] == i and r['shifted'] == (i >= 64)
                assert r['task'] == 'earbuds' and r['policy_sha256'] == h
                assert digest(encode({k:v for k,v in r.items() if k != 'row_sha256'})) == r['row_sha256']
                assert r['seed'] == pair['native']['seed']
                if revision == 'frontier':
                    assert r['seed'] == cue['next'][i][mode]['seed']
                counts[mode] += r['ok']
            if revision == 'next':
                assert pair['shell']['moves'] == 0 and pair['shell']['views'] == 1
            else:
                assert pair['native']['action_sha256'] == pair['shell']['action_sha256']
        assert len({p['native']['seed'] for p in records}) == 128
        cue[revision] = records
        print(revision, 'disks per 128', dict(counts), file=sys.stderr)
    return starts, cue


def suite(starts, cue):
    from freeze import CELLS
    for index in range(128):
        for revision in VERSIONS:
            for mode in MODES:
                r = cue[revision][index][mode]
                yield 'earbuds', r['shifted'], r['seed'], revision, mode, index
    for cell, (task, shift) in CELLS.items():
        for seed in (starts['next', cell], starts['frontier', cell], 1):
            for revision in VERSIONS:
                yield task, shift, seed, revision, 'native', -1
    for task, shift, seed in (('pens', True, 5788643035090674), ('shoves', False, 5765513359403292)):
        for revision in VERSIONS:
            yield task, shift, seed, revision, 'native', -1


def native(root, path, trials):
    import cv2
    import numpy as np
    import mujoco
    from bench import Camera, Experiment
    from isolated import Worker

    cv2.setNumThreads(1)
    cv2.ocl.setUseOpenCL(False)
    assert (mujoco.__version__, np.__version__, cv2.__version__) == ('4.2.0','2.6.0','5.1.0')
    jobs = list(trials)
    done = []
    if path.exists():
        for line in path.read_text().splitlines():
            row = json.loads(line)
            done.append(tuple(row[k] for k in ('task','shifted','seed','revision','mode','pair')))
    assert done == jobs[:len(done)]
    with contextlib.ExitStack() as stack:
        out = stack.enter_context(path.open('a'))
        cam = stack.enter_context(contextlib.closing(Camera()))
        workers = {v:stack.enter_context(Worker(root/v/'policy.py', in_process=True)) for v in VERSIONS}
        previous = None
        for i, (task, shift, seed, rev, mode, pair) in enumerate(jobs):
            if i < len(done) - len(done) % 2:
                continue
            game = Experiment(task, shift, seed, cam, capture=True)
            if mode == 'shell':
                before = game.m.geom_rgba.copy()
                for j in (0,1):
                    disk = game.m.geom(f'bud{j}speaker')
                    disk.rgba[:] = game.m.geom(f'bud{j}shell').rgba
                assert np.count_nonzero(np.any(before != game.m.geom_rgba, axis=1)) == 2
            row = game.run(workers[rev])
            row.update(revision=rev, mode=mode, pair=pair, actions=game.actions, frames=game.views)
            if pair >= 0:
                if mode == 'native':
                    previous = game.images[0]
                else:
                    row['pixels'] = int(np.any(previous != game.images[0], axis=-1).sum())
            if i >= len(done):
                print(json.dumps(row,separators=(',',':'),allow_nan=False),file=out,flush=True)
            if i % 20 == 3 or i + 1 == len(jobs):
                print(i+1, task, rev, mode, row['ok'], row.get('pixels'),file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repository', type=Path)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--cases', type=Path)
    args = parser.parse_args()
    root = args.repository.resolve() / 'five'
    for rel, h in read(HERE/'revisions.json').items():
        assert hashlib.sha256((root/rel).read_bytes()).hexdigest() == h, rel
    sys.path.insert(0, str(root))
    starts, cue = published(root)
    trials = list(suite(starts, cue))
    if args.cases:
        args.cases.write_text(json.dumps(trials,separators=(',',':'))+'\n')
    if args.output:
        native(root,args.output,trials)


if __name__ == '__main__':
    main()
