"""Identify Edward's code + MCTS positions in the 512 public games.

Pass a local copy of site/index.html from the pinned release. No browser or
network is required. Compare the stones, sampled move, color, margin and length.
"""
import argparse
import csv
import gzip
import hashlib
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
URL = ("https://raw.githubusercontent.com/SASUKE40/astra-go-ablation/"
       "2a3950c81d7cb65a54e476893dd22e203d120a50/site/index.html")
ARCHIVE = HERE.parents[1] / "docs/media/sources/go63-games.csv.gz"


def checked(path, expected):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected input {path}")
    return data


def near(i):
    y, x = divmod(i, 19)
    for k in (i - 1, i + 1, i - 19, i + 19):
        if 0 <= k < 361 and abs(k % 19 - x) + abs(k // 19 - y) == 1:
            yield k


ADJ = [list(near(i)) for i in range(361)]


def remove_if_captured(board, i):
    color = board[i]
    todo, stones = [i], {i}
    while todo:
        for j in ADJ[todo.pop()]:
            if not board[j]:
                return
            if board[j] == color and j not in stones:
                stones.add(j)
                todo.append(j)
    for j in stones:
        board[j] = 0


def positions(moves, ply):
    # For already adjudicated moves. There is no independent ko or score check.
    board = [0] * 361
    for n, point in enumerate(moves):
        if point != 361:
            assert 0 <= point < 361 and not board[point]
            side = 1 + n % 2
            board[point] = side
            for q in ADJ[point]:
                if board[q] == 3 - side:
                    remove_if_captured(board, q)
        if n + 1 == ply:
            yield bytes(board)
    yield bytes(board)


def points(paths):
    cells = [0] * 361
    assert len(paths) == 3 and paths[1] == paths[2]
    for side, path in enumerate(paths[:2], 1):
        for x, y in re.findall(r'M(\d+) (\d+)h0', path):
            i = (int(x) - 24) // 16 + 19 * ((int(y) - 24) // 16)
            assert 0 <= i < 361 and cells[i] == 0
            cells[i] = side
    return bytes(cells)


def text_in(html, tag, key):
    return html.split(f'<{tag} class="game {key}">', 1)[1].split(f'<{tag} class="game ', 1)[0]


def run(html, games, dest):
    heads = html.split('<div class="position"', 1)[1].split('</h3>', 1)[0]
    assert 'gd01' in heads
    info = html.split('<div class="note" aria-live="polite">', 1)[1]
    for label, method in zip('dapc', ['Direct', 'Astra + MCTS', 'Code + MCTS', 'Search']):
        rows = [text_in(html, 'div', f'g{label}{k:02d}').split('</div>', 1)[0] for k in range(1, 33)]
        print(method, sum('>Won by ' in r for r in rows), 'wins,', sum('>Resumed<' in r for r in rows), 'resumed')
    verified = []
    for k in range(1, 33):
        key = f'gp{k:02d}'
        head = text_in(html, 'div', key).split('</div>', 1)[0]
        board = text_in(html, 'g', key)
        desc = text_in(info, 'div', key)
        ply, length = map(int, re.search(r'Move (\d+) of (\d+)', desc).groups())
        point = re.search(r'<strong>([^<]+)</strong>', desc)[1]
        result, margin = re.search(r'(Won|Lost) by ([\d.]+) pts', head).groups()
        side = 'B' if '>Black<' in head else 'W'
        frames = [points(re.findall(r'<path d="([^"]+)"', board.split(f'<g class="{stage}">', 1)[1].split('</g>', 1)[0])) for stage in ('mid', 'end')]
        found = []
        for j, g in enumerate(games):
            if g['side'] != side or abs(float(g['diff'])) != float(margin) or (g['result'] == 'win') != (result == 'Won'):
                continue
            moves = list(map(int, g['moves'].split()))
            if len(moves) != length:
                continue
            i = moves[ply-1]
            vertex = 'pass' if i == 361 else 'ABCDEFGHJKLMNOPQRST'[i % 19] + str(19 - i // 19)
            if point.lower() == vertex.lower():
                if list(positions(moves, ply)) == frames:
                    found.append((k, j + 1, g['seed'], side, ply, point, length, g['diff'], g['result']))
        assert len(found) == 1, (k, found)
        verified.extend(found)
    assert [r[1] for r in verified] == list(range(1, 33))
    assert len({r[2] for r in verified}) == 16
    assert sum(r[-1] == 'win' for r in verified) == 22
    with dest.open('w') as f:
        out = csv.writer(f, lineterminator='\n')
        out.writerow('edward_game gallery_game archive_seed side sampled_ply move total_plies black_minus_white result'.split())
        out.writerows(verified)
    print('Unique matching games', len(verified), 'matched board positions', len(verified)*2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path, help=URL)
    parser.add_argument("--out", type=Path, default=HERE / "edward.csv")
    args = parser.parse_args()
    source = checked(args.site, "5acba9701102ec63c4a1e227e1654873886071c68e1a465f01e098bba2e33a96")
    raw = checked(ARCHIVE, "b78a017da06585bde74d9692df314bfcb22dff73c6ceedc0d592cf7ef1eba84a")
    records = [g for g in csv.DictReader(gzip.decompress(raw).decode().splitlines()) if g['rival'] == 'pachi']
    assert len(records) == 512
    run(source.decode(), records, args.out)
