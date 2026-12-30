"""Build the source and reset data only. Flight logs are never read."""
import argparse
import base64
from hashlib import sha256
import json
import math
from pathlib import Path
import struct

DEST = Path(__file__).resolve().parents[2] / 'docs/lab/drone'
REVISION = '1eee18e784b768a96a762386da5f245502f4fa72'
POLICY = 'f707ba09624a89601782fecd63a5e48c0b85a3f894b5ac769a106ea921d705f4'


def pack(checkout, results):
    data = json.loads((results/'starts.json').read_text())
    assert sorted(map(int, data['starts'])) == [*range(250000, 250100), *range(701000, 701032)]
    assert data['model']['order'] == [0, 1, 2, 3, 1]
    values = {}
    for seed, x in data['starts'].items():
        state = [*x['pos'], *x['quat'], *x['gates'], *x['rotations'], *x['poles'], x['mass'], *x['J'], *x['inv']]
        assert len(state) == 66 and all(map(math.isfinite, state)) and 0.03 < x['mass'] < 0.06
        values[seed] = base64.b64encode(struct.pack('<66f2I', *state, *x['key'])).decode('ascii')
    source = (checkout/'extensions/drone/racer.py').read_bytes()
    assert sha256(source).hexdigest() == POLICY
    (DEST/'racer.py.txt').write_bytes(source)
    (DEST/'LICENSE-Policy.txt').write_bytes((checkout/'LICENSE').read_bytes())
    config = dict(revision=REVISION, policy=POLICY, bridge=sha256((DEST/'bridge.py').read_bytes()).hexdigest(),
                  model=data['model'], starts=values)
    (DEST/'starts.js').write_text('// Derived from native resets by tools/drone/pack.py\nexport const data='
                                  + json.dumps(config, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout', type=Path)
    p.add_argument('results', type=Path)
    pack(**vars(p.parse_args()))
