"""Hold the 6.3 final Go source, seed and opponent fixed. Vary expf and logf.

Pass the upstream go/ directory and the build directory from match_math.sh.
Game numbers start at 1, as in the viewer. A divergent run stops on that move.
"""
import argparse
from contextlib import ExitStack
import json
from pathlib import Path
import sys

from rematch_check import ARCHIVE, HERE, SOURCES, MoveMismatch, audit, digest, native, raw_rows, records


def counts_at(go, row, executable, ply):
    """Collect root counts before the GTP player samples. Discard that sample."""
    from arena import setup
    from referee import action, vertex
    command = [str(executable), '--seed', row['seed'], '--visits', '3072',
               '--policy', str(go / '6.3/selected/policy.bin')]
    side = row['side']
    moves = list(map(int, row['moves'].split()))
    assert 1 <= ply <= len(moves) and 'BW'[(ply-1) % 2] == side
    with ExitStack() as stack:
        engine = setup(stack, 'own', command)
        for i, p in enumerate(moves[:ply-1]):
            if 'BW'[i % 2] == side:
                a = action(engine.ask('genmove ' + side))
                if a != p:
                    raise MoveMismatch(row, i+1, a, p)
            else:
                engine.ask('play ' + 'BW'[i % 2] + ' ' + vertex(p))
        before = int(engine.ask('stats').split()[1])
        # Both GTP commands call player.search with the same budget. Only
        # sample prints the counts. Stop here so the sampled move is never
        # part of the checked trajectory. genmove uses the first maximum.
        fields = engine.ask('sample ' + side).split()
        counts = {vertex(int(k)): int(n) for k, n in (s.split(':') for s in fields[1:])}
        fresh = int(engine.ask('stats').split()[1]) - before
        return fresh, sorted(counts.items(), key=lambda item: -item[1])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('go', type=Path)
    parser.add_argument('builds', type=Path)
    parser.add_argument('--game', type=int, default=20)
    parser.add_argument('--ply', type=int, help='Inspect counts at a single player turn, e.g. 172')
    parser.add_argument('--input', type=Path, nargs='+', help='Optional raw rematch.py logs')
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError('Python assertions are required')
    if not 1 <= args.game <= 512:
        parser.error('--game must be between 1 and 512')
    go = args.go.resolve()
    for k, h in SOURCES.items():
        assert digest(go / k) == h, k
    sys.path.insert(0, str(go))
    i = args.game - 1
    if args.input:
        rows, _ = raw_rows(args.input)
        if i not in rows:
            parser.error(f'Game {args.game} is missing from the supplied files')
        row = rows[i]
    else:
        assert digest(ARCHIVE) == json.loads((HERE / 'rematch.json').read_text())['archive']
        row = records(ARCHIVE)[i]
    test = audit(i, row, records(go / '6.3/endpoint.csv.gz')[i])
    if args.ply is not None:
        limit = len(row['moves'].split())
        if not 1 <= args.ply <= limit:
            parser.error(f'--ply must be between 1 and {limit} in game {args.game}')
        if 'BW'[(args.ply-1) % 2] != row['side']:
            parser.error(f"Move {args.ply} belongs to Pachi. Pick a turn for {row['side']}.")
    print('Game', args.game, 'seed', row['seed'], row['side'], 'moves', len(row['moves'].split()))
    for variant in ('system', 'log', 'exp', 'both'):
        try:
            if args.ply is not None:
                fresh, counts = counts_at(go, row, args.builds.resolve() / variant, args.ply)
                print(variant, 'new simulations', fresh, 'root counts', counts, flush=True)
                continue
            native(go, row, args.builds.resolve() / variant)
            print(variant, 'matched', test['decisions'], 'decisions, simulations',
                  test['new_simulations'], 'B-W', test['black_minus_white'], flush=True)
        except MoveMismatch as e:
            print(variant, 'first difference', e, flush=True)


if __name__ == '__main__':
    main()
