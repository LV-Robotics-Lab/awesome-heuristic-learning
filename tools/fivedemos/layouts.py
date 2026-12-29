"""Export original Five Demos layouts and independent RNG states. No rollouts."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path

import mujoco
import numpy as np

from prepare import author, OUT, DIGESTS

SOURCE = {
    'results/pose_test.json': 'c618b916bb531b37d514fa9b11e58faa7f479b1a3256abf210bc3c70a2b458f0',
    'results/stress.json': '040e8b7a1fffb3025047b5a4b1fc12a5f938fd191094a5f5c51e1d9eee3503c1',
    'results/ablation.json': 'aca2db417577baf7a54036e6a3d364b204cf3bf56fbf37a292d7aa8ce0b349bd',
    'checks.py': '57050a6b91aaf69f231159c6ada6b24af4a5e366da42e53c4af2ac7e1d3822c6'
}
BATCH = 25


def source(root, path):
    raw = (root / path).read_bytes()
    if sha256(raw).hexdigest() != SOURCE[path]:
        raise ValueError('Check the revision of ' + path)
    return raw


def scene(mod, task, seed, scale):
    streams = np.random.SeedSequence([seed, mod.TASKS.index(task)]).spawn(3)
    world, camera, force = map(np.random.default_rng, streams)
    state = camera.bit_generator.state
    assert state['bit_generator'] == 'PCG64'
    # The two unsigned 128-bit values are strings to avoid losing precision.
    spec = dict(task=task, seed=seed, xml=mod.scene(task, world), scale=scale,
                camera=[str(state['state'][k]) for k in ['state', 'inc']])
    if task == 'disturb':
        spec['pushes'] = [['J', force.uniform(.30, .50), -1, force.uniform(.95, 1.10)],
                          [str(force.choice(list('JEP'))), None, 1, force.uniform(.95, 1.10)]]
        spec['angles'] = force.uniform(-.27, .27, 2).tolist()
        spec['offsets'] = force.uniform(-.004, .004, 2).tolist()
    return spec, camera


def build(root, write, noise_file=None):
    assert mujoco.__version__ == '4.2.0' and np.__version__ == '2.3.5'
    mod, _ = author(root, 'revised', True)
    checks = source(root, 'checks.py').decode()
    paired = checks[checks.index('def paired(seed):'):checks.index('def self_test(')].rstrip() + '\n'
    if write:
        (OUT / 'paired.txt').write_text(paired)
    else:
        assert (OUT / 'paired.txt').read_text() == paired
    layouts = OUT / 'layouts'
    layouts.mkdir(exist_ok=True)
    manifest = {'size': BATCH, 'seeds': {}, 'hash': {}}
    for split, name, count, scale in [('test', 'pose_test', 500, 1), ('stress', 'stress', 100, 3),
                                      ('pair', 'ablation', 24, 1)]:
        record = json.loads(source(root, f'results/{name}.json'))
        assert record['info']['script_sha256'] == DIGESTS['five_demos.py']
        seeds = list(range(600, 624)) if split == 'pair' else mod.seed_list(split, 641927, count)
        expected = [s['seed'] for s in record['episodes']]
        tasks = ['disturb'] if split == 'pair' else mod.TASKS
        assert expected == [n for n in seeds for _ in tasks]
        if split != 'pair':
            assert record['info']['noise'] == scale
        manifest['seeds'][split] = seeds
        for task in tasks:
            for start in range(0, count, BATCH):
                batch = []
                key = f'{task}-{split}-{start//BATCH}'
                for seed in seeds[start:start+BATCH]:
                    spec, camera = scene(mod, task, seed, scale)
                    batch.append(spec)
                    if noise_file:
                        noise_file.write(camera.normal(size=(1152,4)).astype('<f8').tobytes())
                raw = json.dumps(batch, separators=(',', ':')).encode()
                manifest['hash'][key] = sha256(raw).hexdigest()
                target = layouts / (key + '.bin')
                if write:
                    target.write_bytes(gzip.compress(raw, compresslevel=6, mtime=0))
                else:
                    assert gzip.decompress(target.read_bytes()) == raw, key
        print(split, len(seeds), len(tasks), flush=True)
    text = '// Inputs only. Regenerate with tools/fivedemos/layouts.py.\n'
    text += 'export const layouts=' + json.dumps(manifest, separators=(',', ':')) + ';\n'
    target = OUT / 'layouts.js'
    if write:
        target.write_text(text)
    else:
        assert target.read_text() == text


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--noise', type=Path, help='Optional scratch stream of reference standard normal draws')
    args = parser.parse_args()
    if args.noise:
        with args.noise.open('wb') as f:
            build(args.root, args.write, f)
    else:
        build(args.root, args.write)
