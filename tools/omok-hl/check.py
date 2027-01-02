"""Compare the observed player against unmodified, pinned native CPython."""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import sys

lab = Path(__file__).resolve().parents[2] / 'docs/lab/omok-hl'
sys.dont_write_bytecode = True
sys.path.insert(0, str(lab))
from observe import Match

folder = Path(sys.argv[1]).resolve()
hashes = re.findall(r"'([\w.]+)':'([0-9a-f]{64})'", (lab/'source.js').read_text())
assert len(hashes) == 3 and not (folder/'config.json').exists()
for name, expected in hashes:
    assert hashlib.sha256((folder / name).read_bytes()).hexdigest() == expected
spec = importlib.util.spec_from_file_location('engine',folder/'engine.py')
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)
game = Match(folder)
baseline = [engine.load(str(folder)), engine.load(str(folder))]
seen = set()
fixture = json.loads((Path(__file__).parent/'verified.json').read_text())



def compare(moves, budget):
    side = len(moves) % 2
    ref = baseline[side]
    point, used = ref.choose(moves, budget)
    trace = json.loads(game.run(moves, budget))
    end = trace[-1]
    seen.update(e['pos'] for e in trace)
    assert end['pos'] == 901 and (point, used) == (end['point'], end['used'])
    assert end['owner'] == 'Searcher.choose'
    if used:
        root = ref.root
        rows = end['rows']
        assert [row[:2] for row in rows] == [list(r) for r in zip(root.moves, root.pri)]
        assert [r[2] for r in rows[:len(root.N)]] == root.N
        assert [engine.LOST if r[4] else r[3] for r in rows[:len(root.Q)]] == root.Q
    else:
        assert end['rows'] == []
    return point, used


def finished(moves):
    own = set(moves[::-2])
    x, y = moves[-1] % 15, moves[-1] // 15
    return any(all(0 <= x+i*a < 15 and 0 <= y+i*b < 15 and
                   (y+i*b)*15+x+i*a in own for i in range(j-4,j+1))
               for j in range(5) for a,b in ((1,0),(0,1),(1,1),(1,-1)))


for budget in (128, 512):
    moves, log = [], []
    while len(moves)<225:
        move, used = compare(moves, budget)
        assert move not in moves
        moves.append(move)
        log.append([move,used])
        if finished(moves):
            break
    print(budget,'moves',len(log),'first',log[:3],'last',log[-1])
    assert log == fixture['selfPlay'][str(budget)]
for case in fixture['singlePositions']:
    moves,budget = case['moves'],case['budget']
    observed = compare(moves,budget)
    assert list(observed) == case['result']
    print(budget,moves,observed)
print('Observed lines',sorted(seen))
