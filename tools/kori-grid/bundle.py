"""Collect the modules imported by the upstream tasks, without their desktop renderer."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import gymnasium as gym
import minigrid
import numpy as np
import typing_extensions

OUT = Path(__file__).resolve().parents[2] / 'docs/lab/kori-grid'
ROOT = Path(typing_extensions.__file__).parent
PIN = '1eee18e784b768a96a762386da5f245502f4fa72'
assert (gym.__version__, minigrid.__version__, np.__version__)==('1.4.0','3.3.0','2.6.0')
def original(path):
    return subprocess.check_output(['git','-C',sys.argv[1],'show',f'{PIN}:{path}'])
for name in ['minigrid', 'babyai']:
    (OUT/'source'/name).mkdir(parents=True,exist_ok=True)
    for file in ['run.py','explore.py'] if name=='minigrid' else ['language.py','baby.py']:
        (OUT/'source'/name/file).write_bytes(original(f'methods/{name}/{file}'))
for key in ['BabyAI-BossLevel-v0','MiniGrid-ObstructedMaze-Full-v1']:
    env = gym.make(key)
    env.reset(seed=152263235)
    env.step(1)
    env.close()
files = sorted({Path(m.__file__).relative_to(ROOT) for k,m in tuple(sys.modules.items())
                if k.split('.')[0] in ('gymnasium','minigrid','typing_extensions') and getattr(m,'__file__',None)})
with ZipFile(OUT/'env.zip','w') as arc:
    for path in files:
        arc.writestr(ZipInfo(str(path)),(ROOT/path).read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=9)
    for name in ['gymnasium-1.4.0','minigrid-3.3.0','typing_extensions-4.16.0']:
        lic = ROOT/(name+'.dist-info')/'licenses/LICENSE'
        shutil.copyfile(lic,OUT/'source'/f'{name}-LICENSE.txt')
        arc.writestr(ZipInfo(f'{name}-LICENSE.txt'),lic.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=9)
(OUT/'source/LICENSE.txt').write_bytes(original('LICENSE'))
print(len(files), (OUT/'env.zip').stat().st_size)
