"""Pack the Apache-licensed dependencies only. All other public sources stay upstream."""
import argparse
import gzip
import hashlib
import json
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / 'docs/lab/kwduck'
K = 'KleinYuan/micorduck-hl'
PIN = '8f5670ec397167060370f7ee9e97111a4f7ff876'
P = 'pollen-robotics/microduck_rl'
PP = '5cb94acc14fdaeca0e0e2b20e076b18761db0aaf'
BP = '7aa9bb8c2d6d926fb60972e3de121893a3d7d6ec'
ROBOT = 'src/mjlab_microduck/robot/microduck/'
RL = 'vendor/microduck_rl/'
BAM = 'vendor/bam/'
SIM = ['walk.py', *['sim/' + name + '.py' for name in
       '__init__ bench environment metrics physics plant room signals surfaces'.split()],
       *['evidence/' + file for file in ('plant.json', 'mat-fit.json', 'noise.npz',
         'live15-start.npz', 'live16-start.npz', 'live22-start.npz')]]
HARDWARE = ['archive/verify.py', 'archive/supervisor.py', 'evidence/hardware.json',
            *[f'evidence/live{i}-walk.npz' for i in range(13, 17)]]
EXTRA = ['evidence/setup.json', 'evidence/fresh.json', 'evidence/reviewed/fresh.json', 'evidence/ablation.json',
         'evidence/reviewed/ablation.json', 'evidence/scalar.json', 'evidence/reviewed/scalar.json',
         'evidence/trial15.json', 'evidence/trial15-start.npz', 'evidence/tracks.npz',
         'sim/trial15.py', 'archive/__init__.py', 'archive/controller.py',
         'archive/export.py', 'archive/tables.npz']
DEPS = [RL + x for x in ['src/mjlab_microduck/__init__.py', 'src/mjlab_microduck/bam_servos.py',
                       ROBOT + 'scene_allcollisions.xml', ROBOT + 'robot_allcollisions.xml']]
DEPS += [BAM + 'bam/' + name + '.py' for name in (
    '__init__ actuator actuators model mujoco parameter testbench testbench_mujoco '
    'dynamixel/__init__ dynamixel/actuator erob/__init__ erob/actuator '
    'feetech/__init__ feetech/actuator unitree/__init__ unitree/actuator').split()]
DEPS += [BAM + 'bam/params/' + name + '/m6.json' for name in ['xl330', 'xl330m288t-MG']]
EXTRA += [BAM + 'bam/message.py', RL + 'LICENSE', RL + 'LICENSE-MODELS.md', BAM + 'LICENSE']


def descriptor(data):
    return [len(data), hashlib.sha256(data).hexdigest()]


def inputs(root):
    xml = ET.parse(root / RL / ROBOT / 'robot_allcollisions.xml')
    meshes = sorted({m.attrib['file'] for m in xml.findall('./asset/mesh')})
    assert len(meshes) == 39
    return [RL + ROBOT + 'assets/' + name for name in meshes]


def check(root):
    expected = json.loads((Path(__file__).parent / 'sha256.json').read_text())
    for path, digest in expected.items():
        if descriptor((root / path).read_bytes())[1] != digest:
            raise ValueError('Wrong upstream bytes: ' + path)
    return expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path, help='Pinned MicroDuck project with vendor/ populated')
    parser.add_argument('--output', type=Path, help='Empty output directory for Apache assets and metadata')
    parser.add_argument('--cache', type=Path, help='Optional private local-only cache. Never commit or publish this directory.')
    args = parser.parse_args()
    root = args.checkout.resolve()
    expected = check(root)
    meshes = inputs(root)
    print(f'Checked {len(expected)} upstream files, including {len(meshes)} STL assets')
    if args.output:
        out = args.output
        out.mkdir(parents=True, exist_ok=True)
        if any(out.iterdir()):
            parser.error('Use an empty output directory')
        bundle = b''.join((root / p).read_bytes() for p in DEPS)
        (out / 'deps.bin').write_bytes(gzip.compress(bundle, compresslevel=9, mtime=0))
        files = {k: {n: descriptor((root / n).read_bytes()) for n in parts}
                 for k, parts in [('vendor', DEPS), ('sim', SIM), ('meshes', meshes), ('hardware', HARDWARE)]}
        files.update(bundle=descriptor(bundle), origin=[K, PIN], model=[P, PP], bam=['Rhoban/bam', BP])
        (out / 'files.json').write_text(json.dumps(files, indent=2) + '\n')
        for notice, name in [(RL + 'LICENSE', 'LICENSE-Pollen.txt'), (BAM + 'LICENSE', 'LICENSE-BAM.txt'),
                             (RL + 'LICENSE-MODELS.md', 'MODEL-TERMS.md')]:
            (out / name).write_bytes((root / notice).read_bytes())
        print('files.json SHA-256', descriptor((out / 'files.json').read_bytes())[1])
    if args.cache:
        folder = args.cache.resolve()
        if folder.is_relative_to(ROOT.resolve()):
            parser.error('Private cache must be outside the website repository')
        for path in [*SIM, *meshes, *HARDWARE]:
            dest = folder / (path + '.bin')
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes((root / path).read_bytes())


if __name__ == '__main__':
    main()
