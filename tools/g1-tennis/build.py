"""Build the same MuJoCo core as tools/mj36 with a tennis step and contact interface."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import subprocess as sp
import tarfile
import tempfile

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / "docs/lab/g1-tennis"

MUJOCO = '3cada28be775682d226d5cfcb5a12e0def56e6a5'
LIBCCD = '7931e764a19ef6b21b443376c699bbc9c6d4fba8'


def unpack(folder, repo, sha, paths):
    data = sp.check_output(['git','-C',repo,'archive',sha,*paths])
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:') as t:
        t.extractall(folder, filter='data')


def build(tmp,args):
    cc = args.sdk.resolve() / 'bin/clang'
    tmp.mkdir(parents=True,exist_ok=True)
    objects = []
    if not (tmp/'mj').exists():
        unpack(tmp/'mj',args.engine,MUJOCO,['src/engine','src/thread','include','LICENSE'])
        unpack(tmp/'ccd',args.libccd,LIBCCD,['src','BSD-LICENSE'])
        (tmp/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
    for src in sorted(tmp.glob('mj/src/engine/*.c'))+sorted(tmp.glob('ccd/src/*.c')):
        obj=tmp/(src.stem+'.o')
        if not obj.exists():
            ir=sp.check_output([cc,'-std=c11','-O3','-ffp-contract=on','-fvisibility=hidden',
                  '-DNDEBUG','-D_GNU_SOURCE','-D_POSIX_C_SOURCE=200809L','-Imj/src','-Imj/include',
                  '-Iccd/src','-I.','-S','-emit-llvm','-o','-',src],cwd=tmp)
            sp.run([cc,'-O3','-ffp-contract=off','-c','-x','ir','-','-o',obj],
                   input=ir.replace(b'llvm.fmuladd.',b'llvm.fma.'),check=True,cwd=tmp)
        objects.append(obj)
    versions={}
    for key in ('solver','simd'):
        out=tmp/(key+'.wasm')
        extra=[] if key=='solver' else ['-msimd128','-mrelaxed-simd','-Wl,--wrap=fma',args.tools/'mj315/fused.c']
        sp.run([cc,'-std=c11','-O3','-DNDEBUG','-ffp-contract=off',
                '-Imj/src','-Imj/include','-Iccd/src','-I.',HERE/'tennis.c',args.tools/'mj36/trig.c',
                *objects,*extra,'-mexec-model=reactor','-Wl,--allow-undefined','-Wl,--wrap=sin,--wrap=cos',
                '-Wl,-z,stack-size=2097152','-Wl,--initial-memory=67108864','-Wl,--strip-all','-o',out],cwd=tmp,check=True)
        raw=out.read_bytes()
        versions[key]=dict(sha=hashlib.sha256(raw).hexdigest(),size=len(raw))
        (LAB/(key+'.bin')).write_bytes(gzip.compress(raw,mtime=0))
    (LAB/'solver.js').write_text('// Built from MuJoCo 3.6.0 by build.py\nexport const cores='+json.dumps(versions)+';\n')


if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('sdk',type=Path)
    a.add_argument('engine',type=Path)
    a.add_argument('libccd',type=Path)
    a.add_argument('--tools',type=Path,default=HERE.parent)
    a.add_argument('--reuse',type=Path,help='Use a private scratch directory for repeated builds')
    args=a.parse_args()
    args.tools=args.tools.resolve()
    with tempfile.TemporaryDirectory() as temp:
        build(args.reuse.resolve() if args.reuse else Path(temp),args)
