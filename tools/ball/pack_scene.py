"""Pack the original Revo3 MJCF, meshes and texture into one browser request."""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
import xml.etree.ElementTree as ET

PIN = '02a6f6889383f280f6ab8ff1b3fbbaef496f2983'
INPUT_DIGEST = '7f2fa39319d299cb01a014ea8fe9f40c3d57ae237fa6ecc13f7ff2ce88ebccc9'
OUT = Path(__file__).resolve().parents[2] / 'docs' / 'lab' / 'ball'


def pack(root):
    xml = 'revo3_ball_scene.xml'
    tree = ET.parse(root / xml)
    paths = [xml, *sorted(set('assets/' + node.attrib['file']
                              for node in tree.findall('.//*[@file]')), key=Path)]
    files = {name: (root / name).read_bytes() for name in ['LICENSE', 'minimal.py', *paths]}
    digest = sha256()
    for name, data in files.items():
        digest.update(name.encode() + b'\0' + sha256(data).digest())
    if digest.hexdigest() != INPUT_DIGEST:
        raise ValueError(f'Expected unmodified inputs from DavidLXu/revo3-heuristic-learning at {PIN}')

    source = files['minimal.py'].decode('ascii').splitlines()
    policy = source[1] + '\n' + source[-2].strip()
    assert len(policy) == 103

    # One UTF-8 JSON line, then the referenced files in order, unmodified.
    header = {'policy': policy, 'files': [[name, len(files[name])] for name in paths]}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'LICENSE.txt').write_bytes(files['LICENSE'])
    with (OUT / 'scene.bin').open('wb') as stream, gzip.GzipFile(
            filename='', fileobj=stream, mode='wb', mtime=0, compresslevel=9) as archive:
        archive.write(json.dumps(header, separators=(',', ':')).encode() + b'\n')
        for name in paths:
            archive.write(files[name])
    print(f"Packed {len(paths)} scene files into {(OUT / 'scene.bin').stat().st_size:,} bytes.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path, help=f'Revo3 repository at commit {PIN}')
    pack(parser.parse_args().checkout)
