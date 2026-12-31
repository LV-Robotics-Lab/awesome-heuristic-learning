
"""Run the author's public Go2 tests in one CPU process. No rendered footage."""
from pathlib import Path
import argparse
import csv
import hashlib
import json
import os
import platform
import sys

REVISION = '5599d31bf30da8f6bc467f6326dea7eef5cded64'
MANIFEST = '89b5a7940839f41e7ef326b453906a2b4e8abc02fc9f9670ca81ed907e58824a'
FAMILIES = ['main','stress','exploratory','offset']+[f'dev-V{i}' for i in range(4)]
SOURCES = ['arena.py','policy.py','relative.py','offset.py','sensitivity.py']
METRICS = ['end_x','end_y','end_dist','z_min','tilt_max','hold_dist','hold_yaw','hold_speed']


def verify(repo):
    manifest = (repo/'SHA256SUMS').read_bytes()
    if hashlib.sha256(manifest).hexdigest() != MANIFEST:
        raise ValueError(f'Expected the public {REVISION} manifest')
    expected = {line[66:]:line[:64] for line in manifest.decode().splitlines()}
    for path in SOURCES+['dev.py','evaluate.py','model/go2.xml','model/LICENSE',
                         'results/draw.json','results/offset-draw.json','PROTOCOL.md',
                         'OFFSET.md','requirements.txt']+[f'results/{n}.csv' for n in FAMILIES]:
        if hashlib.sha256((repo/path).read_bytes()).hexdigest() != expected[path]:
            raise ValueError(f'Bad source {path}')
    return expected


def cases(repo):
    for family in FAMILIES:
        with (repo/'results'/f'{family}.csv').open() as f:
            for ref in csv.DictReader(f):
                group=family.split('-')[0]
                version=ref.get('version','V3')
                sensor=ref.get('condition','clean')
                yield group,version,sensor,int(ref['seed']),ref


def compare(repo, out, examples=False):
    verify(repo)
    for name in ['OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','VECLIB_MAXIMUM_THREADS']:
        os.environ[name]='1'
    import numpy as np
    import mujoco
    if (mujoco.__version__,np.__version__) != ('4.2.0','2.2.4'):
        raise ValueError('Use MuJoCo 4.2.0 and NumPy 2.2.4')
    sys.path.insert(0,str(repo))
    import arena, policy, evaluate, dev, offset, sensitivity
    main=evaluate.load_draw(repo/'results/draw.json')
    offset_meta=json.loads((repo/'results/offset-draw.json').read_text())
    assert offset_meta['sha256']==offset.files()
    assert not set(offset_meta['seeds']) & set(main['primary']+main['stress'])
    groups={}
    draws={}
    observed=set()
    traces={}
    discrepancies=[]
    out.mkdir(exist_ok=False,parents=True)
    for number,(group,version,sensor,seed,ref) in enumerate(cases(repo),1):
        key=f'{group}/{version}/{sensor}'
        if (key,seed) in observed:
            raise ValueError('Repeated release')
        observed.add((key,seed))
        stats=groups.setdefault(key,dict(n=0,ok=0,reference=0,verdict=0,digest=0,
                                         failure=0,metrics=0,maxDistanceError=0.))
        if examples and stats['n']:
            continue
        keep=not stats['n']
        saved=None
        if group=='offset':
            row,saved=offset.run((sensor,version,seed,keep))
            assert seed in offset_meta['seeds']
        elif group=='exploratory':
            row,y=sensitivity.probe((seed,sensor,float(ref['bias_x_m'])))
            row['max_delta_y_m']=float(np.max(np.abs(y-traces[seed])))
        elif group=='dev':
            row=dev.run((version,seed))
            assert 0<=seed<20
        else:
            row,projection,saved=evaluate.run((version,seed,group=='stress',keep))
            assert seed in main['stress' if group=='stress' else 'primary']
            if group=='main' and version=='V3':
                traces[seed]=projection[:,1]
        if keep and saved is not None:
            states,commands=saved
            encoded=states.astype('<f8').tobytes()+commands.astype('<f8').tobytes()
            assert hashlib.sha256(encoded).hexdigest()==row['trace_sha256']
            (out/(key.replace('/','-')+'.bin')).write_bytes(encoded)
        for attr in ('x','y','yaw_deg','mu','push_N','push_tick'):
            if row[attr]!=float(ref[attr]):
                raise ValueError(f'Draw mismatch {key}, {seed}, {attr}')
        passed=ref['ok']=='True'
        values_equal=all(row[k]==float(ref[k]) for k in METRICS)
        mismatch=row['trace_sha256']!=ref['trace_sha256']
        stats['n']+=1
        stats['ok']+=int(row['ok'])
        stats['reference']+=int(passed)
        stats['verdict']+=int(row['ok']==passed)
        stats['digest']+=int(not mismatch)
        stats['failure']+=int(row['failure']==ref['failure'])
        stats['metrics']+=int(values_equal)
        stats['maxDistanceError']=max(stats['maxDistanceError'],abs(row['end_dist']-float(ref['end_dist'])))
        if mismatch or row['ok']!=passed or not values_equal:
            discrepancies.append([key,seed,row['ok'],passed,row['trace_sha256'],row['end_dist']])
        if group=='exploratory':
            stats['peakY']=stats.get('peakY',0)+int(float(ref['max_delta_y_m'])==row['max_delta_y_m'])
        if keep or number%100==0:
            print(number,key,seed,stats['digest'],stats['verdict'],len(discrepancies),flush=True)
        draws[(key,seed)]={name:row[name] for name in METRICS+['ok','failure','trace_sha256']}
    result=dict(revision=REVISION,environment=evaluate.environment(),firstOnly=examples,
                groups=groups,discrepancies=discrepancies)
    (out/'native.json').write_text(json.dumps(result,indent=2)+'\n')
    (out/'rows.json').write_text(json.dumps({k+'/'+str(seed):v for (k,seed),v in draws.items()}))
    print('Total',len(draws),'different',len(discrepancies),flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--first',action='store_true',help='Check the first draw of every policy and condition.')
    args=parser.parse_args()
    if sys.flags.optimize:
        raise SystemExit('Leave assertions enabled.')
    compare(args.repo.resolve(),args.out.resolve(),args.first)
