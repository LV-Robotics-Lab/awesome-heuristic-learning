"""Check the browser port against the released raw-screen paddle controllers.
Usage: python3.12 tools/paddle/compare.py /path/to/envpool /path/to/breakout.mp4 [--write]
"""
import argparse
import hashlib
import json
import subprocess
import sys
import types
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / 'docs/lab/paddle'
CLI = argparse.ArgumentParser(description=__doc__)
CLI.add_argument('envpool', type=Path, help='EnvPool v1.4.0 checkout')
CLI.add_argument('clip', type=Path, help='The 4.9 s essay clip')
CLI.add_argument('--write', action='store_true', help='Update the compressed observation table')
args = CLI.parse_args()

def digest(path, sha):
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha, path

digest(args.clip, 'db4375cc6da93430b797225c2d44482e3b834a69899b795265cd2490eeb1b073')
atari = args.envpool / 'envpool/atari'
for mod, sha in {
    '_controller':'ffcc5ccccb50f7ad27d9bb1cbefda42a4e32d06e632b3f51d2d1d3d650bc205c',
    '_paths':'bb25401b45c094413c5ee7ebbb05216ead6508e91013aca2f71801bb6f593596',
    '_paddle':'1572dde146f903b24e2235be4d0a0717ca5fda4ff856fd3d790e94d34733f950',
}.items():
    digest(atari / (mod+'.py'), sha)
# Supply only the wrapper base class. All policy methods and constants come
# from the selected Python files. This check does not start EnvPool or ALE.
for pkg in ('envpool','envpool.atari','envpool.heuristic'):
    sys.modules[pkg] = types.ModuleType(pkg)
sys.modules['envpool.atari'].__path__ = [str(atari.resolve())]
sys.modules['envpool.heuristic'].StatefulHeuristic = object
from envpool.atari._paddle import Breakout, Pong, _centroid

def observations():
    data = subprocess.check_output([
        'ffmpeg','-loglevel','error','-i',args.clip,'-s','160x210','-sws_flags','area',
        '-an','-f','rawvideo','-pix_fmt','rgb24','-'])
    frames = np.frombuffer(data,dtype=np.uint8).reshape((294,210,160,3))
    for frame in frames:
        # The MP4 compresses palette colors. Remove the black-level residue
        # before summing the red channel, with a lower threshold on blue bricks.
        obs = np.zeros((3,210,160),dtype=np.uint8)
        obs[0] = frame[:,:,0] > 85
        obs[0,60:94:6,12:152:8] = frame[60:94:6,12:152:8,0] > 35
        yield obs

def compare(engine,obs,i):
    cmd,strength = engine.move(obs,i)
    assert strength==1
    return [cmd,engine._dial,engine._target,engine._sprite,engine._contact]

engine = Breakout(raw=True)
engine._reset()
rows, walls, gold = [],[],[]
for i,obs in enumerate(observations()):
    ball = _centroid(obs[0],(8,96,152,189),0)
    xs = np.flatnonzero(obs[0,190,8:152])
    assert xs.size
    wall = engine._wall(obs)
    code = [int(x) for x in np.flatnonzero(wall)]
    if code not in walls:
        walls.append(code)
    rows.append([*(ball or [None,None]),float(xs.mean()+8.5),int(xs.size),walls.index(code)])
    gold.append(compare(engine,obs,i))
payload = json.dumps({'walls':walls,'frames':rows},separators=(',',':'))+'\n'
if args.write:
    (WEB/'observations.json').write_text(payload)
assert json.loads((WEB/'observations.json').read_text()) == json.loads(payload)
fixtures = [{'game':'breakout','expected':gold}]
# Deterministic coordinate probes covering both directions, reflections and
# several vertical slopes. They are synthetic measurements, not match records.
for start in [51,80,111,147,185]:
    for dy in [-3,-1,0,1,2,3]:
        for dx in [1,2,3,4]:
            engine = Pong(raw=True)
            engine._reset()
            inputs, expected = [],[]
            for t in range(116//dx):
                x = 22 + t*dx
                y = 191 - abs((start-37+t*dy)%308 -154)
                obs = np.zeros((3,210,160),dtype=np.uint8)
                obs[1,y-2:y+2,x-1:x+1] = 240
                inputs.append(_centroid(obs[1],(20,34,140,194),230))
                expected.append(compare(engine,obs,t))
            fixtures.append({'game':'pong','frames':inputs,'expected':expected})
subprocess.run(['node',HERE/'check.mjs'],input=json.dumps(fixtures),text=True,check=True)
