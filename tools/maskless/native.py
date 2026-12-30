"""Measure untouched native Python and create private mask and posterior references."""
from pathlib import Path
import argparse
import importlib.util
import json
import os
import sys
import zlib

for key in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','NUMEXPR_NUM_THREADS','VECLIB_MAXIMUM_THREADS','BLIS_NUM_THREADS'):
    os.environ[key]='1'

import numpy as np
import scipy
import PIL
from pack import LAB,SHAS,TRACK,PUMA,sha,annotation,load_camera


def load(path):
    expected=SHAS.get(path.name,'ef1d6ce90301d37ef064330d8a0c80646b699248dc82e23f2d24753c021d8667')
    assert sha(path.read_bytes())==expected,path.name
    spec=importlib.util.spec_from_file_location('maskless_'+path.stem,path)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def mean(scores):
    # Average the interior frames within each object, then average objects.
    values=np.asarray(scores,dtype=np.float64)
    assert len(values)==58 and values.ndim==3 and values.shape[-1]==2
    j,f=values.mean(axis=0).mean(axis=0)
    return {'J':float(j),'F':float(f),'JF':float((j+f)*.5)}


def reference(folder,clip,variant,info,source,out,metrics):
    seed=annotation(folder,clip,0)
    assert sha(seed)==info['seedHash']
    root=out/(clip+'-'+variant)
    root.mkdir(exist_ok=True,parents=True)
    def frames():
        for i,row in enumerate(info['frames']):
            rgb=load_camera(folder,clip,i)
            assert sha(rgb)==row[2],(clip,i)
            yield rgb[:,:,::-1].copy()
    tracker=load(source/(variant+'.py')).track(frames(),seed)
    scores=[]
    records=[]
    for i,mask in enumerate(tracker,1):
        # The suspended generator holds its own posterior. No instrumentation
        # or tracing is applied to this native execution.
        field=tracker.gi_frame.f_locals['m']
        assert field.shape==(info['objects']+1,270,480) and field.dtype==np.float32
        assert mask.shape==seed.shape and mask.dtype==np.uint8
        truth=annotation(folder,clip,i)
        assert mask.shape==truth.shape
        raw=field.astype('<f4',copy=False).tobytes()+mask.tobytes()+truth.tobytes()
        (root/f'{i}.z').write_bytes(zlib.compress(raw,1))
        record={'frame':i,'mask':sha(mask),'area':np.bincount(mask.ravel(),minlength=info['objects']+1)[1:].tolist()}
        if 1<=i<=58:
            pairs=[metrics.frame_scores(truth,mask,j+1) for j in range(info['objects'])]
            scores.append(pairs)
            record['regionsAndContours']=np.asarray(pairs).tolist()
        records.append(record)
    assert len(records)==59
    result={'source':SHAS[variant+'.py'],'input':info['sha256'],'objects':info['objects'],
            'dimensions':[info['width'],info['height']],'measurements':mean(scores),'rows':records}
    print(clip,variant,result['measurements'],'first/last area',records[0]['area'],records[-1]['area'],flush=True)
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('xmem',type=Path)
    parser.add_argument('rink',type=Path)
    parser.add_argument('reference',type=Path)
    parser.add_argument('--output',type=Path,default=Path(__file__).resolve().with_name('native.json'))
    args=parser.parse_args()
    info=json.loads((LAB/'inputs.json').read_text())
    report={'revision':TRACK,'puma':PUMA,'versions':{'python':sys.version.split()[0],
        'numpy':np.__version__,'scipy':scipy.__version__,'pillow':PIL.__version__},'runs':{}}
    metrics=load(args.source/'metrics.py')
    for clip,folder in [('rink',args.rink),('chair',args.xmem/'example_videos/chair')]:
        for variant in ['kernel','refine']:
            report['runs'][clip+'-'+variant]=reference(folder,clip,variant,info[clip],args.source,args.reference,metrics)
    args.output.write_text(json.dumps(report,allow_nan=False,separators=(',',':'))+'\n')
