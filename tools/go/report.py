"""Compare Go WebAssembly decisions with a pinned set of Go games or incomplete records."""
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


def table_path(player, rival):
    if rival == 'pachi':
        suffix = '' if player == '63-selected' else '-' + player
    else:
        suffix = '-' + player + '-' + rival
    return HERE / ('verification' + suffix + '.csv')


def records_for(base, player, rival):
    source, _, _ = PLAYERS[player]
    filename = 'endpoint.csv.gz' if source.endswith('selected') else 'cold.csv.gz'
    raw = (base / Path(source).parent / filename).read_bytes()
    if digest(raw) != HASHES[player]:
        raise ValueError('Unexpected game records. Check revision and LFS checkout.')
    return [row for row in csv.DictReader(io.StringIO(gzip.decompress(raw).decode()))
            if row['rival'] == rival]


def compare(base, report, player, rival='pachi'):
    _, binary, _ = PLAYERS[player]
    records = records_for(base, player, rival)
    runs = sorted(map(json.loads, report.read_text().splitlines()), key=lambda r: r['id'])
    if len(records) != 512 or [r['id'] for r in runs] != list(range(512)):
        raise ValueError('Expected 512 unique games in the order of the original file')
    wasm = digest((HERE.parents[1] / 'docs/lab/go63' / binary).read_bytes())
    out = io.StringIO()
    csvout = csv.writer(out, lineterminator='\n')
    csvout.writerow(['id', 'seed', 'side', 'decisions', 'new_simulations', 'black_minus_white',
                     'published_result', 'browser_moves_sha256'] +
                    ([] if rival == 'pachi' else ['agreement', 'recorded_plies']))
    wins, status = collections.Counter(), collections.Counter()
    prefixes = no_decisions = missing_moves = 0
    decisions = simulations = 0
    for r, g in zip(runs, records, strict=True):
        side = g['side']
        agreement = g['agreement']
        status[agreement] += 1
        interrupted = agreement == 'unfinished'
        if r.get('rival', 'pachi') != rival:
            raise ValueError('Wrong opponent')
        if rival != 'pachi' or 'done' in r:
            assert r['agreement'] == agreement and r['done'] != interrupted
            assert r['plies'] == len(g['moves'].split())
        moves = list(map(int, g['moves'].split()))[int(side == 'W')::2]
        fingerprint = digest(json.dumps(moves, separators=(',', ':')).encode())
        expect = dict(wasm=wasm, seed=int(g['seed']), side=side, match=True, prefix=len(moves),
                      decisions=len(moves), moveDigest=fingerprint, expectedDigest=fingerprint,
                      expectedTrials=None if interrupted else int(g['trials']),
                      margin=None if interrupted else float(g['diff']), recorded=g['result'])
        if interrupted:
            assert not (g['trials'] or g['diff'] or g['peer_diff'])
            assert g['result'] == 'unresolved'
            prefixes += len(moves)
            no_decisions += not moves
            missing_moves += not g['moves'].strip()
        else:
            expect['trials'] = int(g['trials'])
            # Same rule as the author's arena.judge. Peers may count territory
            # differently. If they disagree on the winner the game is unresolved.
            diff, peer = float(g['diff']), float(g['peer_diff'])
            label = 'exact' if peer == diff else 'margin' if diff * peer > 0 else 'winner'
            winner = 'B' if diff > 0 else 'W'
            result = 'unresolved' if label == 'winner' else 'win' if winner == side else 'loss'
            assert agreement == label and g['result'] == result
        for k, v in expect.items():
            if r[k] != v:
                raise ValueError(f"Game {r['id']} disagrees on {k}")
        wins[side] += r['recorded'] == 'win'
        decisions += len(moves)
        simulations += 0 if interrupted else r['trials']
        csvout.writerow([r['id'], r['seed'], side, len(moves), expect['expectedTrials'], r['margin'],
                         r['recorded'], r['moveDigest']] +
                        ([] if rival == 'pachi' else [agreement, r['plies']]))
    print('Chrome versions', sorted({r['version'] for r in runs}), 'WASM', wasm)
    print('Records', rival, dict(status), 'decisions in prefixes', prefixes,
          'no decisions', no_decisions, 'empty records', missing_moves)
    print('Finished games', len(runs)-status['unfinished'], 'all decisions', decisions,
          'simulations in finished games', simulations,
          'recorded wins', sum(wins.values()), dict(wins))
    return out.getvalue()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('go', type=Path)
    parser.add_argument('results', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--player', choices=PLAYERS, default='63-selected')
    parser.add_argument('--rival', choices=['pachi','gnu','kata'], default='pachi')
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError('Python assertions are required')
    CSV = table_path(args.player, args.rival)
    contents = compare(args.go, args.results, args.player, args.rival)
    if args.write:
        CSV.write_text(contents)
    elif contents != CSV.read_text():
        raise ValueError('The published verification table differs from this run')
