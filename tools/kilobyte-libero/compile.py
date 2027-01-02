"""Build just the MuJoCo 2.3.7 simulation engine for the Panda task."""
import os
from pathlib import Path
import subprocess as sp
import sys

repo=Path(__file__).resolve().parent
sdk,mujoco,ccd,work,target=[Path(x).resolve() for x in sys.argv[1:]]
assert sp.check_output(['git','-C',mujoco,'rev-parse','HEAD']).decode().strip()=='c9246e1f5006379d599e0bcddf159a8616d31441'
assert sp.check_output(['git','-C',ccd,'rev-parse','HEAD']).decode().strip()=='7931e764a19ef6b21b443376c699bbc9c6d4fba8'
os.environ.update(EM_CONFIG=str(sdk/'.emscripten'),EMCC_CORES='1',BINARYEN_CORES='1')
compiler=sdk/'emscripten'
(work/'ccd').mkdir(parents=True,exist_ok=True)
(work/'ccd/config.h').write_text('#define CCD_DOUBLE\n')
src=mujoco/'src/engine'
flags=['-O3','-ffp-contract=off','-fexceptions','-DNDEBUG','-D_POSIX_C_SOURCE=200809L','-D_GNU_SOURCE',
       '-I'+str(work),'-I'+str(ccd/'src'),'-I'+str(mujoco/'src'),'-I'+str(mujoco/'include'),
       '-Wno-macro-redefined','-Wno-deprecated-declarations']
objects=[]
for f in [*sorted(src.glob('*.c')),src/'engine_plugin.cc',*sorted((ccd/'src').glob('*.c')),repo/'cell.c']:
    # 2.3.7 used sizeof(pointer) to allocate two integers in the BVH stack.
    # A native pointer is 8 bytes here. Size the actual record on wasm32.
    if f.name=='engine_collision_driver.c':
        text=f.read_text()
        assert text.count('sizeof(mjCollisionTree*)')==2
        dest=work/f.name
        dest.write_text(text.replace('sizeof(mjCollisionTree*)','sizeof(mjCollisionTree)'))
        f=dest
    dst=work/(f.stem+'.o')
    assert dst not in objects
    objects.append(dst)
    if dst.exists() and dst.stat().st_mtime>f.stat().st_mtime:continue
    cmd=[compiler/'emcc','-std=c11'] if f.suffix=='.c' else [compiler/'em++','-std=c++17']
    print(f.name,flush=True)
    sp.run([*cmd,*flags,'-c',f,'-o',dst],check=True)
(work/'post.js').write_text('Module["world"]=wasmExports;Module["heap"]=()=>HEAPU8;\n')
target.mkdir(parents=True,exist_ok=True)
sp.run([compiler/'em++','-O3','-ffp-contract=off','-fexceptions',*objects,'-sMODULARIZE=1',
        '-sEXPORT_ES6=1','-sEXPORT_NAME=makeWorld','-sENVIRONMENT=worker,web,node',
        '-sALLOW_MEMORY_GROWTH=1','-sSTACK_SIZE=2097152','-sINITIAL_MEMORY=33554432',
        '--post-js',work/'post.js','-o',target/'cell.mjs'],check=True)
