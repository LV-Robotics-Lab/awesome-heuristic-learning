"""Compare a fresh Chrome run, native run and the official holdout rows."""
import json
import os
from pathlib import Path
import sys

import numpy as np

from pack import CASES


def records(path):
    rows=list(map(json.loads,path.read_text().splitlines()))
    data={(r['task'],r['index']):r for r in rows}
    assert len(data)==len(rows) and set(data)=={(k,i) for k,values in CASES.items() for i in values}
    return data


def compare(src,browser,native):
    web=records(browser)
    local=records(native)
    directory=os.environ.get('JEPA_TRACES')
    cases=[]
    for task,indices in CASES.items():
        published=list(map(json.loads,(src/f'targets/results/holdout/{task}.jsonl').read_text().splitlines()))
        for index in indices:
            row=web[task,index]
            lab=local[task,index]
            source=published[index]
            seed=int(source['seed'])
            assert seed==row['seed']==lab['seed']
            b,n=row['result'],lab['result']
            flags=dict(verdict=b['ok']==n['ok']==source['ok'],frames=b['frames']==n['frames']==source['frames'])
            errors={}
            if directory:
                root=Path(directory)
                data=np.load(root/f'{seed}-native.npz')
                commands=data['commands']
                tests=np.fromfile(root/f'{seed}-browser.f64',dtype='<f8').reshape(commands.shape)
                assert commands.shape==(row['counts']['command'],5,16)
                flags['camera_steps']=data['images'].tolist()==row['sample']
                flags['actions_within_1e-12']=bool(np.allclose(commands,tests,atol=1e-12,rtol=0))
                errors=dict(max_angle_rad=float(np.max(abs(commands[:,:,:16].reshape(-1,8)[:,:6]-
                                                        tests[:,:,:16].reshape(-1,8)[:,:6]))),
                            max_finger_m=float(np.max(abs(commands.reshape(-1,8)[:,6:]-
                                                          tests.reshape(-1,8)[:,6:]))))
            cases.append(dict(task=task,index=index,seed=str(seed),matches=flags,action_errors=errors,
                camera_steps=row['sample'],call_paths=row['paths'],operations=row['counts'],
                browser=b,native=n,published=source))
    summary=dict(runs=len(cases),matched={k:sum(c['matches'][k] for c in cases) for k in cases[0]['matches']},
        steps=sum(c['operations']['step'] for c in cases),images=sum(len(c['camera_steps']) for c in cases),
        pass_count=sum(c['browser']['ok'] for c in cases))
    print(json.dumps(dict(summary=summary,trials=cases),indent=2))


if __name__=='__main__':
    compare(*map(Path,sys.argv[1:]))
