"""Build HL Flying Robotics from a clean checkout or this target's corresponding source ZIP."""
import argparse
import json
import os
from hashlib import sha256
from pathlib import Path
import shutil
import subprocess as sp
import zipfile

from hooks import mark

HERE=Path(__file__).resolve().parent
REV="778e819caa50bb8fb56bb23ba7173f47ce0d7226"
SITE=HERE.parents[1]/'docs/lab/flight-nav'
GROUPS=[['sim_api.cpp','core/world/*.cpp'],['core/physics/*.cpp'],['planner.cpp'],
        ['tracking.cpp'],['target_tracking/*.cpp'],['exploration.cpp'],
        ['autonomous_exploration/*.cpp'],['core/sensors/**/*.cpp']]


def digest(data):
    return sha256(data).hexdigest()


def upstream(path):
    path=path.resolve()
    if (path/'.git').exists():
        repo=['git','-C',path]
        assert sp.check_output(repo+['rev-parse','HEAD'],text=True).strip()==REV
        sp.run(repo+['diff','--exit-code',REV,'--','python','THIRD_PARTY_LICENSES.md','LICENSE'],check=True)
    else:
        assert (path/'REVISION').read_text().strip()==REV
        for key,h in json.loads((path/'files.json').read_text()).items():
            assert digest((path/key).read_bytes())==h,key
    return path/'python/cpp'


def write(file,data):
    file.parent.mkdir(parents=True,exist_ok=True)
    if not file.exists() or file.read_bytes()!=data:
        file.write_bytes(data)


