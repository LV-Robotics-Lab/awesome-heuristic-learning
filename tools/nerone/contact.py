"""Measure the published nut launch until the first cancellation.

Use a passive observer after each original World.advance in a separate run.
Collision times index the END of the 1 ms step that produced the force.
The eraser position is its free joint's current translation.
"""
import argparse
import json
from pathlib import Path
import sys
import tempfile

import numpy as np


def run(source,out):
    sys.path.insert(0,str(source.resolve()))
    from sim import trials
    from sim.trials import mj
    original=trials.Recorder
    result=dict(applied=0,first=None,last=None,touch=0,peak_N=0.0)
    force=np.zeros(6)

    class Meter(original):
        def advance(self,ctrl):
            super().advance(ctrl)
            if self.events and 'cancel' in self.events[0]:
                return
            d,m=self.d,self.m
            [(nut,start,length,pulse)]=self.waiting
            if self.n<start:
                return
            eraser=m.body('Eraser').id
            pin=m.jnt_qposadr[m.body_jntadr[eraser]]
            if self.n==start:
                self.xy=d.qpos[pin:pin+2].copy()
                result.update(start_ms=start,duration_ms=length,wrench=pulse.tolist())
                return
            applied=d.xfrc_applied[nut]
            if self.n<=start+length:
                assert np.array_equal(applied,pulse)
                result['applied']+=1
            else:
                assert not applied.any()
            total=0.
            for i,c in enumerate(d.contact):
                if set(m.geom_bodyid[c.geom])!={nut,eraser}:
                    continue
                mj.mj_contactForce(m,d,i,force)
                total+=max(0.,force[0])
            if total>0:
                result['first']=result['first'] or self.n
                result['last']=self.n
                result['touch']+=1
                result['peak_N']=max(total,result['peak_N'])
            result['at']=self.n
            result['shift_mm']=float(np.linalg.norm(d.qpos[pin:pin+2]-self.xy)*1000)

    trials.Recorder=Meter
    try:
        with tempfile.TemporaryDirectory() as tmp:
            _,row=trials.execute(('sim.one','impact',Path(tmp),False))
    finally:
        trials.Recorder=original
    assert 'error' not in row,row.get('error')
    ref=json.loads((out/'impact.json').read_text())
    assert json.loads(json.dumps(row['events'],default=lambda x:x.tolist()))==ref['events']
    assert result['first']<result['at']==round(ref['events'][0]['rescan']*1000)
    assert result['applied']==result['duration_ms']==24
    (out/'collision.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print(result)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('native',type=Path)
    a=cli.parse_args()
    run(a.source,a.native)
