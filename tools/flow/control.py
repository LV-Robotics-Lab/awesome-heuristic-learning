"""Native rollouts for Algorithms 11 and 12 of arXiv 2607.11565v1."""
import argparse
import csv
import hashlib
import importlib.util
import os
from pathlib import Path

import numpy as np

# jviquerat/beacon @ 0a8a2387580f7dc699da0484d9fd42c7f56cfd0e
CHECKSUMS = {
    'init_field.dat': 'f9a16aff221d7d158bef49c2d624560585f0366aa0fc3438f5ccce01d8d3b0d5',
    'sloshing.py': 'f423a451b5365da2f9b338975983c7462c60028c1cbf094c51de8acf9bb2dae8',
    'vortex.py': 'a0ad781ac6e27307309e6ebf79da0150cc340e8a3b9f4b09693b287f34523b23',
}
KNOTS = [-.2568, -.3801, -.4728, -.5179, -.5573, -.5804,
         -.6006, -.6100, -.6143, -.6177, -.6200, -.6218,
         -.6231, -.6220, -.6203, -.6221, -.6144, -.5729]


def constructor(name):
    spec = importlib.util.spec_from_file_location(name, name + '.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return getattr(mod, name)


def tanks(make, writer, grid, label, release=None):
    env = make()
    obs, _ = env.reset()
    assert env.n_act == 200 and len(obs) == 100
    if release:
        # Only the two 200-element interior arrays at reset go to the website.
        np.stack([env.h[1:-1], env.q[1:-1]]).astype('<f8').tofile(release)
    b = np.sin(np.pi * grid)
    b /= np.linalg.norm(b)
    score, p, u = 0., 0., 0.
    for t in range(env.n_act):
        assert np.array_equal(obs, env.q[1:-1:2])
        mode = obs @ b
        delta = mode - p if t else 0.
        p = mode
        if label != 'off':
            u = .4*u + .6*np.clip(-20.*delta, -1., 1.)
        obs, reward, done, trunc, _ = env.step([u])
        score += reward
        fields = np.stack([env.h, env.q]).astype('<f8')
        peak = np.max(fields[0, 1:-1])
        status = ('horizon' if trunc else 'limit') if done else 'ok'
        if writer:
            writer.writerow([label, t+1, mode, delta, u, peak, reward, score, status,
                             hashlib.sha256(fields).hexdigest()])
        if t == 10 or (done and t != 10):
            print(label, t+1, status, 'peak', peak, 'return', score, 'reward', reward)
        if done:
            return t+1, status
    raise RuntimeError('Expected termination')


def oscillator(make, writer, label):
    env = make()
    env.reset()
    n = env.n_act
    assert n == 800
    phases = np.interp(np.arange(n), np.linspace(0, n-1, len(KNOTS)), KNOTS)
    score = 0.
    for t, phase in enumerate(phases):
        action = [.9999516206, phase] if label == 'paper' else [-1., 0.]
        _, reward, done, trunc, _ = env.step(action)
        assert done == trunc == (t == n-1)
        score += reward
        writer.writerow([label, t+1, *action, *env.x, env.y, reward, score])
    print(label, n, 'return', score)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('upstream', type=Path)
    parser.add_argument('out', type=Path)
    args = parser.parse_args()
    out = args.out.resolve()
    out.mkdir(exist_ok=True, parents=True)
    # BEACON loads init_field.dat relative to the working directory.
    os.chdir(args.upstream)
    for name, expected in CHECKSUMS.items():
        if hashlib.sha256(Path(name).read_bytes()).hexdigest() != expected:
            raise ValueError(f'Unexpected revision of {name}')
    slosh = constructor('sloshing')
    vortex = constructor('vortex')
    grid = np.linspace(0., 1., 100)
    with (out/'sloshing.csv').open('w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['rule', 'step', 'projection', 'difference', 'action', 'max_height',
                    'reward', 'return', 'status', 'height_flow_sha256'])
        end = tanks(slosh, w, grid, 'paper', out/'release.bin')
        assert end == (11, 'limit')
        end = tanks(slosh, w, grid, 'off')
        assert end == (200, 'horizon')
    # The paper specifies the normalized first sine mode but not the endpoints.
    for name, origin in [('left', 0.), ('middle', .5)]:
        end = tanks(slosh, None, (np.arange(100)+origin)/100, name)
        assert end == (11, 'limit')
    with (out/'vortex.csv').open('w', newline='') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['rule', 'step', 'amplitude', 'phase', 'a_real', 'a_imag',
                    'y_real', 'y_imag', 'displacement', 'reward', 'return'])
        for rule in ('paper', 'off'):
            oscillator(vortex, w, rule)


if __name__ == '__main__':
    main()
