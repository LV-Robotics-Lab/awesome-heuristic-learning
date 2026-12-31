"""Separate open-loop numerical sensitivity from the two closed-loop tests.

Two native measurements of the demonstration. First rerun the full original
controller and measure object poses at each registration. Then integrate
the browser's actuator requests in native physics without a policy. This
offline check is not used by the gallery and yields no task credit.
"""
import argparse
import json
from pathlib import Path
import sys
import tempfile

import numpy as np


def measure(source,folder,native):
    sys.path.insert(0,str(source.resolve()))
    from sim import trials, reel, world
    from sim.scene import compile_model, mj
    ref=json.loads((native/'film.json').read_text())
    value=json.loads((folder/'film.json').read_text())
    parts,sigma,seed=reel.sequence('film')
    assert len(value['events'])==len(ref['events'])==15 and seed==29
    raw=np.memmap(folder/'film.raw',dtype=np.uint8,mode='r')
    assert raw.size==value['bytes']

    def read(key,n):
        start,size=value[key]
        return np.frombuffer(raw,offset=start,dtype='<f8',count=size).reshape(-1,n)

    commands=read('history',20)
    frames=read('frames',value['nq'])
    original=trials.Recorder
    snapshots=[]

    class Observer(original):
        def start_attempt(self,pixels,info):
            super().start_attempt(pixels,info)
            b=self.m.body(self.events[-1]['name']).id
            snapshots.append((self.d.xpos[b].copy(),self.d.xmat[b].copy()))

    trials.Recorder=Observer
    try:
        with tempfile.TemporaryDirectory() as tmp:
            _,row=trials.execute(('sim.one','film',Path(tmp),False))
    finally:
        trials.Recorder=original
    assert 'error' not in row,row.get('error')
    assert json.loads(json.dumps(row['events'],default=lambda x:x.tolist()))==ref['events']
    assert row['objects']==ref['objects']
    m,d=compile_model(parts)
    records=[]
    entries={}
    scans=[v for v in value['packet'] if not v['detail']]
    for i,(left,right,(p,R)) in enumerate(zip(row['events'],value['events'],snapshots,strict=True)):
        assert left['name']==right['name']
        packet=scans[i]
        assert packet['step']==round(right['start']*1000)
        d.qpos[:]=packet['pose']
        mj.mj_kinematics(m,d)
        name=left['name']
        b=m.body(name).id
        q=d.xpos[b]
        T=d.xmat[b]
        delta=(q-p)*1000
        grip=1000*(np.asarray(right['xy'])-np.asarray(left['xy']))
        angle=np.arccos(np.clip((R@T-1)*.5,-1,1))
        rec=dict(attempt=i+1,object=name,native_scan_ms=round(left['start']*1000),chrome_scan_ms=packet['step'],
            object_delta_xyz_mm=delta.tolist(),object_delta_deg=float(np.rad2deg(angle)),
            grip_delta_xy_mm=grip.tolist(),grip_delta_mm=float(np.linalg.norm(grip)),
            relative_xy_delta_mm=float(np.linalg.norm(grip-delta[:2])))
        entries[packet['step']-1]=(rec,b,q.copy(),T.copy())
        records.append(rec)

    # World.advance includes all the source launch wrenches. No policy is
    # queried in this section. Compare qpos for the nine actuated joints and
    # the current translation of every free part at the recorded instants.
    with tempfile.TemporaryDirectory() as tmp:
        simulator=world.World(parts,tmp,noise=sigma,seed=seed,commands=False,log=False)
        m,d=simulator.m,simulator.d
        pins=[m.jnt_qposadr[m.body_jntadr[m.body(p.name).id]] for p in parts]
        assert len(set(pins))==len(parts)
        idx=np.asarray(pins)[:,None]+np.arange(3)
        table=[]
        first_large=None
        assert np.array_equal(d.qpos,frames[0])
        arm=jaw=0.
        try:
            for n,r in enumerate(commands,1):
                simulator.advance(r[:9])
                if n in entries:
                    rec,b,q,T=entries[n]
                    pin=m.jnt_qposadr[m.body_jntadr[b]]
                    delta=d.qpos[pin:pin+3]-q
                    rec['same_commands_center_delta_mm']=float(np.linalg.norm(delta)*1000)
                if n%20:
                    continue
                aim=frames[n//20]
                a=np.abs(d.qpos[:9]-aim[:9])
                arm=max(arm,float(a[:7].max()))
                jaw=max(jaw,float(a[7:].max()))
                diffs=1000*np.linalg.norm(d.qpos[idx]-aim[idx],axis=1)
                worst=int(diffs.argmax())
                if first_large is None and diffs[worst]>.1:
                    first_large=dict(step=n,object=parts[worst].name,error_mm=float(diffs[worst]))
                table.append(diffs)
        finally:
            simulator.cam.close()
        assert len(table)+1==len(frames)
        assert not any(w.number for w in d.warning)
        per_item=np.max(table,axis=0)
        report=dict(closed_loop=records,same_commands=dict(steps=len(commands),poses_50Hz=len(frames),
          first_over_0_1mm=first_large,max_arm_rad=arm,max_finger_m=jaw,
          maximum_translation_mm={p.name:float(v) for p,v in zip(parts,per_item)}))
    (folder/'dynamics.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    print(records[6],records[12],report['same_commands'])


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('measurements',type=Path)
    cli.add_argument('native',type=Path)
    a=cli.parse_args()
    measure(a.source,a.measurements,a.native)
