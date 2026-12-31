"""Repeat the four complete INTACT policy variants on the fixed-orientation holdout.

Usage: python native.py /path/to/intact-zero-5kb work-dir [--limit N].
The checkout must have its own built jepa.xml. Import the original one()
validator without calling the author's random split or training commands.
"""
import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path

import mujoco as mj
import numpy as np


def digest(buf):
    return hashlib.sha256(buf).hexdigest()


def trial(model, row, method, ev, variants):
    class Capture:
        commands = []

        @classmethod
        def run(cls, task, look, act):
            def intercept(u):
                cls.commands.append(u.copy())
                act(u)

            variants[method].run(task, look, intercept)

    ev.METHODS[method] = Capture
    result = ev.one(model, row, method)
    assert len(Capture.commands) == 1208 and result['valid']
    values = np.array(Capture.commands)
    assert values.shape == (1208, 14) and np.isfinite(values).all()
    result['actions'] = digest(np.rint(values * 1e7).astype('<i4').tobytes())
    return dict(label=row['label'], mode=method, **result)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('repo', type=Path)
    p.add_argument('out', type=Path)
    p.add_argument('--limit', type=int, default=1536)
    p.add_argument('--stride', type=int, default=1, help='Use every nth layout.')
    p.add_argument('--layout', help='Repeat a single layout, for example 01-PAJE.')
    args = p.parse_args()
    if args.stride < 1 or not 0 < args.limit <= 1536:
        p.error('Use a positive stride and a limit in 1..1536.')
    repo, out = args.repo.resolve(), args.out.resolve()
    hold = repo / 'results/arms/holdout'
    assert mj.__version__ == '3.4.0' and np.__version__ == '2.6.0'
    lock = json.loads((hold.parent / 'lock.json').read_text())
    for f, sha in lock['versions']['sources'].items():
        actual = digest((repo / f).read_bytes())
        if f == 'jepa.xml' and actual != sha:
            assert actual == 'a1cc537930e0976adea3a1f1de5ef600790403a33725016edf6b13fca550ac81'
            print('Using the local MJCF build. Its hash differs from the locked Linux build.', file=sys.stderr)
        else:
            assert actual == sha, f
    assert digest((hold / 'poses.jsonl').read_bytes()) == '7931253bf4a07c3518faccbde0966f8d5ea194afdb3c2399230973cadd4592dc'
    assert digest((hold / 'frames.zip').read_bytes()) == 'c48b80f9f4202af7c80bdb7dfab55a3b2b5f481595b314e5d3d704a4bd00b78f'
    sys.path.insert(0, str(repo))
    import arm_variants as policies
    import spatial_eval as ev

    model = mj.MjModel.from_xml_path(str(repo / 'jepa.xml'))
    assert {k: policies.identity(k) for k in policies.METHODS} == lock['sources']
    variants = {k: policies.controller(k) for k in policies.METHODS}
    poses = [r for r in ev.lines(hold/'poses.jsonl') if r['group'] == 'orders' and 'label' in r]
    assert len(poses) == 384
    if args.layout:
        poses = [r for r in poses if f"{r['block'] + 1:02}-{r['order']}" == args.layout]
        if len(poses) != 1:
            p.error('Choose 01 through 16 and a permutation of JEPA.')
    ev.FRAMES = out / 'frames'
    ev.FRAMES.mkdir(parents=True, exist_ok=True)
    log = out / 'native.jsonl'
    done = {(r['label'], r['mode']) for r in ev.lines(log)} if log.exists() else set()
    with zipfile.ZipFile(hold/'frames.zip') as z, log.open('a') as fp:
        for row in poses[::args.stride]:
            label = row['label']
            filename = label + '.npy'
            for method in policies.METHODS:
                if len(done) >= args.limit:
                    return
                if (label, method) in done:
                    continue
                (ev.FRAMES / filename).write_bytes(z.read(filename))
                value = trial(model, row, method, ev, variants)
                print(json.dumps(value, separators=(',', ':')), file=fp, flush=True)
                done.add((label, method))


if __name__ == '__main__':
    main()
