"""Verify the source trees and package licensed meshes for the letters worker."""
import argparse
import ast
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/lab/letters'
ENGINE = ROOT / 'docs/lab/vendor/mj41'
pins = json.loads(Path(__file__).with_name('source.json').read_text())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked(directory, group):
    for name, expected in pins[group].items():
        path = directory / name
        if digest(path.read_bytes()) != expected:
            raise ValueError(str(path))


def zipped(data):
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode='wb', mtime=0, filename='') as out:
        out.write(data)
    return buf.getvalue()


# Only the simulation modules, three small shaders, MJCF and URDF are needed at runtime.
# The release does not specify a project-wide license. Keep these in the upstream repo.
LIVE = ['assets/letters.xml', 'assets/piper_description.urdf', 'simulation/piper.py',
        'simulation/letters.py', 'simulation/shaders/render.vert', 'simulation/shaders/render.frag',
        'simulation/shaders/shadow.frag', 'utils.py']


def package(source, release, npm, check, local):
    import numpy as np
    import mujoco
    from importlib.metadata import distribution

    for base, group in ((source, 'foreloop'), (release, 'release'), (npm, 'npm')):
        checked(base, group)
    original = (release / 'policy.py').read_bytes()
    pretty = (release / 'readable.py').read_bytes()
    assert len(original) == 1746 and ast.dump(ast.parse(original)) == ast.dump(ast.parse(pretty))
    assert mujoco.__version__ == '4.1.0'
    sys.path.insert(0, str(source))
    from simulation import optics, letters

    def send(path, data):
        if check:
            old = path.read_bytes()
            if path.suffix == '.bin':
                old, data = gzip.decompress(old), gzip.decompress(data)
            if old != data:
                raise ValueError('Different ' + str(path))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)

    def text(raw):
        return ('\n'.join(line.rstrip() for line in raw.splitlines()).rstrip() + '\n').encode()

    send(ENGINE / 'init.js', text((npm / 'mujoco.js').read_text()))
    send(ENGINE / 'mujoco.bin', zipped((npm / 'mujoco.wasm').read_bytes()))
    licenses = distribution('mujoco-core')
    for name, target in [('LICENSE', 'LICENSE.txt'), ('LICENSES_THIRD_PARTY.md', 'LICENSES_THIRD_PARTY.md')]:
        path = next(f for f in licenses.files if str(f).endswith('/licenses/' + name))
        send(ENGINE / target, text(path.read_text()))
    send(OUT / 'LICENSE-KenWu.txt', text((release / 'LICENSE').read_text()))
    send(OUT / 'LICENSE-PiPER.txt', (source / 'assets/LICENSE').read_bytes())
    send(OUT / 'policy.py.txt', original)
    send(OUT / 'readable.py.txt', pretty)
    records = {}
    for name in LIVE:
        body = (source / name).read_bytes()
        short = 'foreloop-' + Path(name).name
        records[name] = dict(size=len(body), sha=digest(body), local=short)
        if local:
            local.mkdir(parents=True, exist_ok=True)
            (local / short).write_bytes(body)
    files = dict(upstream=records)
    mesh = bytearray()
    parts = []
    for part in sorted((source / 'assets/meshes').glob('*.obj')):
        raw = part.read_bytes()
        parts.append([part.name, len(raw)])
        mesh.extend(raw)
    if digest(mesh) != 'c21c2a0cd5e9d1bee02b88edaf0850d52ab4b8cc79967039c7e1eb6c40c275dc':
        raise ValueError('Different PiPER meshes')
    files['mesh'] = dict(size=len(mesh), sha=digest(mesh), parts=parts)
    send(OUT / 'piper.bin', zipped(mesh))

    # Capture the full triangle soup once. The two arms share the same local
    # positions and normals. Deduplication preserves every triangle and the
    # order of draws. No dynamic pose, image, action or score is serialized.
    e = letters.Bench()
    drawing = optics.geometry(e).astype('<f4')
    assert drawing.shape == (159108, 11)
    groups = np.split(drawing, 1 + np.flatnonzero(np.diff(drawing[:, 6])))
    blocks, order = {}, []
    for rows in groups:
        assert np.all(rows[:, 6:] == rows[0, 6:]) and len(rows) % 3 == 0
        data = rows[:, :6].tobytes()
        i = blocks.setdefault(data, len(blocks))
        order.append([i, *rows[0, 6:].tolist()])
    body = b''.join(blocks)
    files['view'] = dict(size=len(body), sha=digest(body), counts=[len(b) // 24 for b in blocks],
                         order=order, full=digest(drawing.tobytes()))
    send(OUT / 'geometry.bin', zipped(body))
    files['fixed'] = {p: pins['release'][p] for p in ['policy.py', 'readable.py']}
    files['engine'] = dict(size=(npm / 'mujoco.wasm').stat().st_size, sha=pins['npm']['mujoco.wasm'])
    data = (json.dumps(files, separators=(',', ':')) + '\n').encode()
    send(OUT / 'files.json', data)
    print('Manifest', digest(data), 'Triangles', digest(drawing.tobytes()))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('source', type=Path)
    ap.add_argument('release', type=Path)
    ap.add_argument('npm', type=Path)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--local', type=Path, help='private localhost mirror for tests, never publish')
    args = ap.parse_args()
    package(args.source.resolve(), args.release.resolve(), args.npm, args.check, args.local)
