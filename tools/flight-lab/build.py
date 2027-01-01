"""Compile the pinned HL Flying Robotics C++ race with read-only probes."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess as sp

from hooks import RACE, PERF, COMPACT, MARKS, observe

REV = '778e819caa50bb8fb56bb23ba7173f47ce0d7226'
HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1]/'docs/lab/flight-lab'


def source(root):
    repo = ['git','-C',str(root)]
    assert sp.check_output(repo+['rev-parse','HEAD'],text=True).strip()==REV
    keep = ['python/cpp','benchmarks/tasks/drone_racing','LICENSE']
    sp.run(repo+['diff','--exit-code',REV,'--',*keep],check=True,stdout=sp.DEVNULL)
    return root/'python/cpp'


def put(file,data):
    file.parent.mkdir(parents=True,exist_ok=True)
    file.write_text(json.dumps(data,separators=(',',':'))+'\n')


def bundle(root,cpp,site):
    for f,dst in [('LICENSE','HL-LICENSE.txt'),
                  ('python/cpp/eigen/COPYING.MPL2','Eigen-MPL2.txt'),
                  ('python/cpp/core/physics/racing/LICENSE','QuadRace-LICENSE.txt')]:
        shutil.copyfile(root/f,site/dst)
    raw = [RACE, PERF, COMPACT, 'drone_racing/interface.hpp', 'core/physics/racing/dynamics.hpp',
           'drone_racing/race.hpp','procedural_racing/race.hpp','random_course.hpp']
    sources = {f:(cpp/f).read_text() for f in raw}
    assert len(sources[PERF].encode())==11537 and len(sources[COMPACT].encode())==3617
    sources['gust.hpp']=(HERE/'gust.hpp').read_text()
    put(site/'code.json',sources)
    tracks=json.loads((cpp/'official.json').read_text())
    output={'official':tracks['official_tracks'],'stress':tracks['stress']}
    for name in ['dev','dev_rot']:
        tasks=root/'benchmarks/tasks/drone_racing'
        output[name]=[dict(c,procedural=1) for c in json.loads((tasks/(name+'.json')).read_text())['scenarios']]
    assert list(map(len,output.values()))==[12,12,24,24]
    put(site/'tracks.json',output)
    return sources


def build(args):
    root=args.source.resolve()
    work=args.build.resolve()
    site=args.site.resolve()
    site.mkdir(parents=True,exist_ok=True)
    cpp=source(root)
    data=bundle(root,cpp,site)
    probes=work/'probe'
    for key in MARKS:
        dest=probes/key
        dest.parent.mkdir(exist_ok=True,parents=True)
        dest.write_text(observe(key,data[key]))
    env=dict(os.environ,EMCC_CORES='1',BINARYEN_CORES='1')
    flags=['-std=c++17','-O3','-ffp-contract=off','-DNDEBUG','-DEIGEN_MPL2_ONLY',
           '-DEIGEN_DONT_VECTORIZE','-I'+str(cpp),'-I'+str(cpp/'core'),
           '-isystem',str(cpp/'eigen'),str(HERE/'driver.cpp')]
    marked=['-I'+str(probes),'-I'+str(cpp/'procedural_racing')]
    if args.native:
        for variant in ['plain','traced']:
            exe=work/variant
            sp.run([os.environ.get('CXX','c++'),*([] if variant=='plain' else marked),*flags,
                    '-o',str(exe)],check=True,env=env)
            print(exe,flush=True)
        sp.run([os.environ.get('CXX','c++'),*flags[:-1],str(HERE/'paired.cpp'),
                '-o',str(work/'paired')],check=True,env=env)
        sp.run([os.environ.get('CXX','c++'),*flags[:-1],str(HERE/'gust.cpp'),
                '-o',str(work/'gust')],check=True,env=env)
    if args.sdk:
        sdk=args.sdk.resolve()
        assert '4.0.23' in sp.check_output([sdk/'em++','--version'],text=True,env=env)
        shutil.copyfile(sdk/'LICENSE',site/'Emscripten-LICENSE.txt')
        for variant in ['plain','traced']:
            out=(work if variant=='plain' else site)/'race.mjs'
            sp.run([str(sdk/'em++'),*([] if variant=='plain' else marked),*flags,
                    '-fwasm-exceptions','--no-entry',
                    '-sENVIRONMENT=web,worker,node','-sMODULARIZE=1','-sEXPORT_ES6=1',
                    '-sFILESYSTEM=0','-sSTACK_SIZE=2MB','-sINITIAL_MEMORY=16MB',
                    '-sEXPORTED_FUNCTIONS=_raceInput,_raceState,_raceGates,_raceTrace,_racePath,_raceOpen,_raceStep,_raceAir,_racePlay',
                    '-sEXPORTED_RUNTIME_METHODS=HEAPF32,HEAPU8','-o',str(out)],env=env,check=True)
            if variant=='traced':
                # Pages delivers .bin as an opaque asset. The loader passes the verified bytes.
                out.with_suffix('.wasm').replace(out.with_suffix('.bin'))
                out.with_suffix('.bin').chmod(0o644)
            print(out,flush=True)
        files={f:sha256((site/f).read_bytes()).hexdigest() for f in ['tracks.json','code.json','race.bin','race.mjs']}
        put(site/'hashes.json',dict(commit=REV,files=files))


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('build',type=Path)
    cli.add_argument('--site',type=Path,default=SITE)
    cli.add_argument('--native',action='store_true')
    cli.add_argument('--sdk',type=Path,help='Path to the emscripten directory with em++')
    build(cli.parse_args())
