"""Check the five-jet policy against unmodified BEACON (arXiv 2607.11565v1, Algorithm 8)."""
import argparse
import csv
import hashlib
import importlib.util
import os
from pathlib import Path
import random

import numpy as np

PIN = {
    'init_field.dat': '5e6356332c118d2670b50255ea40105edbdd6379fad4c4161796821d98ab1a22',
    'shkadov.py': '2cac0d8774dbd7f38c0ed1a48e15edc35e29da4179ef9569d5112501e7ec3d21',
}
WARMUPS = [197, 68, 28, 121]


def choose(obs, history, previous, rule, t):
    if rule == 'off':
        return np.zeros(5)
    windows = obs.reshape(5, 10)
    start, middle, last = windows[:, 0], windows[:, 5], windows[:, 9]
    slope = last - start
    curvature = middle - .5 * (start + last)
    feature = ((windows-1.).mean(axis=1) - .5847514 * slope
               + .9217264 * curvature - .2278599 * (last-1.))
    history.append(feature.clip(-5., 5.))
    selected = history[max(0, t-11)] if rule == 'paper' else history[t]
    u = -.3475133 * selected * np.array([.95**j for j in range(5)]) + .0263648
    u[np.abs(u) < .05] = 0.
    return (.84*previous + (1.-.84)*u.clip(-1., 1.)).clip(-1., 1.)


def digest(*arrays):
    h = hashlib.sha256()
    for a in arrays:
        h.update(np.asarray(a, dtype='<f8').tobytes())
    return h.hexdigest()


def run(make, seed, rule, writer, out):
    random.seed(seed)
    np.random.seed(seed)
    env = make()
    assert (env.n_jets, env.nx, env.ndt_act, env.n_act) == (5, 1100, 50, 400)
    assert random.Random(seed).randint(0, env.rand_steps) == WARMUPS[seed]
    if seed == 0 and rule == 'paper':
        # State before the random part of reset. No actions or trajectories.
        np.stack([env.h_init, env.q_init]).astype('<f8').tofile(out/'film.bin')
    obs, _ = env.reset()
    history, u, total = [], np.zeros(5), 0.
    writer.writerow([seed, rule, 0, *u, 0., 0., digest(env.h, env.q)])
    for t in range(env.n_act):
        u = choose(obs, history, u, rule, t)
        obs, r, done, trunc, _ = env.step(u.copy())
        total += float(r)
        if done != (t == 399) or done != trunc:
            raise RuntimeError((seed, rule, t, done, trunc))
        writer.writerow([seed, rule, t+1, *u, r, total, digest(env.h, env.q)])
    print(seed, rule, total, 'height', np.min(env.h), np.max(env.h), 'q', np.min(env.q), np.max(env.q), flush=True)
    env.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('upstream', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    out = args.out.resolve()
    out.mkdir(exist_ok=True, parents=True)
    os.chdir(args.upstream)
    for filename, h in PIN.items():
        if hashlib.sha256(Path(filename).read_bytes()).hexdigest() != h:
            raise ValueError('Unexpected source '+filename)
    spec = importlib.util.spec_from_file_location('shkadov', 'shkadov.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    with (out/'film.csv').open('w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['seed','rule','step','u1','u2','u3','u4','u5','reward','return','height_flow_sha256'])
        for seed in range(len(WARMUPS)):
            for rule in ('paper', 'off', 'instant'):
                run(mod.shkadov, seed, rule, w, out)
                f.flush()


if __name__ == '__main__':
    main()
