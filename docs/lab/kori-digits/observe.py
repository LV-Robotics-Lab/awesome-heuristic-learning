"""Run the pinned NumPy sources and record real arguments, intermediate results and output."""
from pathlib import Path
import json
import sys
import numpy as np
import center

DIRS = [(-2,0),(2,0),(0,-2),(0,2)]
SIZES = (147,154)
FILES = {n:compile(Path(f'{n}.py').read_bytes(),f'{n}.py','exec') for n in SIZES}


class Powers:
    """Match the native 64-bit NumPy default on wasm32."""
    def __getitem__(self, key):
        return np.c_[key].astype(np.int64)


class Bindings(dict):
    """Keep both programs byte-identical and capture NumPy calls they make."""
    def __init__(self):
        super().__init__()
        self.paths = []
        self.fft = type('FFT', (), {'irfftn':staticmethod(self.irfftn)})()

    def gradient(self, *args):
        self.paths.append('gradient')
        return np.gradient(*args)

    def irfftn(self, *args):
        self.paths.append('fft.irfftn')
        return np.fft.irfftn(*args)

    def argmin(self, scores):
        self.paths.append('argmin')
        self.scores = scores
        return np.argmin(scores)

    def __getitem__(self, key):
        if key == 'c_':
            return Powers()
        if key == 'gradient':
            return self.gradient
        if key == 'fft':
            return self.fft
        if key == 'argmin':
            return self.argmin
        return super().__getitem__(key)


def compute(n, X, record=None):
    ns = Bindings()
    ns['X'] = X
    exec(FILES[n], ns)
    result = int(ns['p'])
    if record:
        record(n, result, ns.scores.tolist(), ns.paths)
    return result


def trace(pixels, selected):
    original = np.asarray(json.loads(pixels),dtype=float).reshape(1,28,28)
    rows = []
    def add(pos, stack, **kv):
        rows.append(dict(pos=pos, d=direction, stack=stack, **kv))
    def capture(frame,event,ret):
        if frame.f_code is center.center.__code__:
            f = frame.f_locals
            if event == 'line':
                if frame.f_lineno==11:
                    add(4,['center','sum'],mass=int(f['w'][0]))
                if frame.f_lineno==12:
                    add(5,['center','rint'],dy=int(f['iy'][0]))
                if frame.f_lineno==13:
                    add(6,['center','rint'],dx=int(f['ix'][0]))
            elif event=='return' and ret is not None:
                add(7,['center','move'],fixed=ret.astype(int).ravel().tolist())
        return capture
    def classify(z, start):
        def record(n, p, scores, paths):
            add(start+SIZES.index(n), [f'{n}.py'], calls=paths, n=n, p=p, scores=scores)
        for n in SIZES:
            compute(n,z[0],record)
    for direction in [d for d in range(4) if d!=selected]+[selected]:
        i,j=DIRS[direction]
        z=center.move(original,i,j)
        add(1,['move'],shifted=z.astype(int).ravel().tolist(),dy=i,dx=j)
        classify(z,2)
        # An empty image is outside center.py's stated domain.
        if not np.any(z):
            rows[-1]['empty']=True
            continue
        before=sys.gettrace()
        try:
            sys.settrace(capture)
            corrected=center.center(z)
        finally:
            sys.settrace(before)
        classify(corrected,8)
    return json.dumps(rows,separators=(',',':'))
