"""Compile the upstream Wuji models, export random draws and compare native runs."""
import argparse
import csv
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import sys

import mujoco as mj
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'mj315'))
from compact import pack

PIN = '45ec5ddd429d387a174d81a9b6acdc2f13886058'
INPUT = '557f3b9b63dd343e9a28acafbae101f88219d3249bbd3e81e7b31cfc3ff38f18'
OUT = Path(__file__).resolve().parents[2] / 'docs/lab/wuji'
DEMOS = [0, 5927607605915811]
SIZES = {'clock': 144, 'pinky': 208, 'lite': 171, 'paced': 218}
# Even if every gate fires, at least 263 simulation steps separate reads.
MAX_READS = 115


def check_inputs(root):
    digest = sha256()
    for f in sorted(root.rglob('*')):
        p = f.relative_to(root)
        if f.is_file() and (p.parts[0] in ('assets', 'LICENSE')
                            or p.parts[0] in ('baoding', 'dice') and p.suffix == '.py'
                            or str(p) in ('run.py', 'verify.py', 'display.py', 'results/manifest.json')):
            digest.update(str(p).encode() + b'\0' + sha256(f.read_bytes()).digest())
    if digest.hexdigest() != INPUT:
        raise ValueError('Expected ImDipsy/heuristic-hands at ' + PIN)
    manifest = json.loads((root/'results/manifest.json').read_text())
    for name, want in manifest.items():
        if name.startswith('results/') and name.endswith('.csv'):
            assert sha256((root/name).read_bytes()).hexdigest() == want
    assert (mj.__version__, np.__version__) == ('3.15.0', '2.2.6')
    sys.path.insert(0, str(root))


def compress(data):
    buf = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=buf, mtime=0, compresslevel=6) as f:
        f.write(data)
    return buf.getvalue()


def model_bytes(m):
    buf = np.empty(mj.mj_sizeModel(m), 'u1')
    mj.mj_saveModel(m, None, buf)
    return buf.tobytes()


def difference(base, target):
    """Store common byte ranges only once. Both reconstructed MJBs are hashed."""
    data = bytearray()
    segments = []
    k = 0
    step = 16384
    while k < len(target):
        size = min(step, len(target) - k)
        off = base.find(target[k:k+size]) if size == step else -1
        if off < 0:
            data.extend(target[k:k+size])
        else:
            hi = min(len(base) - off, len(target) - k)
            while size < hi:
                mid = (size + hi + 1) // 2
                if base[off:off+mid] == target[k:k+mid]:
                    size = mid
                else:
                    hi = mid - 1
            segments.append([k, off, size])
        k += size
    return dict(size=len(target), model=sha256(target).hexdigest(), copies=segments), compress(data)


def random_draws(root):
    """NumPy generators only. No policy, simulator steps, contacts or readings."""
    import verify
    from baoding.simulate import draw
    from dice.scene import START
    from dice.simulate import draw as dice_draw

    seeds = [0]
    with (root/'results/baoding/source/val.csv').open() as f:
        seeds += [int(r['seed']) for r in csv.DictReader(f)]
    seeds += [int(r['seed']) for r in verify.trials('clock')]
    assert len(set(seeds)) == 641 and DEMOS[1] in seeds
    balls = []
    for seed in seeds:
        offset, yaw, spacing = draw(seed)
        theta = np.deg2rad(yaw)
        rng = np.random.default_rng([seed, 0x52EF19])
        # Keep the two initial Gaussian offsets distinct from per-sample noise.
        bias = rng.normal(0, .0005, 2)
        row = [seed, *offset, spacing, np.sin(theta), np.cos(theta), *bias]
        for _ in range(MAX_READS):
            row.extend([rng.integers(1, 4), *rng.normal(0, .001, 2)])
        balls.append(row)
    yield 'balls', np.asarray(balls, dtype='<f8')

    dice = []
    seeds = [0] + [int(r['seed']) for key in ('lite', 'paced') for r in verify.trials(key)]
    assert len(set(seeds)) == 513
    for seed in seeds:
        # Only the random displacement and trigonometry of the random yaw.
        a = np.random.default_rng(seed).uniform(-1, 1, 4) if seed else np.zeros(4)
        drop = dice_draw(seed or None)
        assert np.array_equal(START + a[:3] * .003, drop.pos)
        dice.append([seed, *a[:3], np.cos(drop.yaw/2), np.sin(drop.yaw/2)])
    yield 'dice', np.asarray(dice, dtype='<f8')

    # Only the second test cohort has both programs on the same 256 seeds.
    # Store the original sin and cos. Doubling a rounded quaternion in JS can
    # shift the reset by one ulp and alter later collisions.
    stress = []
    paired = seeds[257:]
    for program in ('lite', 'paced'):
        assert [int(r['seed']) for r in verify.trials(program, 'paced', 'stress')] == paired
    for i, seed in enumerate(paired, 257):
        drop = dice_draw(seed, wide=True)
        offsets = 2 * np.asarray(dice[i][1:4])
        assert np.array_equal(START + offsets * .003, drop.pos)
        stress.append([seed, *offsets, np.cos(drop.yaw / 2), np.sin(drop.yaw / 2)])
    yield 'stress', np.asarray(stress, dtype='<f8')


def export(root, write):
    from baoding import scene
    from dice.scene import build

    def save(name, data):
        path = OUT/name
        if write:
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(data)
        elif path.suffix == '.bin':
            assert gzip.decompress(path.read_bytes()) == gzip.decompress(data), name
        else:
            assert path.read_bytes() == data, name
        print(name, len(data))

    m = scene.build()
    base = model_bytes(m)
    ball_meta, packed = pack(m, base)
    save('hand.bin', packed)
    die = build()
    dice_meta, patch = difference(base, model_bytes(die))
    save('die.bin', patch)
    assert (m.nu, m.nq, m.nv, m.ngeom) == (20, 34, 32, 46)
    assert (die.nu, die.nq, die.nv, die.ngeom) == (20, 27, 26, 45)
    assert np.array_equal(die.geom_quat[-1], [1, 0, 0, 0])
    assert np.array_equal(m.actuator_ctrlrange, die.actuator_ctrlrange)
    info = dict(commit=PIN, balls=ball_meta, dice=dice_meta, tilt=[scene.C, scene.S],
                middle=scene.MIDDLE.tolist(), ranges=m.actuator_ctrlrange.tolist(),
                sources={}, draws={})
    for name, n in SIZES.items():
        path = ('baoding' if name in ('clock', 'pinky') else 'dice') + '/' + name + '.py'
        raw = (root/path).read_bytes()
        assert len(raw) == n
        info['sources'][name] = dict(path=path, raw=raw.decode('ascii'))
    seeds = {}
    for name, values in random_draws(root):
        if name != 'stress':
            seeds[name] = list(map(int, values[:, 0]))
        data = values.tobytes()
        save(name+'-draws.bin', compress(data))
        info['draws'][name] = dict(shape=values.shape, digest=sha256(data).hexdigest())
    text = '// Generated by tools/wuji/native.py\nexport default ' + json.dumps(info, separators=(',', ':')) + ';\n'
    save('model.js', text.encode())
    index = json.dumps(seeds, separators=(',', ':'))
    save('seeds.js', ('// Release IDs in source order, generated by tools/wuji/native.py\nexport default ' + index + ';\n').encode())
    save('LICENSE.txt', (root/'LICENSE').read_bytes())
    save('Wuji-LICENSE.txt', (root/'assets/wuji/LICENSE').read_bytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    root = args.checkout.resolve()
    check_inputs(root)
    export(root, args.write)
