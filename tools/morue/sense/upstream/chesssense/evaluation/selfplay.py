"""Self-play: one version plays itself. Keeps positions without check, their search scores and the game results.

python evaluation/selfplay.py data/first.pos --games 8000 --seed 1                      piece values only, the very first step
python evaluation/selfplay.py data/next.pos --table data/first.bin --games 8000 --seed 2 --branch 0.3

Records have 40 bytes, read by struct Pos in model.h. Flag 1: the move chosen by the search is a capture or a promotion.
Flag 2: the position comes from a random move outside the game (--branch). It covers positions in which one side
has gone wrong, which a search sees all the time and a game almost never."""

import argparse
import os
import random
import sys
import time
from multiprocessing import Pool
from pathlib import Path

import chess
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
from uci import Engine

_eng = None
_unit = 1.0


def init(engine, table, scale):
    global _eng, _unit
    _unit = 208 / scale
    _eng = Engine(engine, {"CS_TABLE": table} if table else {})


RECORD = np.dtype(
    [
        ("bb", "<u8", 2),  # all white pieces, all black pieces
        ("pc", "u1", 16),  # 4 bits per piece in order of the squares: colour * 6 + type
        ("game", "<u4"),
        ("y", "<i2"),  # search score, White's view
        ("info", "u1"),  # bits 0-1: result * 2; bit 2: Black to move; bits 3-4: flags
        ("rest", "u1"),  # bits 0-3: castling rights; bits 4-7: file of a possible en passant capture + 1
    ]
)


def encode(b, y, flags):
    occ = b.occupied
    white = b.occupied_co[True]
    v = shift = 0
    while occ:
        low = occ & -occ
        v |= (b.piece_type_at(low.bit_length() - 1) - 1 + (0 if white & low else 6)) << shift
        shift += 4
        occ ^= low
    c = b.castling_rights
    castling = (c >> 7 & 1) | (c & 1) << 1 | (c >> 63 & 1) << 2 | (c >> 56 & 1) << 3
    ep = (b.ep_square & 7) + 1 if b.ep_square is not None and b.has_pseudo_legal_en_passant() else 0
    y = max(-32000, min(32000, round(y)))
    return (white, b.occupied_co[False]), np.frombuffer(v.to_bytes(16, "little"), "u1"), 0, y, (not b.turn) << 2 | flags << 3, castling | ep << 4


def game(job):
    seed, nodes, branch = job
    rng = random.Random(f"self-play-{seed}")
    b = chess.Board()
    for _ in range(rng.choice((6, 7, 8, 9))):
        moves = sorted(b.legal_moves, key=chess.Move.uci)
        if not moves:
            return None
        b.push(rng.choice(moves))
    fen, moves, rows = b.fen(), [], []
    _eng.new_game()
    result = 0.5

    def record(mv, kind, v, extra=0):
        if kind == "cp" and mv and not b.is_check():
            m = chess.Move.from_uci(mv)
            noisy = b.is_capture(m) or m.promotion is not None
            rows.append(encode(b, (1 if b.turn else -1) * v * _unit, noisy | extra))

    while not (b.halfmove_clock >= 100 or b.is_repetition(3) or b.is_insufficient_material() or len(moves) >= 300):
        if branch and rng.random() < branch:
            legal = list(b.legal_moves)
            if legal:
                m = rng.choice(legal)
                b.push(m)
                if not b.is_check() and not b.is_game_over():
                    record(*_eng.go(fen, [*moves, m.uci()], nodes), 2)
                b.pop()
        mv, kind, v = _eng.go(fen, moves, nodes)
        if mv is None:
            if b.is_check():
                result = 0.0 if b.turn else 1.0
            break
        record(mv, kind, v)
        b.push(chess.Move.from_uci(mv))
        moves.append(mv)
    out = np.array(rows, RECORD)
    out["game"] = seed % (1 << 32)
    out["info"] |= int(result * 2)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--table", help="table of the playing version; none = piece values only")
    ap.add_argument("--engine", default=str(ROOT / "build/engine"))
    ap.add_argument("--games", type=int, default=8000)
    ap.add_argument("--nodes", type=int, default=2000, help="positions searched per move")
    ap.add_argument("--branch", type=float, default=0.0, help="chance per move to also try and search a random move")
    ap.add_argument("--scale", type=int, default=200, help="SCALE the engine was built with, in percent; the saved scores are without it")
    ap.add_argument("--seed", type=int, required=True)
    ap.add_argument("--workers", type=int, default=os.cpu_count())
    o = ap.parse_args()
    t, n, k = time.time(), 0, 0
    jobs = [(o.seed * 1_000_000 + i, o.nodes, o.branch) for i in range(o.games)]
    Path(o.out).parent.mkdir(parents=True, exist_ok=True)
    with Pool(o.workers, init, (o.engine, o.table, o.scale)) as pool, open(o.out + ".tmp", "wb") as f:
        for g in pool.imap(game, jobs, chunksize=8):
            if g is not None and len(g):
                g.tofile(f)
                n, k = n + len(g), k + 1
    Path(o.out + ".tmp").rename(o.out)
    print(f"{k} games, {n} positions, {time.time() - t:.0f} s")


if __name__ == "__main__":
    main()
