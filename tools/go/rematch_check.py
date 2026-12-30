"""Audit a new panel with the upstream referee and an independent native player.

Use --input for raw rematch.py logs or omit it to check our public game file.
Only the opposing moves are sent to the native player. A result in --native
is resumable and bound to the actual native executable and game bytes.
"""
import argparse
from collections import Counter
from contextlib import ExitStack
import csv
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import sys

from rematch import HERE, SOURCES, digest

PUBLIC = HERE.parents[1] / 'docs/lab/go63'
ARCHIVE = PUBLIC / 'rematch.csv.gz'
COLS = 'rival seed side result agreement diff peer_diff trials moves'.split()
SOURCES = {
    **SOURCES,
    '6.3/endpoint.csv.gz': 'b78a017da06585bde74d9692df314bfcb22dff73c6ceedc0d592cf7ef1eba84a',
    '6.3/selected/solution.h': 'aa9800673b0643fc1445d5a0c08f0c16034bdacd94a379f6cbc08d6b27244aa6',
    'main.cc': 'c3b4907b604d0f4b33c9782f4df748fb41f29484a139b37f308c27e5955fb129',
    'api.h': '05515ef8fa9646a642095123498b02d7226f012b07de6586a2caffadb94d069f',
    'board.h': '1bcdb81738102f4b15ec5cb42c597f22e78003364fb07800d44dacc39b9bde0f',
}


def records(path):
    with gzip.open(path, 'rt') as f:
        return [r for r in csv.DictReader(f) if r['rival'] == 'pachi']


def raw_rows(paths):
    versions, rows = None, {}
    for path in paths:
        with path.open() as f:
            for line in f:
                if not line.endswith('\n'):  # a concurrent writer is still appending
                    break
                item = json.loads(line)
                i = item['id']
                versions = versions or item['versions']
                assert i not in rows and 0 <= i < 512 and versions == item['versions']
                assert item['identity'] == [['Skill19', '1'], ['Pachi', '12.90 (no dcnn)']]
                row = {k: str(item.get(k, '')) for k in COLS}
                row['moves'] = ' '.join(map(str, item['moves']))
                if item['agreement'] != 'unfinished':
                    import arena
                    assert [arena.score(s) for s in item['scores']] == [item['diff'], item['peer_diff']]
                rows[i] = row
    assert versions and versions['policy'] == SOURCES['6.3/selected/policy.bin']
    for filename, key in ((PUBLIC / 'player.wasm', 'wasm'), (PUBLIC / 'engine.js', 'engine'),
                          (HERE / 'live.mjs', 'bridge')):
        assert digest(filename) == versions[key], filename
    return rows, versions


def audit(i, row, ref):
    import arena
    from referee import Board, LIMIT

    assert (row['rival'], row['seed'], row['side']) == ('pachi', ref['seed'], 'BW'[i % 2])
    assert row['side'] == ref['side']
    moves = list(map(int, row['moves'].split()))
    old = list(map(int, ref['moves'].split()))
    diff = next((j+1 for j, (a, b) in enumerate(zip(old, moves)) if a != b), None)
    if diff is not None:
        # Identical histories must give identical decisions until Pachi changes a move.
        assert 'BW'[(diff-1) % 2] != row['side'], (i, diff)
    b = Board()
    for move in moves:
        assert b.passes < 2 and b.ply < LIMIT
        b.play(move)
    decisions = (len(moves)+(row['side'] == 'B'))//2
    if row['agreement'] != 'unfinished':
        assert 0 <= int(row['trials']) <= decisions*3072
        scores = [('B+' if float(row[k]) > 0 else 'W+')+str(abs(float(row[k])))
                  for k in ('diff', 'peer_diff')]
        check = arena.judge(dict(side=row['side'], scores=scores), b)
        for key in ('result', 'agreement', 'diff', 'peer_diff'):
            assert str(check[key]) == row[key], (i, key)
    else:
        assert row['result'] == 'unresolved' and not any(row[k] for k in ('trials','diff','peer_diff'))
    return dict(id=i, seed=row['seed'], side=row['side'], decisions=decisions,
                new_simulations=row['trials'], black_minus_white=row['diff'],
                pachi_margin=row['peer_diff'], agreement=row['agreement'], result=row['result'],
                first_changed_ply=diff or '', moves_sha256=sha256(row['moves'].encode()).hexdigest())


class MoveMismatch(ValueError):
    def __init__(self, row, ply, computed, expected):
        from referee import vertex
        self.ply = ply
        self.actual = vertex(computed)
        self.expected = vertex(expected)
        super().__init__(f"Seed {row['seed']} {row['side']} move {ply}: native {self.actual}, recorded {self.expected}")


