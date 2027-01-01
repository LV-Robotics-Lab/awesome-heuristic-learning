"""Verify the two failures on native RGB and localize the first empty selection.

This input-fixed diagnostic runs outside the simulator after the closed-loop
tests. The verbatim program receives each saved native frame only when it asks
for that camera at that step. No controls are injected.
"""
import argparse
import csv
import gzip
import json
from pathlib import Path
import sys
import warnings

import numpy as np

from looks import load_programs, sha


def measure(scope, work, key):
    local=json.loads((work/f'{key}.native.json').read_bytes())
    def decoded(name, dtype, dims):
        data=gzip.decompress((work/f'{key}.{name}.gz').read_bytes())
        assert sha(data)==local[name]
        return np.frombuffer(data,dtype=dtype).reshape(-1,*dims)
    rgb=decoded('images','u1',(240,320,3))
    commands=decoded('commands','<f8',(14,))
    timeline=local['cameras']
    records=[]
    count=0
    seen=0
    def returned(code, offset, result):
        frame=sys._getframe(1)
        assert frame.f_code is code
        caller=frame.f_back
        i=seen-1
        cam, at=timeline[i]
        m, channels=result[:2]
        bits=np.packbits(np.asarray([m,*channels]),axis=0,bitorder='little')[0]
        assert sha(bits)==local['masks'][i][-1]
        if caller.f_lineno!=215 or caller.f_locals['k']!=3:
            return
        assert cam in (1,2) and i>0 and timeline[i-1][0]==0
        yellow=frame.f_locals['c'][3]
        kept=caller.f_locals['ha']&channels[3]
        assert kept.sum()==local['masks'][i][-2]
        records.append(dict(layout=local['case']['layout'],surface=local['case']['surface'],
                            native_passed=int(local['ok']),frame=i+1,step=at,
                            camera=['head','left','right'][cam],
                            previous_head_A=local['masks'][i-1][-2],
                            yellow=int(yellow.sum()),foreground_yellow=int((m&yellow).sum()),
                            cleaned=int(channels[3].sum()),inside_crop=int(kept.sum())))
    monitor=sys.monitoring
    tool=monitor.PROFILER_ID
    target=scope['ea'].__code__
    monitor.use_tool_id(tool,'wrist counts')
    monitor.register_callback(tool,monitor.events.PY_RETURN,returned)
    monitor.set_local_events(tool,target,monitor.events.PY_RETURN)
    message=''
    try:
        program=scope['policy']()
        reply=None
        while count<=len(commands):
            res=program.send(reply)
            reply=None
            if type(res) is int:
                assert timeline[seen]==[res,count]
                reply=rgb[seen].copy()
                seen+=1
            else:
                assert np.array_equal(res,commands[count])
                count+=1
    except StopIteration:
        pass
    except (TypeError,IndexError,ValueError) as exc:
        message=repr(exc)
    finally:
        monitor.set_local_events(tool,target,0)
        monitor.register_callback(tool,monitor.events.PY_RETURN,None)
        monitor.free_tool_id(tool)
    assert message==local['err'] and seen==len(rgb) and count==len(commands)
    assert records
    return records


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('paired',type=Path)
    p.add_argument('out',type=Path)
    args=p.parse_args()
    scope=load_programs(args.source)['adapt']
    rows=[]
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',RuntimeWarning)
        for index in (299,570):
            for setting in ('all','other','table','stock'):
                rows.extend(measure(scope,args.paired,f'all-{index}-adapt-{setting}'))
    args.out.mkdir(exist_ok=True,parents=True)
    with (args.out/'look-yellow.csv').open('w') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


if __name__=='__main__':
    main()
