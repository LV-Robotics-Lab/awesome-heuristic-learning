"""Compile the original 4.2.0 model and encode its exact bytes relative to the 3.15.0 asset."""
import argparse
from contextlib import chdir
import gzip
import hashlib
import json
from pathlib import Path
import subprocess

import mujoco as mj
import numpy as np

from inputs import ART, REVISION, inputs


def fingerprint(data):
    return hashlib.sha256(data).hexdigest()


def prior_model():
    # Decode the same shipped binary as the original One ball example. No simulation or disk temp.
    js = """
        import {readFile} from 'node:fs/promises';
        import {scene} from './model.js';
        globalThis.fetch = async url => new Response(await readFile(url));
        process.stdout.write(Buffer.from(await scene()));
    """
    return subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=ART)


def build(root, prior):
    offsets = inputs(root)
    with chdir(root):
        model = mj.MjModel.from_xml_path('revo3_ball_scene.xml')
    native = np.empty(mj.mj_sizeModel(model), dtype='u1')
    mj.mj_saveModel(model, buffer=native)
    if fingerprint(native) != '9c624e08139dd2dc04fbe9fe3344d8af45c4eac22f48910881187d22e696e17c':
        raise ValueError('Check the compiler platform (reference is macOS arm64)')
    base = prior.read_bytes() if prior else prior_model()
    if fingerprint(base) != '771aebc8fb710b6fff58d2569b371fe743ffbc13c9d3a4dd86bacfeb04859a8e':
        raise ValueError('Unexpected 3.15.0 model')

    # Three long runs contain aligned mesh, topology and texture bytes.
    # The mesh BVH boxes differ mostly in their least significant bits.
    boxes, count = 8087709, 24160560 // 8
    spans = [[49, 0, boxes - 49], [boxes + 8 * count, boxes + 8 * count - 49, 32371535 - boxes - 8 * count],
             [32371535, 32372062, 46458590 - 32372062], [47156067, 46458590, len(base) - 46458590]]
    delta = native.copy()
    for dst, src, length in spans:
        delta[dst:dst+length] ^= np.frombuffer(base, 'u1', length, src)
    diff = np.frombuffer(native, '<i8', count, boxes) - np.frombuffer(base, '<i8', count, boxes - 49)
    assert np.max(np.abs(diff)) < 2**31
    zigzag = ((diff << 1) ^ (diff >> 63)).astype('<u4')
    delta[boxes:boxes+count*4] = zigzag.view('u1').reshape(-1, 4).T.reshape(-1)
    delta[boxes+count*4:boxes+count*8] = 0

    meta = dict(revision=REVISION, model=fingerprint(native), delta=fingerprint(delta), spans=spans,
                boxes=boxes, count=count, offsets=offsets,
                evaluator='\n'.join((root / 'lab.py').read_text().splitlines()[30:53]),
                nominal=(root / 'controller.py').read_text(), low=(root / 'low_amplitude.py').read_text())
    js = '// From tools/revo91/prepare.py · see LICENSE-zirui.txt and LICENSE.txt.\nexport default '
    return {'revo91-meta.js': (js + json.dumps(meta, separators=(',', ':')) + ';\n').encode(),
            'revo91.bin': gzip.compress(delta, compresslevel=6, mtime=0)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path, help='zirui/evocode/revo3')
    parser.add_argument('--base', type=Path, help='optional unpacked 3.15.0 MJB')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    for name, data in build(args.root.resolve(), args.base).items():
        path = ART / name
        if args.write:
            path.write_bytes(data)
        elif name.endswith('.bin'):
            assert gzip.decompress(path.read_bytes()) == gzip.decompress(data)
        else:
            assert path.read_bytes() == data
        print(name, len(data), fingerprint(data))


if __name__ == '__main__':
    main()
