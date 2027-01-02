"""Re-evaluate the 10 supplied GPU plans under the original baseline_one mesh check.
Only time stamps, poses and base matching are inputs to the browser."""
from pathlib import Path
from hashlib import sha256
import gzip,json,sys,os
os.environ['MUJOCO_GL']='disable'
src,dest,audit=map(lambda s:Path(s).resolve(),sys.argv[1:4])
sys.path.insert(0,str(src/'bench'))
import numpy as np,mujoco as mj
import run
cell=json.loads((src/'bench/cuarms/cell.json').read_text())
base=np.array(cell['bases'])[:,:3]
start=np.array(cell['start'],dtype='<f8')
assert start.shape==(7,)
scores=[]
for record in map(json.loads,(src/'results/cuarms_baseline.jsonl').read_text().splitlines()):
    k=record['episode']
    f=np.load(src/'bench/cuarms/plans'/f'{k}.npz',allow_pickle=False)
    times=f['times']
    paths=f['paths']
    assert times.dtype==paths.dtype==np.float64
    trace=np.column_stack((times,paths.reshape(len(times),-1))).astype('<f8')
    # Column-major byte lanes compress repeated robot positions, with no quantization.
    raw=np.vstack((np.r_[np.zeros(57-len(start)),start],trace))
    lanes=np.ascontiguousarray(raw.view('u1').T)
    payload=gzip.compress(lanes.tobytes(),compresslevel=6,mtime=0)
    (dest/f'gpu{k}.bin').write_bytes(payload)
    rows=[]
    def capture(m,d):
        value=original(m,d)
        fr=sys._getframe(1)
        if fr.f_code is run.baseline_one.__code__:
            local=fr.f_locals
            worst=min([1.,*d.contact.dist])
            rows.append(np.r_[d.qpos,worst,np.sum(local['reached'])])
        return value
    original=mj.mj_collision
    mj.mj_collision=capture
    try:
        score=run.baseline_one(k)
    finally:
        mj.mj_collision=original
    assert score==record,(score,record)
    data=np.array(rows,dtype='<f8')
    (audit/f'gpu{k}.bin').write_bytes(data.tobytes())
    meta={'episode':k,'samples':len(data),'knots':len(trace),'sha':sha256(lanes.tobytes()).hexdigest(),
          'bytes':len(payload),'bases':base.tolist(),'native':score,'minAt':int(data[:,56].argmin()),
          'contactMS':int((data[:,56]<=0).sum())}
    scores.append(meta)
    print(k,len(payload),meta['contactMS'],score,flush=True)
(audit/'reference.json').write_text(json.dumps(scores,separators=(',',':')))
