"""Compare live native and browser results. Isolate differences using identical RGB."""
import argparse
import gzip
import json
import math
from pathlib import Path

from native import CASES, INITIAL, LAB, POLICIES, load, sha, np


def replay(revision,images):
    file='solution.py' if revision=='v2' else 'v1.py'
    policy=load('original',LAB/file,POLICIES[file])
    ctrl=policy.Policy()
    ctrl.previous=np.array(INITIAL)
    source=iter(images)
    readings=[]
    rows=[]
    for i in range(370):
        frame=None
        if ctrl.need():
            frame=next(source)
            readings.append(i)
        rows.append(ctrl.command(frame))
    assert readings==[51,207 if revision=='v2' else 201] and next(source,None) is None
    return np.stack(rows)


def compare(directory):
    a=json.loads((directory/'native.json').read_text())
    b=json.loads((directory/'browser.json').read_text())
    run_by_key={(r['revision'],r['seed']):r for r in b['runs']}
    expected={(v,mode,i) for v in ['v1','v2'] for mode,rows in CASES.items() for i in rows}
    assert len(a['runs'])==len(b['runs'])==len(expected)==len(run_by_key)
    records=[]
    for native in a['runs']:
        rev,seed=native['revision'],native['seed']
        expected.remove((rev,native['task'],native['index']))
        other=run_by_key[rev,seed]
        assert all(native[k]==other[k] for k in ['revision','task','index','seed','reads'])
        truth,actual=native['native'],other['result']
        assert all(truth[k]==actual[k] for k in [
            'ok','target','push_s','clips','frames','released','safe','stable','contacts'])
        assert actual['frames']==2
        key=f'{rev}-{seed}'
        data=np.load(directory/(key+'.npz'))
        def blob(tag,dtype,shape):
            raw=gzip.decompress((directory/f'{key}-{tag}.gz').read_bytes())
            return np.frombuffer(raw,dtype=dtype).reshape(shape)
        rows=blob('commands','<f8',(370,5,16))
        rgb=[blob(i,'u1',(840,1280,3)) for i in range(2)]
        assert np.isfinite(rows).all()
        native_rgb=data['images']
        assert [sha(image.tobytes()) for image in native_rgb]==native['images']
        assert np.array_equal(replay(rev,native_rgb),data['commands'])
        same=float(np.abs(rows-replay(rev,rgb)).max())
        assert same<=1e-10,('Same image policy mismatch',key,same)
        delta=np.abs(data['commands']-rows)
        xyz=np.abs(data['poses']-np.asarray(other['poses']))
        assert np.array_equal(xyz[:,3],np.zeros(4))
        assert (xyz[:,2]<=math.pi).all()
        radians=delta[:,:,[0,1,2,3,4,5,8,9,10,11,12,13]]
        fingers=delta[:,:,[6,7,14,15]]
        images=[]
        for i,(f,g) in enumerate(zip(native_rgb,rgb,strict=True)):
            diff=np.abs(f.astype(np.int16)-g)
            images.append({'cycle':native['reads'][i],'native_sha256':native['images'][i],
                           'browser_sha256':sha(g.tobytes()),'identical_pixels':int(np.sum((diff==0).all(2))),
                           'mean_absolute_channel_error':round(float(diff.mean()),6)})
        metrics={'same_rgb_max_abs':same,'max_joint_rad':float(radians.max()),
                 'rms_joint_rad':float(np.sqrt(np.mean(radians**2))),
                 'max_finger_mm':float(fingers.max())*1000,
                 'max_grasp_mm':float(np.linalg.norm(xyz[:,:2],axis=1).max()),
                 'max_yaw_deg':math.degrees(float(xyz[:,2].max()))}
        records.append({**{k:other[k] for k in ('revision','task','index','seed')},
                        'native':{k:v for k,v in truth.items() if k not in ('mode','seed')},
                        'browser':actual,'images':images,'metrics':metrics})
        print(key,actual['ok'],actual['xy_mm'],metrics['max_joint_rad'],same)
    assert not expected
    summary={k:max(record['metrics'][k] for record in records) for k in metrics}
    summary.pop('rms_joint_rad')
    summary['identical_pixels']=sum(img['identical_pixels'] for row in records for img in row['images'])
    summary['total_pixels']=len(records)*2*1280*840
    summary['native_passes']=sum(row['native']['ok'] for row in records)
    summary['browser_passes']=sum(row['browser']['ok'] for row in records)
    summary['episodes']=len(records)
    summary['control_values']=len(records)*370*5*16
    summary['counts_per_episode']={'need':370,'images':2,'polyfit':8,'pose':4,'segment':36,
                                   'joints':600,'command':370,'mj_step':1850,'judge_samples':370}
    print(json.dumps(summary,indent=2))
    return {'policy':'zirui/evocode@40d7a94ca043237208373d194be26032eb807c36',
            'environment':'ziangit/5kb-robot@399c40902f9535fe8506730e3f0efdbcb32bf3bb',
            'policies':POLICIES,'native':{k:a[k] for k in ['mujoco','python','numpy']},
            'browser':{'mujoco':a['mujoco'],'chrome':b['chrome'],'renderer':'SwiftShader',**b['runs'][0]['versions']},
            'blocked_setup':a['blocked'],'summary':summary,'runs':records}


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    args.output.write_text(json.dumps(compare(args.directory),indent=2,allow_nan=False)+'\n')
