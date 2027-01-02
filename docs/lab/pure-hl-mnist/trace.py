"""Capture NumPy calls at the API boundary, never the internals of NumPy."""
import json
from engine import classify
import numpy as np


class Monitor:
    def __init__(self, lib, calls, prefix='np.'):
        self.lib, self.calls, self.prefix = lib, calls, prefix

    def __getattr__(self, key):
        if key == 'fft':
            return Monitor(np.fft, self.calls, 'np.fft.')
        f = getattr(self.lib, key)
        path = 'classify › ' + self.prefix + key

        def wrapped(*args, **kw):
            if self.calls and self.calls[-1]['path'] == path:
                self.calls[-1]['n'] += 1
            else:
                self.calls.append(dict(path=path, n=1))
            return f(*args, **kw)

        return wrapped


def run(image, size, packed):
    calls = []
    monitor = Monitor(np, calls)
    stream = classify(image.to_py(), size, bytes(packed.to_py()), monitor)
    for tag, output in stream:
        final = tag == 'answer'
        a = np.asarray(output[1] if final else output)
        item = dict(tag=tag, pos=stream.gi_frame.f_lineno-1, owner='classify', calls=calls,
                    data=a.ravel().tolist(), shape=a.shape, last=final, digit=int(output[0]) if final else None)
        yield json.dumps(item, allow_nan=False)
        calls.clear()