def pack(root,site,sdk):
    paths=[f.relative_to(root) for f in (root/'python/cpp').rglob('*') if f.is_file()]
    paths.extend(map(Path,['LICENSE','THIRD_PARTY_LICENSES.md','policies.sha256','python/build.py',
                          'python/hl_sim.py','python/run_avoidance.py','python/run_tracking.py','python/run_exploration.py']))
    files={'upstream/'+p.as_posix():(root/p).read_bytes() for p in sorted(paths)}
    files['upstream/files.json']=json.dumps({k[9:]:digest(v) for k,v in files.items()},indent=2).encode()
    files['upstream/REVISION']=(REV+'\n').encode()
    for p in ['build.py','bridge.cpp','hooks.py','observe.hpp','COPYING','SOURCE.md']:
        files['tools/flight-nav/'+p]=(HERE/p).read_bytes()
    files['Emscripten-LICENSE.txt']=(sdk/'LICENSE').read_bytes()
    with zipfile.ZipFile(site/'source.zip','w') as z:
        for key,data in files.items():
            z.writestr(zipfile.ZipInfo(key),data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    for k,v in [('LICENSE','HL-LICENSE.txt'),('python/cpp/core/LICENSE','GPL-3.0.txt'),
                ('python/cpp/core/LICENSE.YOPO','YOPO-LICENSE.txt'),('python/cpp/eigen/COPYING.MPL2','Eigen-MPL2.txt'),
                ('THIRD_PARTY_LICENSES.md','THIRD_PARTY_LICENSES.md')]:
        write(site/v,files['upstream/'+k])
    write(site/'Emscripten-LICENSE.txt',files['Emscripten-LICENSE.txt'])
    write(site/'forest.ply',files['upstream/python/cpp/tree.ply'])
    write(site/'SOURCE.md',files['tools/flight-nav/SOURCE.md'])


def build(a,host,observed):
    src=upstream(a.source)
    work=a.build.resolve()/host
    out=a.site.resolve()
    out.mkdir(exist_ok=True,parents=True)
    suffix='trace' if observed else 'stock'
    cpp=work/suffix/'cpp'
    for p in src.rglob('*'):
        if p.is_file(): write(cpp/p.relative_to(src),p.read_bytes())
    if observed:
        mark(cpp,out)
    wasm=host=='wasm'
    sdk=a.sdk.resolve() if wasm else None
    cxx=str(sdk/'em++') if wasm else os.environ.get('CXX','c++')
    version=sp.check_output([cxx,'--version'],text=True)
    if wasm:
        assert '4.0.23' in version,version
    flags=['-std=c++17','-O3','-DNDEBUG','-DEIGEN_MPL2_ONLY','-DEIGEN_DONT_VECTORIZE',
           '-ffp-contract=off','-I.','-Icore','-Icore/sensors','-isystem','eigen']
    flags+=['-fwasm-exceptions'] if wasm else ['-fPIC','-pthread']
    env=dict(os.environ,EMCC_CORES='1',BINARYEN_CORES='1')
    groups=[sorted([p for g in items for p in cpp.glob(g)]) for items in GROUPS]
    paths=[]
    for i,group in enumerate(groups+[[]]):
        head=''
        if observed and (not group or any(p.name in ['planner.cpp','tracking.cpp','exploration.cpp'] for p in group)):
            head='#define FLIGHT_PROBES\n#include "'+str(cpp/'observe.hpp')+'"\n'
        if not group: group=[HERE/'bridge.cpp']
        text=head+''.join('#include "'+(p.relative_to(cpp).as_posix() if p.is_relative_to(cpp) else str(p))+'"\n' for p in group)
        rec=work/suffix/f'g{i}.cpp'
        write(rec,text.encode())
        obj=rec.with_suffix('.o')
        flags_i=flags+['-c',str(rec)]
        deps=sp.check_output([cxx,*flags,str(rec),'-M'],cwd=cpp,env=env,text=True).replace('\\\n',' ').split()[1:]
        h=sha256((version+str(flags_i)).encode())
        for p in sorted(set(deps)):
            p=cpp/p
            if p.is_relative_to(cpp) or p.is_relative_to(HERE) or p==rec:
                h.update(p.read_bytes())
        if not obj.exists() or not obj.with_suffix('.sha').exists() or obj.with_suffix('.sha').read_text()!=h.hexdigest():
            print(host,suffix,i,group[0].name,flush=True)
            sp.run([cxx,*flags_i,'-o',str(obj)],cwd=cpp,check=True,env=env)
            write(obj.with_suffix('.sha'),h.hexdigest().encode())
        paths.append(str(obj))
    if not wasm:
        sp.run([cxx,*flags,*paths,'-o',work/suffix/'native'],env=env,check=True)
    else:
        dest=(out if observed else work/suffix)/'flight.mjs'
        sp.run([cxx,*flags,*paths,'--no-entry','-sMODULARIZE','-sEXPORT_ES6',
                '-sENVIRONMENT=web,worker,node','-sFORCE_FILESYSTEM','-sSTACK_SIZE=8MB',
                '-sALLOW_MEMORY_GROWTH=1','-sINITIAL_MEMORY=64MB',
                '-sEXPORTED_FUNCTIONS=_open_flight,_fly_tick,_read_result,_result_count',
                '-sEXPORTED_RUNTIME_METHODS=FS,HEAPF32,ccall','-o',dest],env=env,check=True)
        dest.with_suffix('.wasm').replace(dest.with_suffix('.bin'))
        dest.with_suffix('.bin').chmod(0o644)
        if observed:
            pack(a.source.resolve(),out,sdk)
            sealed={name:digest((out/name).read_bytes()) for name in ['flight.bin','forest.ply','code.json']}
            write(out/'integrity.json',(json.dumps(sealed,indent=2)+'\n').encode())
    print('Built',host,suffix,flush=True)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('build',type=Path)
    cli.add_argument('--site',type=Path,default=SITE)
    cli.add_argument('--native',action='store_true')
    cli.add_argument('--sdk',type=Path)
    cli.add_argument('--variant',choices=['stock','trace','both'],default='both')
    a=cli.parse_args()
    if not (a.native or a.sdk):cli.error('Choose --native and/or --sdk')
    for host in (['wasm'] if a.sdk else [])+(['native'] if a.native else []):
        if a.variant!='trace':build(a,host,False)
        if a.variant!='stock':build(a,host,True)
