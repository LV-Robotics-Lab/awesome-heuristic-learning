"""Minimal UCI wrapper for engine processes, shared by self-play, the referee and the rules."""

import os
import re
import subprocess

SCORE = re.compile(r" score (cp|mate) (-?\d+)")


class Engine:
    def __init__(self, path, env=None, options=None):
        self.p = subprocess.Popen(
            [path] if isinstance(path, str) else path,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            bufsize=1 << 16,
            env={"PATH": os.environ.get("PATH", ""), **(env or {})},
        )
        for k, v in {"Hash": 16, "Threads": 1, **(options or {})}.items():
            self.send(f"setoption name {k} value {v}")
        self.sync()

    def send(self, s):
        self.p.stdin.write(s + "\n")
        self.p.stdin.flush()

    def _line(self):
        s = self.p.stdout.readline()
        if not s:
            raise RuntimeError(f"engine died: exit={self.p.wait()}")
        return s

    def sync(self):
        self.send("isready")
        while self._line().strip() != "readyok":
            pass

    def new_game(self):
        self.send("ucinewgame")
        self.sync()

    def go(self, fen, moves, limit, unit="nodes"):
        """Searches limit nodes (or depth). Returns (move or None, score type, score) for the side to move; 100 cp is one endgame pawn."""
        tail = " moves " + " ".join(moves) if moves else ""
        self.send(f"position fen {fen}{tail}\ngo {unit} {limit}")
        info = ""
        while True:
            s = self._line()
            if s.startswith("info ") and " score " in s:
                info = s
            elif s.startswith("bestmove"):
                move = s.split()[1]
                m = SCORE.search(info)
                kind, val = (m[1], int(m[2])) if m else ("cp", 0)
                return (None if move == "(none)" else move), kind, val

    def raw_eval(self, fen):
        self.send(f"position fen {fen}\neval")
        while True:
            s = self._line().strip()
            if s.startswith("raw "):
                return None if s == "raw none" else int(s[4:])

    def close(self):
        self.send("quit")
        self.p.wait()
