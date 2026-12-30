"""Score each archived Atari start with the upstream evaluator, without rendering.

Run in the pinned BNN environment documented in README.md. The output contains
scores only. Rerunning resumes after validating all existing keys and seeds.
"""
import argparse
import csv
import sys
import subprocess
from pathlib import Path

def key(row):
    return row['game'], row['input'], int(row['noops'])

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--first', action='store_true', help='Only the zero-no-op opening')
    parser.add_argument('--games', nargs='+', help='Select game names in the original spelling')
    parser.add_argument('--input', choices=('NoFrameskip','Raw'), help='Only this observation mode')
    parser.add_argument('--part', type=int, default=0)
    parser.add_argument('--parts', type=int, default=1)
    args = parser.parse_args()
    assert 0 <= args.part < args.parts
    root, out = args.checkout.resolve(), args.output.resolve()
    assert subprocess.check_output(['git','-C',root,'rev-parse','HEAD'],text=True).strip()=='e474aa969ba603e232554e2f2ac97b1f5824fb5d'
    sys.path.insert(0,str(root/'env'))
    import cv2
    cv2.setNumThreads(1)
    from atari import score
    with (root/'results/atari-openings.csv').open() as f:
        records = list(csv.DictReader(f))
    expect = {key(r):(r['seed'], r['score']) for r in records}
    assert len(records) == len(expect) == 3472
    if args.games:
        assert not set(args.games) - {r['game'] for r in records}
    done = set()
    if out.is_file():
        with out.open() as f:
            for r in csv.DictReader(f):
                assert key(r) not in done
                assert (r['seed'],r['score']) == expect[key(r)]
                float(r['recomputed'])
                done.add(key(r))
    # Cover all game/input pairs once before evaluating further starts.
    order = sorted(records, key=lambda x:(int(x['noops']), x['game'] not in ('Breakout','Pong')))
    with out.open('a') as f:
        log = csv.writer(f,lineterminator='\n')
        if not f.tell():
            log.writerow(['game','input','noops','seed','score','recomputed'])
        for i,r in enumerate(order):
            if i % args.parts != args.part or key(r) in done:
                continue
            if args.first and int(r['noops']):
                continue
            if args.input and r['input'] != args.input:
                continue
            if args.games and r['game'] not in args.games:
                continue
            result = score(r['game'],int(r['noops']),raw=r['input']=='Raw')
            log.writerow([*key(r),r['seed'],r['score'],result])
            f.flush()

if __name__ == '__main__':
    main()
