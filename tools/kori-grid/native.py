"""Use the unmodified play functions as the oracle. No trace-stop insertions."""
import csv
from collections import defaultdict
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
ROOT = Path(__file__).resolve().parents[2]
os.chdir(ROOT/'docs/lab/kori-grid')
sys.path[:0] = ['source/minigrid', 'source/babyai', '.']
import trace as bridge
import gymnasium as gym
import run, language

class Watch(bridge.Monitor):
    def reset(self, **kw):
        out = super().reset(**kw)
        self.frame(out[0])
        return out
    def step(self,a):
        out = super().step(a)
        self.frame(out[0])
        return out

tasks = {}
pin = '1eee18e784b768a96a762386da5f245502f4fa72'
for short in ['minigrid','babyai']:
    upstream = subprocess.check_output(['git','-C',sys.argv[1],'show',f'{pin}:supplement/{short}.csv'])
    for row in csv.DictReader(io.StringIO(upstream.decode())):
        task = row.get('env',row.get('task'))
        version=int(row['v'])
        t=tasks.setdefault(task,{'id':task,'seeds':[],'cases':[],'v':[]})
        seed=int(row['seed'])
        if version not in t['v']:
            t['v'].append(version)
        if seed not in t['seeds']:
            t['seeds'].append(seed)
        t['cases'].append((seed,version,int(row['win']),int(row['steps']),float(row['reward'])))
index=[dict(id=t,versions=g['v'],seeds=g['seeds']) for t,g in tasks.items()]
Path('tasks.json').write_text(json.dumps(index,separators=(',',':'))+'\n')
with Path(sys.argv[2]).open('w') as out:
    for task,g in tasks.items():
        env=gym.make(task)
        entry=run if task.startswith('MiniGrid-') else language
        diffs=0
        for seed,v,win,n,r in g['cases']:
            envwatch=Watch(env)
            bridge.digest=hashlib.sha256()
            row=entry.play(envwatch,seed,v)
            results=[int(row['win']),int(row['steps']),float(row['reward'])]
            excepted=[win,n,r]
            if results!=excepted:
                diffs+=1
            out.write(json.dumps([task,seed,v,results+[bridge.digest.hexdigest(),bridge.b64(envwatch.tape)],excepted])+'\n')
        env.close()
        out.flush()
        print(task,len(g['cases']),'archive differences',diffs,flush=True)
