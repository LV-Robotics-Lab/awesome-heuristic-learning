"""Evaluate the published switching law in the upstream BEACON environment."""
import argparse
import csv
import hashlib
import importlib.util
from pathlib import Path
import time

import numpy as np

REVISION = '0a8a2387580f7dc699da0484d9fd42c7f56cfd0e'
SOURCE = f'https://raw.githubusercontent.com/jviquerat/beacon/{REVISION}/beacon/mixing/mixing.py'
SHA256 = '3daa5e7fbfcb0d1d766c3558ab40b5f980e516ce51d48a23c444b4538a8d4519'
SCHEDULES = {'paper': 4, 'constant': 100, 'fast': 1}


def load(path):
    assert hashlib.sha256(path.read_bytes()).hexdigest() == SHA256
    spec = importlib.util.spec_from_file_location('mixing', str(path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.mixing()


def act(t, hold=4):
    return (1, 2)[(t // hold) % 2]


def digest(*arrays):
    h = hashlib.sha256()
    for field in arrays:
        h.update(np.asarray(field, dtype='<f8').tobytes(order='C'))
    return h.hexdigest()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path, help=SOURCE)
    p.add_argument('table', type=Path)
    p.add_argument('--schedule', nargs='+', choices=SCHEDULES, default=list(SCHEDULES))
    p.add_argument('--save', type=Path, help='Optionally dump raw fields for diagnostics')
    args = p.parse_args()
    env = load(args.source)
    assert env.n_act == 100 and env.ndt_act == 250
    if args.save:
        args.save.mkdir(exist_ok=True, parents=True)
    with args.table.open('w', newline='') as stream:
        w = csv.writer(stream, lineterminator='\n')
        w.writerow(['schedule','step','action','reward','total','dye_sha256','uvp_sha256'])
        for name in args.schedule:
            t0 = time.monotonic()
            env.reset()
            total = 0.
            for i in range(env.n_act):
                a = act(i, SCHEDULES[name])
                _, r, done, _, _ = env.step(a)
                assert done == (i == env.n_act - 1)
                assert np.isfinite(r)
                total += float(r)
                w.writerow([name, i+1, a, repr(float(r)), repr(total),
                            digest(env.C), digest(env.u, env.v, env.p)])
                stream.flush()
                if args.save:
                    np.stack([env.C,env.u,env.v,env.p]).astype('<f8').tofile(
                        args.save/f'{name}-{i+1}.bin')
                if i < 3 or (i+1) % 10 == 0:
                    print(name, i+1, '%.9f' % total, f'{time.monotonic()-t0:.2f}s',flush=True)
    env.close()


if __name__ == '__main__':
    main()
