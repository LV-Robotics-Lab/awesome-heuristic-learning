"""Check the two original native policies against identical browser observations.

browser.mjs streams one trial via stdin. No observations, video or control
sequences are saved in the viewer or the public comparison data.
"""
import json
import sys
from pathlib import Path
from unittest.mock import patch

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from prepare import check, Separate, TASKS


def main():
    root=Path(sys.argv[1]).resolve()
    check(root)
    import bench
    stream=sys.stdin.buffer
    header=json.loads(stream.readline())
    mode=header['mode']
    policy=bench.Copula if header['revision']=='richard-base' else bench.Policy
    with patch.object(np.random,'default_rng',Separate):
        (m,d,agent),_=bench.setup(policy,TASKS[header['task']],int(header['seed']),'JEPA',
                                  shift=5 if mode=='shift5' else 0)
    n=len(agent.g)
    a,b=m.nq,m.nq+m.nv
    c,width=b+3*n,b+12*n+m.nu
    rows=np.frombuffer(stream.read(header['ticks']*width*8),'<f8').reshape(-1,width)
    assert len(rows)==header['ticks'] and m.nu==14
    first=np.concatenate([d.qpos,d.qvel,d.xpos[19:19+n].ravel(),d.xmat[19:19+n].ravel()])
    initial=float(np.max(np.abs(first-rows[0,:-14])))
    exact=0
    maximum=0.
    events=[]
    for tick,row in enumerate(rows):
        command=agent.step(row[:a],row[a:b],row[b:c].reshape(-1,3),row[c:-14].reshape(-1,9))
        now=[agent.phase,int(agent.i)]
        if not events or events[-1][1:]!=now:
            events.append([tick,*now])
        error=float(np.max(np.abs(command-row[-14:])))
        assert np.isfinite(error)
        exact+=error==0.
        maximum=max(maximum,error)
    print(json.dumps(dict(commands=len(rows),exact=exact,maxAbs=maximum,startMaxAbs=initial,
                          changes=len(events),matchedChanges=events==header['events'])))


if __name__=='__main__':
    main()
