"""Compile the two original C kernels and MuJoCo 3.11.0 using WASI SDK 35."""
from pathlib import Path
import os,hashlib,gzip,json,subprocess,shutil,re
T=Path(__file__).resolve().parent
D=T.parents[1]/'docs/lab/simon-wbt'
D.mkdir(parents=True,exist_ok=True)
def path(k):return Path(os.environ[k]).resolve()
SRC=path('SRC');MJ=path('MJ');CCD=path('CCD');OBJ=path('OBJ')
OBJ.mkdir(parents=True,exist_ok=True)
cc=path('WASI')/'bin/clang'
def run(*args):subprocess.run([cc,*args],check=True)
pins={}
def data(name,raw):
    pins[name]=hashlib.sha256(raw).hexdigest()
    (D/name).write_bytes(gzip.compress(raw,compresslevel=7,mtime=0))
if os.environ.get('PACK'):
    data('inputs.bin',(OBJ/'inputs').read_bytes())
    data('program.bin',(OBJ/'program').read_bytes())
    for src,dst in [(SRC/'LICENSE','LICENSE'),(SRC/'THIRD_PARTY_NOTICES.md','THIRD_PARTY_NOTICES.md'),
            (SRC/'cbwbt/LICENSE','cbwbt-LICENSE'),(SRC/'robots/unitree_g1/LICENSE','G1-LICENSE'),
            (MJ/'LICENSE','MuJoCo-LICENSE.txt'),(CCD/'BSD-LICENSE','libccd-LICENSE.txt')]:
        shutil.copyfile(src,D/dst)
(OBJ/'ccd').mkdir(exist_ok=True)
(OBJ/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
sources=[*sorted((MJ/'src/engine').glob('*.c')),*sorted((CCD/'src').glob('*.c'))]
objects=[]
for src in sources+[SRC/'controller/plan.c',SRC/'controller/estimator.c',T/'walk.c']:
    obj=OBJ/(src.stem+'.o')
    objects.append(obj)
    if obj.exists() and obj.stat().st_mtime_ns>max(src.stat().st_mtime_ns,Path(__file__).stat().st_mtime_ns):continue
    flags=['-std=c11','-O3','-fvisibility=hidden','-DNDEBUG','-D_GNU_SOURCE','-D_POSIX_C_SOURCE=200809L',
           '-I',MJ/'src','-I',MJ/'include','-I',CCD/'src','-I',OBJ,'-I',SRC/'controller']
    if src.stem in ('plan','estimator','walk'):
        flags+=['-DV=35','-DU=29','-DNOCLOCK','-DCLOCK_THREAD_CPUTIME_ID=CLOCK_MONOTONIC']
    if src.stem in ('plan','estimator'):
        flags+=['-ffast-math','-Wno-literal-conversion']
        text=src.read_text()
        def add(m):
            name=m.group(1)
            assert name.isidentifier()
            return m.group(0)+' int __attribute__((cleanup(unrecord))) scope=record("'+name+'");'
        # One entry event per actual algorithm call. Leave inner linear algebra untouched.
        code,n=re.subn(r'^(?:(?:static|inline) )*(?:int|void|double) (f|run|advance|footsteps|linearize|tick|solve)\([^;{}]*?\)\s*\{',add,text,flags=re.M)
        assert n>0
        src=OBJ/src.name
        src.write_text('extern int record(const char*);extern void unrecord(int*);\n'+code)
    else:flags+=['-ffp-contract=off']
    run(*flags,'-c',src,'-o',obj)
if os.environ.get('PACK'):
    dest=OBJ/'simon.wasm'
    run('-O3',*objects,'-mexec-model=reactor','-Wl,--allow-undefined','-Wl,--wrap=mj_step','-Wl,-z,stack-size=4194304','-Wl,--initial-memory=33554432','-Wl,--strip-all','-o',dest)
    data('core.bin',dest.read_bytes())
    (D/'pins.js').write_text('export const hashes='+json.dumps(pins,indent=2)+';\n')
