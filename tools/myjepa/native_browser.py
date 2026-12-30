"""Create independent per-shot and command references in a temporary directory."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import numpy as np

from starts import CONFIG, TASKS, checked, setup

# One-based start numbers of all 20 failures in the recorded macOS suite.
FAILURES={'push':[9,905,1489,2139,2391,2562,2590,2831,2875,3290,4003,4444,4787],
          'jepa':[351,1256,1257,3753,4048],'marker':[549],'buds':[2632]}

def prepare(source,scratch):
    manifest=Path('reports/rgb/rgb-test-1798549088498491896/config.json')
    body=checked(source/manifest,CONFIG)
    (scratch/manifest.parent).mkdir(parents=True)
    (scratch/manifest).write_bytes(body)
    for name,sha in json.loads(body)['files'].items():
        path=scratch/name
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(checked(source/name,sha))
    for marker in ('__init__.py','jointed/__init__.py'):
        if not (scratch/marker).exists():
            (scratch/marker).write_bytes(b'')
    key=hashlib.sha256((scratch/'rgb/sensor.cpp').read_bytes()+(scratch/'camera_cpu.cpp').read_bytes()).hexdigest()[:16]
    target=scratch/'rgb'/f'sensor-{key}.so'
    subprocess.run(['c++','-std=c++17','-O3','-fPIC','-shared','rgb/sensor.cpp','-o',target],cwd=scratch,check=True)
    return setup(scratch)

def capture(cfg,task,index,out,store):
    from jointed.layout import sample
    from rgb.camera import Camera
    from rgb.sim import run
    from rgb.policy import play

    seed=(cfg['root']<<36)|((index-1)<<4)|(TASKS.index(task)<<1)|1
    scene=sample(task,'test',seed)
    prefix=out/f'{task}-{index}'
    commands=[]
    frames=[]

    def drive(task):
        it=play(task)
        image=None
        while True:
            try:item=it.send(image)
            except StopIteration:return
            if not isinstance(item,str):
                commands.append(item)
            image=yield item

    class CameraLog(Camera):
        def __call__(self,data,name):
            pixels=super().__call__(data,name)
            if store and (index==1 or name.startswith('wrist')):
                stem=f'{prefix}-{len(frames)}'
                rows,views=self.scene.create(data)
                rows.tofile(stem+'.geom')
                views.tofile(stem+'.cam')
                pixels.tofile(stem+'.rgb')
            return pixels

    def record(name,k,pixels):
        frames.append([name,k,hashlib.sha256(pixels).hexdigest()])

    try:
        result=run(scene,record=record,policy=drive,sensor=CameraLog)
    except ValueError as e:
        result=dict(ok=False,errors=[str(e)])
    np.asarray(commands,dtype='<f8').tofile(str(prefix)+'.commands')
    row=dict(task=task,index=index,seed=str(seed),n=len(commands),frames=frames,**result)
    print(task,index,len(commands),len(frames),row['ok'],row['errors'],flush=True)
    return row

def main():
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--frames',action='store_true')
    p.add_argument('--trials',type=int,default=5)
    args=p.parse_args()
    out=args.output.resolve()
    out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as run:
        info=prepare(args.source.resolve(),Path(run))
        with (out/'reference.jsonl').open('w') as file:
            for task in TASKS:
                indices=list(range(1,args.trials+1))+[j for j in FAILURES.get(task,[]) if j>args.trials]
                for index in indices:
                    print(json.dumps(capture(info,task,index,out,args.frames),allow_nan=False),file=file,flush=True)

if __name__=='__main__':
    main()
