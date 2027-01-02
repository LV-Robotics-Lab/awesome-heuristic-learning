"""Materialize the pinned mesh-free collision scene and replay the original CLI."""
import argparse
import ast
import hashlib
import json
import math
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'docs/lab/go2-lidar'
REV = 'c900d51a3d4314f53b402c1e0dc22e63c82f83ac'


def read(root):
    contents = {}
    for path, digest in json.loads((HERE/'pins.json').read_text()).items():
        raw = (root/path).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == digest, path
        contents[path] = raw.decode()
    return contents


def pinned_function(contents, path, name, env):
    mod = ast.parse(contents[path])
    mod.body = [x for x in mod.body if isinstance(x, ast.FunctionDef) and x.name == name]
    assert len(mod.body) == 1
    exec(compile(mod, path, 'exec'), env)
    return env[name]


def config(root, data):
    old = Path.cwd()
    import os
    try:
        os.chdir(root)
        scene = pinned_function(data, 'terrain.py', 'scene', dict(math=math, ET=ET))
        model = ET.fromstring(scene([[-7, 18, 0, 0]]))
    finally:
        os.chdir(old)
    model.find("worldbody/geom[@name='slab0']").set("group", "5")
    rows = json.loads(data['records/long.json'])
    assert len(rows) == 220
    files = {k:data[k] for k in ['real/arena_long.cpp', 'real/avoid_long.hpp', 'policy.hpp',
                                 'configs/reflex.json', 'long_eval.py', 'avoid.py']}
    return dict(rev=REV, files=files, xml=ET.tostring(model).decode(),
                visual=data['model/go2.xml'], cases=[r['case'] for r in rows])


def run_native(data, cfg, exe):
    env = dict(LONG=('corridor_3box', 'slalom_5box', 'corridor_deadend'))
    pinned_function(data, 'avoid.py', 'passed', env)
    score = pinned_function(data, 'long_eval.py', 'success', env)
    params = json.loads(data['configs/reflex.json'])
    results = []
    with tempfile.TemporaryDirectory() as tmp:
        xml = Path(tmp)/'scene.xml'
        for c in cfg['cases']:
            world = ET.fromstring(cfg['xml'])
            for x,y,w,d,h in c['boxes']:
                ET.SubElement(world.find('worldbody'), 'geom', type='box', group='4',
                              size=f'{w/2} {d/2} {h/2}',pos=f'{x} {y} {h/2}')
            xml.write_bytes(ET.tostring(world))
            args = [c['seed'],1,c['delay'],c['loss'],c['manual'],c['blind'],c['mu'],c['deadline']]
            row = ' '.join(map(str,params+args))+'\n'
            a = list(map(float,subprocess.check_output([exe,xml],input=row,text=True,timeout=30).split()))
            assert len(a) == 9 and all(map(math.isfinite,a))
            results.append([c['kind'],c['seed'],a,score(c,a)])
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('src', type=Path)
    parser.add_argument('arena', type=Path)
    args = parser.parse_args()
    data = read(args.src)
    print(json.dumps(run_native(data,config(args.src,data),args.arena.resolve()),separators=(',',':')))
