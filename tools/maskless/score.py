"""Apply the pinned evaluator to the browser's actual output masks."""
from pathlib import Path
import argparse
import json
import zlib

from native import load, mean, sha
import numpy as np

HERE = Path(__file__).resolve().parent


def score(ref, key, result, native, metrics):
    w,h=native['dimensions']
    count=native['objects']
    n=480*270*(count+1)
    assert len(result['masks'])==len(result['rows'])==len(native['rows'])==59
    scores=[]
    for i,changes in enumerate(result['masks'],1):
        raw=zlib.decompress((ref/key/f'{i}.z').read_bytes())
        truth=np.frombuffer(raw,'u1',w*h,n*4+w*h).reshape(h,w)
        comparison=np.frombuffer(raw,'u1',w*h,n*4).reshape(h,w)
        assert sha(comparison)==native['rows'][i-1]['mask']
        # Each pair is the first pixel and label of a newly started run.
        starts=np.asarray([0,*changes[::2],w*h])
        labels=np.asarray([0,*changes[1::2]],dtype='u1')
        predicted=np.repeat(labels,np.diff(starts)).reshape(h,w)
        row=result['rows'][i-1]
        assert row['frame']==i and row['changed']==int(np.count_nonzero(comparison!=predicted))
        row['mask']=sha(predicted)
        if i<=58:
            pairs=[metrics.frame_scores(truth,predicted,j+1) for j in range(count)]
            scores.append(pairs)
    measured=mean(scores)
    assert result['stats']['outputs']==59 and result['stats']['values']==n*59
    assert result['stats']['pixels']==w*h*59
    assert result['stats']['different']==sum(row['changed'] for row in result['rows'])
    assert result['stats']['max']==max(row['max'] for row in result['rows'])
    return {'input':native['input'],'source':native['source'],'objects':count,
            'native':native['measurements'],'browser':measured,
            'comparison':result['stats'],'rows':result['rows']}


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('reference',type=Path)
    parser.add_argument('--native',type=Path,default=HERE/'native.json')
    parser.add_argument('--output',type=Path,default=HERE/'browser.json')
    args=parser.parse_args()
    native=json.loads(args.native.read_text())
    measured=json.loads((args.reference/'browser.json').read_text())
    metrics=load(args.source/'metrics.py')
    report={'revision':native['revision'],'puma':native['puma'],'chrome':measured['chrome'],
            'browser':measured['versions'],'native':native['versions'],'runs':{}}
    for key,values in native['runs'].items():
        r=score(args.reference,key,measured[key],values,metrics)
        print(key,r['browser'],r['comparison'],flush=True)
        report['runs'][key]=r
    args.output.write_text(json.dumps(report,allow_nan=False,separators=(',',':'))+'\n')
