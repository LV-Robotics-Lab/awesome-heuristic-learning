"""Compare every integrated state and contact in the independent solver runs."""
import argparse
import json
from pathlib import Path
import numpy as np
from reference import MODES, features, delta

DIM = {"qpos":36,"qvel":34,"ctrl":22,"qfrc_applied":34,"wrist_pose":7,"wrist_twist":6,"metrics":4}


def read(path):
    records={k:[] for k in DIM}
    links=[]
    offsets=[0]
    x=np.fromfile(path,dtype='<f8')
    index=0
    while index<len(x):
        for k,d in DIM.items():
            records[k].append(x[index:index+d])
            index+=d
        n=int(x[index])
        assert 0<=n<=128 and n==x[index]
        index+=1
        links.append(x[index:index+12*n].reshape(n,12))
        offsets.append(offsets[-1]+n)
        index+=12*n
    assert index==len(x) and np.isfinite(x).all()
    arrays={k:np.stack(items) for k,items in records.items()}
    arrays['contacts']=np.concatenate(links)
    arrays['offsets']=np.array(offsets)
    return arrays


def compare(scratch, target):
    out=json.loads((scratch/'native.json').read_text())
    geo=json.loads((Path(__file__).resolve().parents[2]/'docs/lab/sharpa/geometry.json').read_text())
    for key in MODES:
        root=scratch/key
        with np.load(root/'trajectory.npz') as v:
            expected={k:v[k] for k in (*DIM,'contacts','offsets','commands')}
        for src in sorted(root.glob('*.bin')):
            if src.name=='input.bin': continue
            arrays=read(src)
            # engine.mjs isolates the MuJoCo build, using the same frozen actions.
            # The gallery test records controls from the browser separately.
            inp=root/(src.stem+'.actions')
            if not inp.exists() and src.stem not in ['scalar','fused']:
                raise ValueError(f'Missing actions for {src}')
            arrays['commands']=np.fromfile(inp if inp.exists() else root/'input.bin','<f8').reshape(-1,28)
            detail=features(arrays,geo['cube'],geo['table'])
            errors=delta(arrays,expected)
            print(src.name,key,detail['passes'],detail['unsupported_ms'],errors)
            out[key][src.stem]=dict(source='browser' if inp.exists() else 'fixed actions',metrics=detail,max_delta=errors)
            assert np.array_equal(arrays['contacts'][:,:2],expected['contacts'][:,:2])
            assert errors['offsets']==0 and errors['commands']<1e-14
            assert errors['qpos']<1e-10 and errors['metrics']<1e-7
            assert errors['contacts']<1e-7 and max(errors.values())<1e-6
            for item in ['passes','unsupported_ms','first_contact','last_table','terminal']:
                assert detail[item]==out[key]['native'][item]
        assert 'scalar' in out[key]
    target.write_text(json.dumps(out,indent=2)+'\n')


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('work',type=Path)
    ap.add_argument('output',type=Path)
    args=ap.parse_args()
    compare(args.work,args.output)
