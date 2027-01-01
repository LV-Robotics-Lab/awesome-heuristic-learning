"""Compile exact initial models with shared mesh and texture fields.
Only triangle-ray acceleration structures and local path strings are omitted.
"""
import argparse
import ctypes as c
import gzip
import hashlib
import json
from pathlib import Path
import struct
import subprocess
from tempfile import TemporaryDirectory

import numpy as np

from settings import HERE, LAB, PIN, prepare, episodes

def sha(b):
    return hashlib.sha256(b).hexdigest()


def encode(x):
    return json.dumps(x, allow_nan=False, separators=(',', ':')).encode()


def lengths(m, helper):
    layout = []
    callback = c.CFUNCTYPE(None, c.c_char_p, c.c_char_p, c.c_int, c.c_int, c.c_int)
    helper.fields(c.c_void_p(m._address), callback(
        lambda k, t, r, n, sz: layout.append((k.decode(), t.decode(), r, n, sz))))
    return layout


def portable(mj, m, helper):
    """Serialization order is defined by MJMODEL_SIZES and MJMODEL_POINTERS."""
    assert not m.nbvhdynamic and not getattr(m, 'nsdf', 0)
    cut = int(np.max(m.body_bvhadr + m.body_bvhnum))
    assert cut + int(m.mesh_bvhnum.sum()) == m.nbvh == m.nbvhstatic
    assert np.all(m.mesh_bvhadr[m.mesh_bvhnum > 0] >= cut)
    assert not m.nsensor and not m.nflex
    raw = np.empty(mj.mj_sizeModel(m), dtype=np.uint8)
    mj.mj_saveModel(m, buffer=raw)
    offset, allocated = 0, 0
    fields = {}
    buffers = False
    for name, dtype, rows, cols, sz in lengths(m, helper):
        n = sz * rows * cols
        data = memoryview(raw)[offset:offset+n]
        offset += n
        if name in ('size.nbvh','size.nbvhstatic'):
            data = struct.pack('<Q', cut)
        if name in ('bvh_depth','bvh_child','bvh_nodeid','bvh_aabb'):
            data = data[:sz*cut*cols]
        if name in ('mesh_bvhadr','mesh_bvhnum'):
            data = bytes(n)
        if name == 'paths':
            data = bytes(n)
        if buffers:
            allocated = (allocated+63)//64*64 + len(data)
        fields[name] = data
        if name == 'statistic':
            buffers = True
    assert offset == len(raw)
    fields['size.nbuffer'] = struct.pack('<Q', allocated)
    output = b''.join(fields.values())
    assert b'/Users/' not in output and b'/home/' not in output
    return output, fields


class Archive:
    def __init__(self):
        self.offsets = {}
        self.payload = bytearray()
        self.cases = []

    def add(self, label, ep, raw, fields):
        ranges = []
        for block in fields.values():
            for i in range(0,len(block),32768):
                b = block[i:i+32768]
                key = sha(b)
                if key not in self.offsets:
                    self.offsets[key] = len(self.payload)
                    self.payload.extend(b)
                pos = self.offsets[key]
                if ranges and sum(ranges[-1]) == pos:
                    ranges[-1][1] += len(b)
                else:
                    ranges.append([pos,len(b)])
        assert b''.join(memoryview(self.payload)[a:a+n] for a,n in ranges)==raw
        self.cases.append(dict(label=label, seed=ep.seed, spec=ep.to_dict(),
                               digest=sha(raw), size=len(raw), ranges=ranges))

    def save(self):
        LAB.mkdir(parents=True,exist_ok=True)
        meta = encode(self.cases)
        n = (len(meta)+3)//4*4
        data = struct.pack('<I',len(meta))+meta.ljust(n,b' ')+self.payload
        (LAB/'models.bin').write_bytes(gzip.compress(data,compresslevel=7,mtime=0))
        summary = dict(digest=sha(data),size=len(data),revision=PIN,
                       cases=[dict(label=e['label'],seed=e['seed']) for e in self.cases])
        (LAB/'models.js').write_text('// Created by models.py\nexport const suite='+encode(summary).decode()+';\n')
        print('Stored',len(self.cases),'models in',(LAB/'models.bin').stat().st_size,'bytes')


def load(folder=LAB):
    data = gzip.decompress((folder/'models.bin').read_bytes())
    n, = struct.unpack_from('<I',data)
    records = json.loads(data[4:4+n])
    base = memoryview(data)[4+(n+3)//4*4:]
    def extract(i):
        row = records[i]
        raw = b''.join(base[a:a+n] for a,n in row['ranges'])
        assert len(raw) == row['size'] and sha(raw)==row['digest']
        return raw
    return records, extract


def run(src, only):
    mj = prepare(src)
    from hl import arena
    from hl.contract import ObservationMode
    original = arena.lid_model_in_memory
    archive = Archive()
    with TemporaryDirectory() as work:
        root = Path(work)
        lib = root/'layout.so'
        header = Path(mj.__file__).parent/'include'
        subprocess.run(['cc','-std=c11','-I'+str(header),'-shared','-fPIC',HERE/'layout.c','-o',lib],check=True)
        helper = c.CDLL(str(lib))
        temp = root/'world.mjb'
        class Compiled(Exception):
            pass
        for j,(label,ep) in enumerate(episodes()):
            if only and j not in only:
                continue
            def capture(*args,**kwargs):
                model = original(*args,**kwargs)
                raw,fields = portable(mj,model,helper)
                temp.write_bytes(raw)
                compare = mj.MjModel.from_binary_path(str(temp))
                assert (compare.ngeom,compare.nv,compare.npair)==(model.ngeom,model.nv,model.npair)
                assert np.array_equal(compare.mesh_vert,model.mesh_vert)
                archive.add(label,ep,raw,fields)
                print(j,label,len(raw),len(archive.payload),len(archive.cases[-1]['ranges']),flush=True)
                raise Compiled
            arena.lid_model_in_memory = capture
            env = arena.ThreeStageArena(ep,mode=ObservationMode.FULL_CV)
            try:
                env.reset()
            except Compiled:
                pass
            finally:
                arena.lid_model_in_memory = original
                env.close()
        archive.save()


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('upstream',type=Path)
    p.add_argument('--only',nargs='+',type=int)
    args = p.parse_args()
    run(args.upstream,args.only)
