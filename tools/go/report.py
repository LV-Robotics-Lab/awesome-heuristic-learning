"""Compare 6.3 WebAssembly decisions with all published Pachi 500 games."""
import argparse
import collections
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
CSV = HERE / 'verification.csv'
WASM = HERE.parents[1] / 'docs/lab/go63/player.wasm'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def compare(base, report):
    raw = (base / '6.3/endpoint.csv.gz').read_bytes()
    if digest(raw) != 'b78a017da06585bde74d9692df314bfcb22dff73c6ceedc0d592cf7ef1eba84a':
        raise ValueError('Unexpected endpoint. Check revision and LFS checkout.')
    records = [row for row in csv.DictReader(io.StringIO(gzip.decompress(raw).decode()))
               if row['rival'] == 'pachi']
    runs = sorted(map(json.loads, report.read_text().splitlines()), key=lambda r: r['id'])
    if len(records) != 512 or [r['id'] for r in runs] != list(range(512)):
        raise ValueError('Expected 512 unique games in the order of the endpoint file')
    wasm = digest(WASM.read_bytes())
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
    args = parser.parse_args()
    contents = compare(args.go, args.results)
    if args.write:
        CSV.write_text(contents)
    elif contents != CSV.read_text():
        raise ValueError('The published verification table differs from this run')
