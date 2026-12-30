"""Check the published browser move digests and totals against Weng's records.

This step reads the twelve CSV reports. Use panel.mjs for new engine runs.
"""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path

from report import PLAYERS, digest, records_for, table_path


def summarize(base, player, rival):
    records = records_for(base, player, rival)
    with table_path(player, rival).open() as f:
        report = list(csv.DictReader(f))
    assert len(records) == len(report) == 512
    total = Counter()
    for i, (game, row) in enumerate(zip(records, report, strict=True)):
        assert int(row['id']) == i
        for name in ('seed', 'side'):
            assert row[name] == game[name]
        assert row['published_result'] == game['result']
        moves = list(map(int, game['moves'].split()))
        decisions = moves[int(game['side'] == 'W')::2]
        assert int(row['decisions']) == len(decisions)
        assert row['browser_moves_sha256'] == digest(json.dumps(decisions, separators=(',', ':')).encode())
        status = game['agreement']
        if rival != 'pachi':
            assert row['agreement'] == status and int(row['recorded_plies']) == len(moves)
        total.update(records=1, decisions=len(decisions), wins=int(game['result'] == 'win'))
        total[status] += 1
        if status == 'unfinished':
            assert not (row['new_simulations'] or row['black_minus_white'] or game['trials'] or game['diff'])
            assert game['result'] == 'unresolved'
            total.update(prefix=len(decisions), empty=int(not moves))
        else:
            assert row['new_simulations'] == game['trials']
            assert float(row['black_minus_white']) == float(game['diff'])
            total.update(complete=1, simulations=int(game['trials']))
    return total


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('go', type=Path)
    args = p.parse_args()
    if not __debug__:
        raise RuntimeError('Python assertions are required')
    combined = Counter()
    for player in sorted(PLAYERS):
        for rival in ('pachi', 'gnu', 'kata'):
            counts = summarize(args.go, player, rival)
            print(player, rival, counts['decisions'], 'decisions in', counts['complete'],
                  'complete games and', counts['unfinished'], 'partial records')
            combined.update(counts)
    print(dict(combined))
