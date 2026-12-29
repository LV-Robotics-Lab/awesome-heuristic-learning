"""Compare Go WebAssembly decisions with all published Pachi 500 games."""
import argparse
import collections
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path
from build import PLAYERS

HERE = Path(__file__).resolve().parent
HASHES = {
    '63-selected': 'b78a017da06585bde74d9692df314bfcb22dff73c6ceedc0d592cf7ef1eba84a',
    '62-selected': '63991af476099ca6a3e51e2a3c5297bd3c2cee94239a0b627a1834ee132513a6',
    '63-start': '59e6c66169983c60f1de19ebe0eb0a2079a6f9c3768d4b6c2981924aa34b6449',
    '62-start': '460b02fa6506f575b7cc8fe6363c674c8f396cce545e76946635f07d62cef07c',
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def compare(base, report, player):
    source, binary, _ = PLAYERS[player]
    filename = 'endpoint.csv.gz' if source.endswith('selected') else 'cold.csv.gz'
    raw = (base / Path(source).parent / filename).read_bytes()
    if digest(raw) != HASHES[player]:
        raise ValueError('Unexpected game records. Check revision and LFS checkout.')
    records = [row for row in csv.DictReader(io.StringIO(gzip.decompress(raw).decode()))
               if row['rival'] == 'pachi']
    runs = sorted(map(json.loads, report.read_text().splitlines()), key=lambda r: r['id'])
    if len(records) != 512 or [r['id'] for r in runs] != list(range(512)):
        raise ValueError('Expected 512 unique games in the order of the original file')
    wasm = digest((HERE.parents[1] / 'docs/lab/go63' / binary).read_bytes())
    out = io.StringIO()
    csvout = csv.writer(out, lineterminator='\n')
    csvout.writerow(['id', 'seed', 'side', 'decisions', 'new_simulations', 'black_minus_white',
                     'published_result', 'browser_moves_sha256'])
    wins = collections.Counter()
    decisions = simulations = 0
    for r, g in zip(runs, records, strict=True):
        side = g['side']
        moves = list(map(int, g['moves'].split()))[int(side == 'W')::2]
        fingerprint = digest(json.dumps(moves, separators=(',', ':')).encode())
        expect = dict(wasm=wasm, seed=int(g['seed']), side=side, match=True, prefix=len(moves),
                      decisions=len(moves), moveDigest=fingerprint, expectedDigest=fingerprint,
                      trials=int(g['trials']), expectedTrials=int(g['trials']),
                      margin=float(g['diff']), recorded=g['result'])
        for k, v in expect.items():
            if r[k] != v:
                raise ValueError(f"Game {r['id']} disagrees on {k}")
        win = (r['margin'] > 0) == (side == 'B')
        if win != (r['recorded'] == 'win'):
            raise ValueError(f"Outcome differs at {r['id']}")
        wins[side] += win
        decisions += len(moves)
        simulations += r['trials']
        csvout.writerow([r['id'], r['seed'], side, len(moves), r['trials'], r['margin'],
                         r['recorded'], r['moveDigest']])
    print('Chrome versions', sorted({r['version'] for r in runs}), 'WASM', wasm)
    print('Matched', len(runs), 'decisions', decisions, 'new simulations', simulations,
          'recorded wins', sum(wins.values()), dict(wins))
    return out.getvalue()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('go', type=Path)
    parser.add_argument('results', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--player', choices=PLAYERS, default='63-selected')
    args = parser.parse_args()
    suffix = '' if args.player == '63-selected' else '-' + args.player
    CSV = HERE / ('verification' + suffix + '.csv')
    contents = compare(args.go, args.results, args.player)
    if args.write:
        CSV.write_text(contents)
    elif contents != CSV.read_text():
        raise ValueError('The published verification table differs from this run')
