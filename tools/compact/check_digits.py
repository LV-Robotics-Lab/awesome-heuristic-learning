"""Run the two pinned NumPy submissions unchanged on individual MNIST images."""
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

PINS = {
    154: 'fc5c9c26a0b8a3070219a59473ef96804cbcdb145dfe48d835455f2bad2e5b39',
    147: '22345f8d748d5aeabf18893c5cd561295b8d480273e78e7b5d595b988540937a',
}


def checked(data, digest):
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('Unexpected input digest')
    return data


def run(folder):
    raw = (folder / 'data.js').read_text()
    line = next(s for s in raw.splitlines() if s.startswith('window.sweet = '))
    records = json.loads(line.split(' = ', 1)[1].rstrip(';'))['records']
    images = gzip.decompress(checked((folder / 't10k-images-idx3-ubyte.gz').read_bytes(),
        '8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6'))
    labels = gzip.decompress(checked((folder / 't10k-labels-idx1-ubyte.gz').read_bytes(),
        'f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6'))
    x = np.frombuffer(images, dtype=np.uint8, offset=16).reshape(10000, 28, 28)
    y = np.frombuffer(labels, dtype=np.uint8, offset=8)
    assert len(y) == 10000 and np.dtype(int).itemsize == 8
    print('NumPy', np.__version__)
    for record, size in zip(records[:2], PINS, strict=True):
        # Only the two reviewed programs above can pass this check. The surrounding
        # JavaScript and other entries are never evaluated.
        data = checked(bytes(b for _, b, _ in record), PINS[size])
        assert len(data) == size
        code = compile(data, f'mnist-{size}.py', 'exec')
        decisions = bytearray()
        for image in x:
            scope = {'X': image}
            exec(code, scope)
            p = int(scope['p'])
            assert 0 <= p < 10
            decisions.append(p)
        correct = int(np.count_nonzero(np.frombuffer(decisions, np.uint8) == y))
        print(size, correct, hashlib.sha256(decisions).hexdigest(), flush=True)
        (folder / f'numpy-{size}.bin').write_bytes(decisions)


if __name__ == '__main__':
    run(Path(sys.argv[1]))
