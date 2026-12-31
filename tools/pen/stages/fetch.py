"""Collect only the six submissions/inputs and the five published result tables."""
import argparse
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
from native import HASHES
from compare import SOURCE

WENG = 'Trinkle23897/beating-neural-nets/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree/'
JOSEPHI = 'chimeraHHH/Heuristic-Learning/2dd7bb533fbfa56f2000e1cc7db02c9a1afab2ee/pen/'
GERALD = 'geraldpeng6/robot-homework/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/pen/'
RAW = 'https://raw.githubusercontent.com/'
MEDIA = 'https://media.githubusercontent.com/media/'


def fetch(root, name, url, expected):
    path = root / name
    if path.exists():
        data = path.read_bytes()
    else:
        with urlopen(url, timeout=90) as r:
            data = r.read()
    if sha256(data).hexdigest() != expected:
        raise ValueError(f'Unexpected payload for {path}')
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    print(path, len(data))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder', type=Path)
    folder = p.parse_args().folder
    for name, digest in HASHES.items():
        group, prefix = {
            'spin.py': ('josephi', RAW + JOSEPHI),
            'play.py': ('gerald', RAW + GERALD),
            'scene.npz': ('unitree', MEDIA + WENG)
        }.get(name, ('unitree', RAW + WENG))
        fetch(folder/group, name, prefix + name, digest)
    for name, digest in SOURCE.items():
        fetch(folder/'josephi'/'results', name, RAW + JOSEPHI + 'results/' + name, digest)
