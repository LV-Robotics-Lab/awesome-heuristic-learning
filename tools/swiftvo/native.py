"""Compare observed and plain Python on identical, lossless RGB inputs.

Use the JS runner for cross-platform checks. Detailed events stay in the
in-memory pipe and are never part of a released result.
"""
import sys
import json
import hashlib
from pathlib import Path
import numpy as np
from PIL import Image

LAB=Path(__file__).resolve().parents[2]/'docs/lab/swiftvo'
sys.path.insert(0,str(LAB))
from observe import compute,install


def run(path):
    src=Path(path).read_bytes()
    versions=json.loads(install(src.decode()))
    mod={}
    exec(compile(src,'swiftvo.py','exec'),mod)
    agent=mod['Agent']()
    images=[]
    plain=[]
    for frame in json.loads((LAB/'vbr/frames.json').read_text())['frames']:
        arr=np.asarray(Image.open(LAB/'vbr'/frame['file']))
        assert arr.shape==(288,512,3) and arr.dtype==np.uint8
        assert hashlib.sha256(arr.tobytes()).hexdigest()==frame['rgbSha']
        images.append(arr)
        plain.append(agent.step(arr.copy()).tolist())
    rows=[]
    for target in [-1,*range(len(images))]:
        events=[]
        def save(event):
            if event['kind']=='pose':
                assert event['matrix']==np.ravel(plain[event['frame']]).tolist()
            events.append(event)
            return True
        compute(images,target,save)
        assert events[-1]['last'] and events[-1]['frame']==(target if target>=0 else len(images)-1)
        rows.append(events)
    return dict(native=versions,frames=len(images),events=rows)

if __name__=='__main__':
    result=run(sys.argv[1])
    if '--pipe' in sys.argv:
        print(json.dumps(result,allow_nan=False,separators=(',',':')))
    else:
        print(result['native'],result['frames'],'exact plain / observed poses')
        print('Overview stops',len(result['events'][0]))
        print('Individual stops',sum(map(len,result['events'][1:])))
