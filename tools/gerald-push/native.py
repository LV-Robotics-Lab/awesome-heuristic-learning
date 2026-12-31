"""Check the reviewed source against Gerald's package and re-run 11M-ACT on CPU."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys
import types

import mujoco
import numpy as np

from package_check import unpack

TASKS = ('jepa', 'cube', 'pen', 'airpods')
CONDITIONS = ('clean', 'mild', 'strong')
SOURCE = Path(__file__).resolve().parents[2] / 'docs/lab/kori/pose_src.py.txt'


def read(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'Unexpected file {path}')
    return data


def policy():
    original = Path(os.environ['GERALD']) / 'push'
    packed = read(original / 'pose.py', '9ce4ab83c73602fea2efbc80e01086d29a9517f873354a1ad7afadb24479af7d')
    text = unpack(packed, 6160)
    checked = read(SOURCE, 'fd4e5d7773272c7966ea6fe8941c467950ff2a15e50e161aba463f97b3f42da1')
    if len(packed) != 2545 or SOURCE.with_name('pose.bin').read_bytes() != packed:
        raise ValueError('Invalid pose.py size')
    if text != checked or text != (original / 'pose_src.py').read_bytes():
        raise ValueError('Decompressed and reviewed sources differ')
    module = types.ModuleType('gerald')
    exec(compile(checked, str(SOURCE), 'exec'), vars(module))
    return module.play


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tapes', type=Path, help='Optional offline command comparisons')
    parser.add_argument('-n', type=int, default=80, help='Starts per cell')
    args = parser.parse_args()
    if not 1 <= args.n <= 80 or mujoco.__version__ != '4.2.0':
        parser.error('Use 1–80 starts and MuJoCo 4.2.0')
    study = Path(os.environ['SHUAI']) / 'five'
    root = Path(os.environ['ACT_ROOT'])
    read(study / 'simulate.py', '951213184fe3121bb7850aedb2b2499bad0bd7f9f3d10faf4d509d1049a75bc8')
    read(root / 'sim/__init__.py', '46f6ffa233422cffa2e150e27c4538dac546bc2934f4cd87d9530f5d8a1fcfe5')
    read(root / 'test/cases.json', '754a7ae0fc2b69be3122a9c095fa5af28dbfa519d2ee13386401875d70f2b775')
    read(root / 'test/forces.npz', '87957666f71ab40da47c59321ec564ee23cc281cd381f861e1807bc4b950a27a')
    read(root / 'test/initial.npz', '82a5ac98137514163a8ee1aab6fcd3bfccfdefaf038dc373be38f6e46d8a5164')
    sys.path.insert(0, str(study))
    import simulate
    play = policy()
    if args.tapes:
        args.tapes.mkdir(parents=True, exist_ok=True)

    def observe(t, m, d):
        for k, u in enumerate(play(t, m, d)):
            tape[k] = u
            yield u

    for task in TASKS:
        tape = np.zeros((simulate.plan['horizon'][task], 16), dtype='<f8')
        for i in range(args.n):
            for group in CONDITIONS:
                tape.fill(0)
                record = simulate.test((task, group, i), observe)
                record['command_sha256'] = hashlib.sha256(tape).hexdigest()
                if args.tapes:
                    path = args.tapes / f'{task}-{group}-{i+1}.gz'
                    path.write_bytes(gzip.compress(tape.tobytes(), compresslevel=1, mtime=0))
                print(json.dumps(record, allow_nan=False, separators=(',', ':')), flush=True)


if __name__ == '__main__':
    main()