def native(go, row, executable=None):
    import arena
    from referee import vertex, action

    player = go / '6.3/selected'
    cmd = [str(executable or player / 'player'), '--seed', row['seed'], '--visits', '3072',
           '--policy', str(player / 'policy.bin')]
    with ExitStack() as stack:
        engine = arena.setup(stack, 'own', cmd)
        count = 0
        for k, p in enumerate(map(int, row['moves'].split())):
            side = 'BW'[k % 2]
            if side == row['side']:
                got = action(engine.ask('genmove '+side))
                if got != p:
                    raise MoveMismatch(row, k+1, got, p)
                count += 1
            else:
                engine.ask('play '+side+' '+vertex(p))
        n, trials = map(int, engine.ask('stats').split()[:2])
        assert n == count
        if row['agreement'] != 'unfinished':
            assert trials == int(row['trials'])
            assert arena.score(engine.ask('final_score')) == float(row['diff'])


def export(versions, rows, audited, binary):
    assert sorted(rows) == sorted(audited) == list(range(512))
    raw = io.StringIO()
    w = csv.DictWriter(raw, COLS, lineterminator='\n')
    w.writeheader()
    w.writerows(rows[i] for i in range(512))
    ARCHIVE.write_bytes(gzip.compress(raw.getvalue().encode(), mtime=0))
    assert records(ARCHIVE) == [rows[i] for i in range(512)]
    with (HERE / 'rematch.csv').open('w') as f:
        w = csv.DictWriter(f, list(audited[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(audited[i] for i in range(512))
    metadata = dict(**versions, native=binary, archive=digest(ARCHIVE), report=digest(HERE / 'rematch.csv'))
    (HERE / 'rematch.json').write_text(json.dumps(metadata, indent=2, sort_keys=True)+'\n')
    print(metadata)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('go', type=Path)
    p.add_argument('--input', type=Path, nargs='+')
    p.add_argument('--engine', type=Path, help='Native GTP executable, defaults to 6.3/selected/player')
    p.add_argument('--native', type=Path, required=True, help='Resumable ledger used only by this checker')
    p.add_argument('--begin', type=int, default=0, help='First game index, zero based')
    p.add_argument('--end', type=int, default=512, help='Game limit, exclusive')
    p.add_argument('--export', action='store_true', help='Write the archive and report after all 512 checks')
    args = p.parse_args()
    if not __debug__:
        raise RuntimeError('Python assertions are required')
    assert 0 <= args.begin < args.end <= 512
    go = args.go.resolve()
    for name, h in SOURCES.items():
        assert digest(go / name) == h, name
    sys.path.insert(0, str(go))
    original = records(go / '6.3/endpoint.csv.gz')
    assert len(original) == 512
    if args.input:
        rows, versions = raw_rows(args.input)
    else:
        versions = json.loads((HERE / 'rematch.json').read_text())
        assert digest(ARCHIVE) == versions['archive'] and digest(HERE / 'rematch.csv') == versions['report']
        rows = dict(enumerate(records(ARCHIVE)))
        with (HERE / 'rematch.csv').open() as f:
            published = list(csv.DictReader(f))
        assert len(rows) == len(published) == 512
    executable = (args.engine or go / '6.3/selected/player').resolve()
    binary = digest(executable)
    done, audited = {}, {}
    if args.native.exists():
        for line in args.native.read_text().splitlines():
            r = json.loads(line)
            assert r['binary'] == binary and r['id'] not in done
            done[r['id']] = r
    with args.native.open('a') as f:
        for i in range(args.begin, args.end):
            if i not in rows:
                continue
            row = rows[i]
            check = audit(i, row, original[i])
            if not args.input:
                assert {k: str(v) for k, v in check.items()} == published[i], i
            key = dict(id=i, binary=binary, record=sha256(json.dumps(row, sort_keys=True).encode()).hexdigest())
            if i in done:
                assert done[i] == key, i
            else:
                native(go, row, executable)
                print(json.dumps(key), file=f, flush=True)
                print(i, row['side'], check['decisions'], check['new_simulations'], row['result'], flush=True)
            audited[i] = check
    print('Games', len(audited), 'decisions', sum(r['decisions'] for r in audited.values()),
          'new simulations', sum(int(r['new_simulations'] or 0) for r in audited.values()))
    print(Counter((r['side'],r['result']) for r in audited.values()),
          Counter(r['agreement'] for r in audited.values()))
    print('Author and rematch outcomes', Counter((original[i]['result'], item['result'])
                                                for i, item in audited.items()))
    print('Pachi changed a move first', sum(bool(r['first_changed_ply']) for r in audited.values()))
    if args.export:
        assert args.input
        export(versions, rows, audited, binary)


if __name__ == '__main__':
    main()
