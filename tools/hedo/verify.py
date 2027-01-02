"""Compare a local checkout of the pinned release with in-memory Python observation."""
import hashlib
import json
import sys
import types
from pathlib import Path
import numpy as np

LAB = Path(__file__).resolve().parents[2]/'docs/lab/hedo'
sys.path.insert(0, str(LAB))
from observe import Cloth


def load(file):
    data = (Path(sys.argv[1])/file).read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    assert f"'{file}':'{digest}'" in (LAB/'source.js').read_text()
    return data.decode()


def sha(coords):
    return hashlib.sha256(coords.astype('<f4').tobytes()).hexdigest()


example, rule = load('example.py'), load('rule.py')
release = types.ModuleType('rule')
sys.modules['rule'] = release
exec(compile(rule,'rule.py','exec'),release.__dict__)
reference = []


def capture(message):
    x = sys._getframe(1).f_locals['x']
    reference.append(dict(report=message, xyz_f32=sha(x),lowest=float(x[:,2].min())))


exec(compile(example,'example.py','exec'),{'print':capture})
run = Cloth(example,rule)
observed = []
for i in range(150):
    batch = run.advance()
    assert sum(e['pos']==30 for e in batch)==10
    if (i+1)%30 == 0:
        record = batch[-1]
        x = next(e['xyz'] for e in reversed(batch) if 'xyz' in e)
        original = reference[i//30]
        assert record['report']==original['report']
        assert sha(x)==original['xyz_f32']
        observed.append(original)
print(json.dumps(dict(numpy=np.__version__,checkpoints=observed),indent=2))
