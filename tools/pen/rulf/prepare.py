"""Bundle Apache-2.0 Rulf rules, process contracts and the evaluator's initial releases."""
from pathlib import Path
import argparse
from hashlib import sha256
import importlib.util
import json
import gzip

REV = '913911375e136894e7c7ccc2053d78e709ed642b'
RELEASE = 'f52f8706e3f149a099a28a568873eec09d7a72a249d61ddfcb97dc097c26a1cb'
OUTPUT = Path(__file__).resolve().parents[3]/'docs/lab/pen/rulf'


def read(path, digest):
    data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(str(path))
    return data


def prepare(folder):
    import numpy as np
    import mujoco as mj
    if np.__version__ != '2.2.6' or mj.__version__ != '3.15.0':
        raise ValueError('Use the pinned runner environment')
    raw = read(folder/'release.json', RELEASE)
    release = json.loads(raw)
    texts = {'release.json': raw.decode()}
    for key, digest in release['files'].items():
        if key.startswith(('versions/', 'definitions/', 'methods/')) or key in (
                'physics.py', 'flows.py', 'sustain.py', 'drops.json'):
            texts[key] = read(folder/key, digest).decode()
    for key, digest in release['inputs'].items():
        read(folder/key, digest)
    evfile = folder/'sources/eval.py'
    spec = importlib.util.spec_from_file_location('public_eval', evfile)
    ev = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(ev)
    drops = {}
    with np.load(folder/'sources/scene.npz') as src:
        for scene, key in [('standard', 'mjb'), ('thick', 'mjb_thick')]:
            model = mj.MjModel.from_binary_path('hand.mjb', {'hand.mjb': src[key].tobytes()})
            model.dof_frictionloss[:22] = src['static']
            data = mj.MjData(model)
            drops[scene] = {}
            for pair, seed in json.loads(texts['drops.json']).items():
                eye = ev.drop(model, data, seed)
                drops[scene][pair] = dict(seed=seed, q=data.qpos[22:].tolist(), eye=eye)
    return json.dumps(dict(revision=REV, texts=texts, drops=drops),
                      sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('runner', type=Path)
    ap.add_argument('--write', action='store_true')
    opts = ap.parse_args()
    packed = prepare(opts.runner.resolve())
    print(sha256(packed).hexdigest(), len(packed))
    file = OUTPUT/'program.bin'
    if opts.write:
        file.write_bytes(gzip.compress(packed, mtime=0))
    elif gzip.decompress(file.read_bytes()) != packed:
        raise ValueError('Different browser package')
