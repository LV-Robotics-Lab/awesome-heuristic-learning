"""Build pinned entries from Dyno 0.5.0 C output and losslessly pack the G1 scene."""
import argparse
import ast
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import tempfile
import xml.etree.ElementTree as ET
import numpy as np
from hooks import POINTS

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / 'docs/lab/dyno'
DREPO = '1d92bdd3140999bc4d7a92c251a03970dccdb419'
MREPO = 'c78175e250ba36b0c131b8886bdce64eb77bb22a'
FNS = re.compile(r'^static [A-Za-z0-9_]+ f(\d+)_([A-Za-z0-9_]+)\([^{};]*\) \{$', re.M)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def store(name, raw):
    (TARGET/name).write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    return dict(file=name, size=len(raw), hash=sha(raw))


def simulator(text, name, traced):
    marker = '#elif defined(DY_BARE)\nstatic void dy_begin(void) {}'
    assert text.count(marker) == 1
    # Replace process signal handlers only. Dyno's simulator clock and motor
    # guards remain in effect, including the repeated 5 ms checks inside waits.
    text = text.replace(marker, '#elif defined(__wasi__)\nstatic void dy_begin(void) {}\n'+marker)
    names = {}

    def frame(m):
        i, label = int(m[1]), m[2]
        if '__' in label:
            return m[0]
        names[i] = label.replace('Place_', 'Place.')
        return m[0] + (f'\nFRAME({i+1});' if traced else '')

    text = FNS.sub(frame, text)
    assert 'main' in names.values()
    text = '#include "host.h"\n' + text
    if traced:
        for line, prefix, *values in POINTS[name]:
            pat = r'^'+re.escape(prefix)+r'[^\n]*$'
            args = ', '.join(values + ['0']*(3-len(values)))
            text, n = re.subn(pat, lambda m: m[0]+f'\nrace_pause({line}, {args});', text, flags=re.M)
            assert n == 1, (name, line, prefix, n)
    # The ABI order comes from dy_sim_given in Dyno's generated simulator.
    table = ['clock', 'sleep']
    def receiver(i, kind, action):
        return f'static int slot{i}(double {kind}) {{ {action}; return {int(2 <= i < 54)}; }}\n'
    text += receiver(0, '*v', '*v=race_read(0)')
    text += receiver(1, 'v', 'race_pause(0,v,0,0)')
    for i in range(2,77):
        match = re.search(r'^(?:void|double) x_(\w+)\([^;{]*\) \{\n[^;\n]*dy_sim_given\['+str(i)+r'\];', text, re.M)
        assert match, i
        table.append(match[1])
        text += receiver(i, '*v', f'*v=race_read({i})') if i<54 else receiver(i, 'v', f'race_motor({i},v)')
    text += 'EXPORT("play") void race_play(void){\n'
    text += ''.join(f'dy_sim_py_give({i}, (void (*)(void))slot{i});\n' for i in range(77))
    text += 'dy_sim_py_main();\n}\n'
    return text, {i+1:name for i,name in names.items()}, table


def compile_one(name, a, work, joints, traced):
    p = a.race/'entries'/(name+'.dy')
    shutil.copyfile(p, work/'g1.dy')
    src = sp.check_output([a.dyno,'emit','--sim','g1.dy'], cwd=work).decode()
    text, funcs, table = simulator(src, name, traced)
    assert table[2:25] == ['angle_'+j for j in joints]
    assert table[25:48] == ['aim_'+j for j in joints]
    assert table[48:54] == ['lean_forward','lean_left','heading','rate_forward','rate_left','rate_turn']
    assert table[54:] == ['turn_'+j for j in joints]
    body = work/'program.c'
    body.write_text(text)
    raw, output = work/'program.wasm',work/'suspended.wasm'
    flags = ['-std=gnu11','-O2','-ffp-contract=off','-fwasm-exceptions','-mllvm','-wasm-enable-sjlj',
             '-D_WASI_EMULATED_SIGNAL','-D_WASI_EMULATED_PROCESS_CLOCKS','-D_WASI_EMULATED_MMAN',
             '-Wno-unused-function','-mexec-model=reactor','-I',HERE]
    sp.run([a.wasi/'bin/clang',*flags,body,'-lsetjmp','-o',raw],check=True)
    sp.run([a.opt, raw, '--strip-debug','--strip-producers','--asyncify','--pass-arg=asyncify-imports@dyno.pause','-o',output],check=True)
    if not traced:
        (a.plain/(name+'.wasm')).write_bytes(output.read_bytes())
        return
    source = p.read_text()
    prefix = (a.race/'robot.dy').read_text()
    assert source.startswith(prefix)
    data = store(name+'.bin',output.read_bytes())
    data.update(own=p.stat().st_size-len(prefix.encode()), functions=funcs, lines=[row[0] for row in POINTS[name]],
                code=sha(source.encode()), generated=sha(src.encode()))
    (TARGET/'source'/p.name).write_bytes(source.encode())
    return data


