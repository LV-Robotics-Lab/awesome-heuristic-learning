"""Observe selected statements in the SHA-checked round-five player.

Each hook is on the original physical line. It only reads scalars and copies
root statistics. No evaluation, tie break or search limit is replaced here.
"""
import json
import sys
from pathlib import Path

# Expressions sampled after the statement, except just before returns.
_AFTER = {
    893: '_stop(893)',
    908: '_stop(908, hits=cells_of(x, OFF[s]))',
    911: '_stop(911, hits=cells_of(x, OFF[1 - s]))',
    915: '_stop(915, point=move)',
    919: '_stop(919, point=move)',
    925: '_stop(925, score=root.v0)',
    748: 'node is self.root and _stop(748, stats=True)',
    766: 'node is self.root and _stop(766, stats=True)',
    800: 'node is root and sims == 1 and i >= 0 and _stop(800, point=root.moves[i], stats=True)',
    868: 'node is root and sims in (1, 8, 32, 128, 512, 2048, 8192) and _stop(868, stats=True, used=self.sims+sims, point=root.moves[i])',
    873: '_stop(873, stats=True, used=self.sims)',
    937: '_stop(937, stats=True, point=root.moves[best], used=self.sims)',
    942: '_stop(942, stats=True, point=root.moves[best], used=self.sims)',
}
_BEFORE = {
    910: '_stop(910, hits=cells_of(x, OFF[s]))',
    913: '_stop(913, hits=cells_of(x, OFF[1 - s]))',
    917: '_stop(917, point=move)',
    921: '_stop(921, point=move)',
    931: '_stop(931, stats=True, used=self.sims)',
    935: '_stop(935, stats=True, point=m, used=self.sims)',
    949: '_stop(949, stats=True, used=self.sims)',
    950: '_stop(950, stats=True, point=root.moves[best], used=self.sims)',
    901: '_stop(901, point=move, used=used, stats=bool(used))',
}


class Match:
    def __init__(self, directory):
        folder = Path(directory)
        source = folder / 'engine.py'
        lines = source.read_text(encoding='utf8').splitlines()
        for n, hook in _BEFORE.items():
            row = lines[n - 1]
            lines[n - 1] = ' ' * (len(row) - len(row.lstrip())) + hook + '; ' + row.lstrip()
        for n, hook in _AFTER.items():
            lines[n - 1] = lines[n - 1].split('#')[0].rstrip() + '; ' + hook
        # Load the same complete tables as player.py, keeping one tree per side.
        self.events = []
        events = self.events

        def stop(pos, *, point=None, hits=None, used=None, stats=False, score=None):
            frame, path = sys._getframe(1), []
            while frame and frame.f_globals is scope:
                path.append(frame.f_code.co_qualname)
                frame = frame.f_back
            owner = ' › '.join(reversed(path))
            rows = []
            if stats:
                root = active.root
                for i, cell in enumerate(root.moves or ()):
                    tried = i < len(root.N)
                    q = root.Q[i] if tried else None
                    rows.append([cell, root.pri[i], root.N[i] if tried else 0,
                                 q if q != scope['LOST'] else None, q == scope['LOST']])
            events.append(dict(pos=pos, owner=owner, calls=[dict(path=owner, n=1)],
                               rows=rows, hits=hits, used=used, point=point, score=score))

        scope = dict(__name__='engine', _stop=stop)
        exec(compile('\n'.join(lines), str(source), 'exec'), scope)
        load = scope['load']
        self.players = [load(str(folder)), load(str(folder))]

        def run(moves, budget):
            nonlocal active
            events.clear()
            active = self.players[len(moves) % 2]
            if budget:
                active.choose(moves, budget)
            else:
                active.set_position(moves)
            return json.dumps(events, separators=(',', ':'))

        active = None
        self.run = run


def install(directory):
    sys.setrecursionlimit(10_000)
    # Explicitly collect obsolete search trees between matches. The player
    # disables automatic GC for throughput during a game.
    import gc
    games = []

    def run(request):
        moves, budget, reset = json.loads(request)
        if reset or not games:
            games.clear()
            gc.collect()
            games.append(Match(directory))
        return games[0].run(moves, budget)
    return run
