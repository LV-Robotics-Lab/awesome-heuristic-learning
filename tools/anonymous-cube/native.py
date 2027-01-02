"""Reference from the unmodified demo.py and the author's default transcript."""
from pathlib import Path
import hashlib, json, sys, types
here = Path(__file__).resolve().parent
base = here.parents[1] / 'docs/lab/anonymous-cube/upstream'
for name in ('cube','small','demo'):
    code = (base/(name+'.py.txt')).read_bytes()
    mod = sys.modules[name] = types.ModuleType(name)
    exec(compile(code, name+'.py', 'exec'), mod.__dict__)
import cube, demo
oracle=json.loads((here/'walk.json').read_text())
rows=[]
for seed in range(-1,10):
    trial=None if seed<0 else seed
    a=demo.run(trial=trial)
    d=cube.device(trial)
    if trial is None:
        assert (d.read(),a.probes,a.frames,a.plan)==tuple(oracle[k] for k in ('goal','moves','frames','plan'))
    d.state=cube.scrambled(cube.EXAMPLE)
    def sample():
        return ''.join(d.state).translate(str.maketrans(cube.FACES,d.colors))+d.read()
    key=sample()
    for move in a.probes+a.plan:
        d.press(move)
        key += str(move)+':'+d.labels[move]+':'+sample()
    assert d.state==cube.HOME
    rows.append(dict(wiring=seed, probes=len(a.probes), turns=len(a.plan), sha256=hashlib.sha256(key.encode()).hexdigest()))
print(json.dumps(rows,indent=2))
