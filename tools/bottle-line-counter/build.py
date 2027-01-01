"""Rebuild the browser detector from the original release, verify its CPU logs."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct
import subprocess
import tempfile
from zipfile import ZipFile
import zlib

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]/'docs/lab/bottle-line-counter'
ROOT = 'firmware/heuristic/'
RELEASE = 'c90cc202d9ec3b19b05274fa907eb51e956cb33de5f65f49e75b733864d86764'
INPUT = '313b1bad7b1d8254fbd19329f74b148ecb35dec8934b3490833fe3e4f16d6657'
# Visits are grouped at two loop boundaries. The scratch writes themselves are
# recorded for *every* x. The adapter observes assignments; it makes no decisions.
AFTER = {
    9: 'half,0,0,0',
    18: 'x,s,0,0',
    29: 'x,s,0,0',
    34: 'x,q,covered,n',
    50: 'n-1,o->x,o->y,q',
    56: 'now,0,0,0',
    102: 'i,p->id,x,0',
    105: 'i,p->id,dx,p->v',
    108: 'i,p->id,p->cross,p->cy',
    113: 'i,p->id,p->cross,p->cy',
    119: 'i,o->id,o->done,x',
}


def digest(b):
    return sha256(b).hexdigest()


def logs(b):
    return [line.strip() for line in b.decode().splitlines()
            if line.startswith(('FRAME ', 'TRACK ', 'CROSS '))]


def observe(source):
    result = []
    for i, line in enumerate(source.splitlines(), 1):
        if i == 111:
            assert line.endswith('{p->arm=1;p->cross=0;}')
            line = line[:-1]+'hit(111,i,p->id,x,0);}'
        result.append(line)
        if i in AFTER:
            result.append(f'hit({i},{AFTER[i]});')
    return '\n'.join(result)+'\n'


def pack(tensor, out):
    """Lossless, independent chunks. Subtract the previous frame within a
    chunk. Keep the first frame raw. The decoder checks all recovered bytes."""
    import numpy as np
    assert digest(tensor) == INPUT
    assert struct.unpack('<4I', tensor[:16]) == (0x354c5442, 104, 5, 25)
    frames = np.frombuffer(tensor, dtype='u1', offset=16).reshape(104, -1)
    assert frames.shape[1] == 512*192*3
    chunks = []
    starts = [0,*range(4,104,10),104]
    for start, end in zip(starts, starts[1:]):
        raw = frames[start:end]
        delta = raw.copy()
        delta[1:] = raw[1:]-raw[:-1]
        data = zlib.compress(delta.tobytes(), level=5)
        name = f'rgb-{start:03}.bin'
        (out/name).write_bytes(data)
        chunks.append(dict(start=start, count=end-start, name=name,
                           hash=digest(raw.tobytes())))
    return chunks


def compile_one(cc, work, dest):
    names = ['input','trace','scores','boxes','detections','count','rules','frame']
    subprocess.run([cc, '-O2', '-nostdlib', '-fno-builtin', '-Wall','-Wno-unused-function',
                    '-Wl,--no-entry', '-Wl,--strip-all', '-Wl,--export-memory',
                    *['-Wl,--export='+name for name in names], work/'adapter.c',
                    '-o', dest], check=True)


def build(zip_path, wasi, proof, code_only):
    proof.mkdir(exist_ok=True, parents=True)
    SITE.mkdir(exist_ok=True, parents=True)
    assert digest(zip_path.read_bytes()) == RELEASE
    with ZipFile(zip_path) as z, tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        def read(p):
            return z.read(ROOT+p)
        for line in read('evidence/frozen.sha256').decode().splitlines():
            h, path = line.split()
            assert digest(read(path)) == h, path
        for p in ('LICENSE','VIDEO_CREDITS.md','DATASET_LICENSES.md'):
            (SITE/p).write_bytes(z.read(p))
        files = ('core.c','rules.h','core.h','host.c','scheduler.c','stress.py','learn.py')
        source = {p:read(p).decode() for p in files}
        (SITE/'source.json').write_text(json.dumps(source, ensure_ascii=False)+'\n')
        for p in ('core.c','rules.h','core.h'):
            (work/p).write_bytes(read(p))
        (work/'adapter.c').write_bytes((HERE/'adapter.c').read_bytes())
        cc = wasi/'bin/clang'
        compile_one(cc, work, proof/'bare.wasm')
        (work/'core.c').write_text(observe(source['core.c']))
        compile_one(cc, work, SITE/'observed.wasm')
        ref = logs(read('evidence/host.txt'))
        assert len(ref) == 104*2+4
        assert sum(int(row.split()[2]) for row in ref if row.startswith('FRAME')) == 300
        for board in ['s3','p4']:
            for seq, workers in enumerate('1221',1):
                path=f'evidence/{board}/run-{seq:02d}-{workers}core.txt'
                assert logs(read(path)) == ref, path
        for mode in json.loads(read('evidence/host-checks/stress.json')):
            (proof/(mode+'.txt')).write_bytes(read('evidence/host-checks/'+mode+'-hl.txt'))
        assert logs((proof/'original.txt').read_bytes()) == ref
        if not code_only:
            rgb = z.read('replay-data/frames.bin')
            parts = pack(rgb, SITE)
            (SITE/'frames.json').write_text(json.dumps(parts,indent=2)+'\n')
            (proof/'frames.bin').write_bytes(rgb)
            print('RGB bytes',sum((SITE/c['name']).stat().st_size for c in parts))
        print('Wasm',digest((SITE/'observed.wasm').read_bytes()))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('release_zip', type=Path)
    p.add_argument('wasi_sdk', type=Path)
    p.add_argument('proof', type=Path)
    p.add_argument('--code-only', action='store_true')
    a = p.parse_args()
    build(a.release_zip, a.wasi_sdk, a.proof, a.code_only)