def load_arena(race):
    fields = ast.parse((race/'arena.py').read_text()).body
    return next(ast.literal_eval(x.value) for x in fields if isinstance(x,ast.Assign) and x.targets[0].id=='JOINTS')


def pack_g1(root):
    entries = ['scene.xml','g1.xml']+['assets/'+e.attrib['file'] for e in ET.parse(root/'g1.xml').findall('.//asset/mesh')]
    files = [(path,(root/path).read_bytes()) for path in entries]
    packed = store('scene.bin',b''.join(data for _,data in files))
    packed['files'] = [[path,len(data)] for path,data in files]
    assert len(files)==37
    return packed


def main():
    p = argparse.ArgumentParser()
    for field in ['race','menagerie','wasi','opt']:
        p.add_argument(field,type=lambda x: Path(x).resolve())
    p.add_argument('--dyno',default='dyno')
    p.add_argument('--plain',type=Path)
    p.add_argument('--reuse-scene',action='store_true')
    a=p.parse_args()
    assert sp.check_output([a.dyno,'--version']).strip()==b'dyno 0.5.0'
    os.environ['BINARYEN_CORES']='1'
    if a.plain:
        a.plain.mkdir(parents=True,exist_ok=True)
    (TARGET/'source').mkdir(parents=True,exist_ok=True)
    g1=a.menagerie/'unitree_g1'
    shutil.copyfile(a.race.parents[1]/'LICENSE',TARGET/'source/Dyno-LICENSE.txt')
    shutil.copyfile(g1/'LICENSE',TARGET/'source/Unitree-LICENSE.txt')
    shutil.copyfile(a.race/'arena.py',TARGET/'source/arena.py.txt')
    shutil.copyfile(a.race/'robot.dy',TARGET/'source/robot.dy')
    pins=HERE/'sources.json'
    paths={**{str(p.relative_to(a.race)):p for p in [a.race/'arena.py',a.race/'robot.dy',*a.race.glob('entries/*.dy'),*a.race.glob('scores/*.jsonl')]},
           **{str(p.relative_to(a.menagerie)):p for p in [g1/'scene.xml',g1/'g1.xml',*(g1/'assets').glob('*.STL')]}}
    locked={n:sha(p.read_bytes()) for n,p in paths.items()}
    if pins.exists():
        assert locked==json.loads(pins.read_text()),'Changed upstream inputs'
    else:
        pins.write_text(json.dumps(locked,sort_keys=True,indent=2)+'\n')
    joints=load_arena(a.race)
    scene=json.loads((TARGET/'manifest.json').read_text())['scene'] if a.reuse_scene else pack_g1(g1)
    manifest=dict(rev=DREPO, robot=MREPO, joints=joints, scene=scene, arena=locked['arena.py'], players={})
    with tempfile.TemporaryDirectory() as directory:
        for name in POINTS:
            program=manifest['players'][name]=compile_one(name,a,Path(directory),joints,True)
            print(name,program['own'],program['size'],flush=True)
            if a.plain:
                compile_one(name,a,Path(directory),joints,False)
    # Use NumPy's exact draw order, with no policy outputs or future states.
    manifest['seeds']={}
    for s in range(100,120):
        rng=np.random.default_rng(s)
        manifest['seeds'][s]=[rng.uniform(-.01,.01) for _ in range(23)]+[rng.uniform(.7,1.)]
    (TARGET/'manifest.json').write_text(json.dumps(manifest,indent=1)+'\n')


if __name__ == '__main__':
    main()
