"""Independent checks of Chrome observations, actuator commands and verdicts.

The read-only probe takes browser inputs into the original native controller.
It does not replay actions into the live task or provide it with expected data.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import ModuleType

import numpy as np
from pack import POLICY


def check(folder, tag, source):
    from sim import audit, cases, one, panel, reel, world, policy as legacy
    from sim.scene import BIN, HOME, RIM, STEP, compile_model, mj

    value=json.loads((folder/(tag+'.json')).read_text())
    raw=np.memmap(folder/(tag+'.raw'),dtype=np.uint8,mode='r')
    assert raw.size==value['bytes']

    def read(spec, dtype='<f8'):
        pos,size=spec
        return np.frombuffer(raw,offset=pos,count=size,dtype=dtype)

    controls=read(value['history']).reshape(-1,20)
    frames=read(value['frames']).reshape(-1,value['nq'])
    packet=value['packet']
    votes=value['votes']
    key=value['key']
    parts,noise,seed=((*cases.sample(42,key),42) if key in ('test','dev') else
                      reel.sequence(key) if key=='film' else panel.scene(key))
    original=(source/'sim/one.py').read_bytes()
    assert sha256(original).hexdigest()==POLICY
    policy=legacy if value['rule']==0 else one
    if value['rule']==2:
        policy=ModuleType('count_control')
        control=original.replace(b's=lambda n,r:min(r*r/~n)',b's=lambda n,r:min(n)')
        exec(compile(control,'count.py','exec'),policy.__dict__)

    # Re-run compact Python with the observed 960 x 540 doubles, poses and
    # post-step joint readings. Never feed it the browser's target commands.
    class Observation:
        step=scan=vote=closed=0
        max_command=np.zeros(9)
        max_grip=0.
        phases=[]
        reports=[]
        checks=[]

        def sense(self,which='wrist',detail=False):
            item=packet[self.scan]
            self.scan+=1
            assert self.step==item['step'] and which=='wrist' and detail==item['detail']
            depth=read(item['depth']).reshape(540,960)
            return depth,None,value['focal'],np.asarray(item['pos']),np.asarray(item['rot']).reshape(3,3)

        def tick(self,target,steps=1):
            rows=controls[self.step:self.step+steps]
            assert len(rows)==steps
            err=np.max(np.abs(rows[:,:9]-target),axis=0)
            self.max_command=np.maximum(self.max_command,err)
            self.step+=steps
            return rows[-1,9:18].copy()

        def phase(self,name):
            self.phases.append([self.step,name])

        def begin(self,pixels,info):
            entry=votes[self.vote]
            assert self.step==entry['step']
            assert np.array_equal(pixels,read(entry['pixels'],'<u4'))
            meta=entry['info']
            assert info['rule']==meta['rule'] and info.get('index')==meta.get('index')
            for field in ('xy','axis','opening','tip'):
                self.max_grip=max(self.max_grip,float(np.max(np.abs(info[field]-np.asarray(meta[field])))))
            self.reports.append({})
            self.vote+=1

        def finish(self):
            assert round(value['events'][self.closed]['end']/STEP)==self.step
            self.closed+=1

        def report(self,**kw):
            self.reports[-1].update(kw)
            if value['rule'] and 'mismatch_mm' in kw:
                sample=sys._getframe(1).f_locals
                error=sample['B']
                assert np.quantile(error,.55)==sample['V']
                self.checks.append(dict(at=self.step,near=len(sample['b']),visible=int(sample['I'].sum()),
                  retained=len(error),above=int((error>.006).sum()),p55_mm=float(sample['V'])*1000))

    o=Observation()
    port=world.Port(HOME.copy(),np.r_[BIN,RIM],STEP,world.calibrated_arm(),
                    o.tick,o.sense,o.phase,o.begin,o.finish,o.report,lambda:o.step*STEP)
    policy.clear(port,min(24,2*len(parts)+2),'wrist')
    assert o.step==value['stop'] and o.scan==len(packet)
    assert o.vote==len(votes)==o.closed==len(value['events'])
    assert o.phases==value['phases']
    for native,browser in zip(o.reports,value['events']):
        for k,v in native.items():
            if isinstance(v,str):
                assert browser[k]==v
            else:
                assert abs(browser[k]-v)<1e-8

    # Reconstruct each 20 ms recording from the browser's qpos in an
    # independent native model. Use source sim/audit.py on those measurements.
    model,d=compile_model(parts)
    assert frames.shape==(len(value['marks']),model.nq)
    names=[p.name for p in parts]
    bodies=[model.body(i).name for i in range(1,14)]
    bodies.extend(n for n in names if mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY,n)>=0)
    bodies.extend(model.body(i).name for i in range(1,model.nbody)
                  if model.body_rootid[i]!=i and model.body(model.body_rootid[i]).name in names)
    ids=np.asarray([model.body(b).id for b in bodies])
    cloth={}
    for i in range(model.nflex):
        name=mj.mj_id2name(model,mj.mjtObj.mjOBJ_FLEX,i)
        a=model.flex_vertadr[i]
        cloth[name]=[a,a+model.flex_vertnum[i]]
    meta=dict(dt=STEP,seconds=len(controls)*STEP,marks=value['marks'],parts=[vars(p) for p in parts],
              bodies=bodies,cloth=cloth,events=value['events'])
    z=dict(normal=controls[:,18:20].astype(np.float32),
           pos=np.empty((len(frames),len(ids),3)),
           quat=np.empty((len(frames),len(ids),4)),
           flex=np.empty((len(frames),model.nflexvert,3)))
    for i,q in enumerate(frames):
        d.qpos[:]=q
        mj.mj_kinematics(model,d)
        mj.mj_flex(model,d)
        z['pos'][i]=d.xpos[ids]
        z['quat'][i]=d.xquat[ids]
        z['flex'][i]=d.flexvert_xpos
    native=audit.analyze(model,meta,z)
    browser=value['stats']
    for k in ('first','total','inside','carried','replans','closures','sweeps','all_samples','two_pad_samples'):
        assert native[k]==browser[k],(tag,k,native[k],browser[k])
    assert len(native['attempts'])==len(browser['attempts'])
    for a,b in zip(native['attempts'],browser['attempts']):
        assert a['lift_mm']==b['lift_mm'] and a['release_xyz_mm']==b['release_xyz_mm']
        assert abs(a['closure']-b['closure'])<1e-8 and a['release']==b.get('release')
        for k in ('name','rule','success','supported','over_opening','bilateral_samples','carry_samples','max_gap_ms'):
            assert a[k]==b[k],(tag,k,a[k],b[k])
    errors=[]
    for b in browser['objects']:
        a=native['objects'][b['name']]
        assert a['attempts']==b['tries']
        for k in ('first','delivered','inside','sweeps'):
            assert a[k]==b[k],(tag,k,a[k],b[k])
        for k in ('clearance_mm','drift_mm'):
            errors.append(abs(a[k]-b[k]))
    result=dict(scene=key,rule=value['rule'],samples=len(controls),camera_packets=o.scan,
                control_steps=o.step,phases=len(o.phases),pixel_votes=o.vote,inspections=o.checks,
                max_arm_error_rad=float(np.max(o.max_command[:7])),
                max_finger_error_m=float(np.max(o.max_command[7:])),
                max_grip_component_error=o.max_grip,
                max_audit_geometry_error_mm=max(errors),audit_steps=len(frames),
                first=native['first'],inside=native['inside'],closures=native['closures'],
                two_pad_samples=native['two_pad_samples'],carry_samples=native['all_samples'])
    assert np.max(o.max_command)<1e-7 and o.max_grip<1e-8 and max(errors)<.001, result
    return result


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('measurements',type=Path)
    cli.add_argument('keys',nargs='+')
    args=cli.parse_args()
    sys.path.insert(0,str(args.source.resolve()))
    for tag in args.keys:
        row=check(args.measurements,tag,args.source)
        print(tag,row,flush=True)
        (args.measurements/(tag+'.check.json')).write_text(json.dumps(row,indent=2)+'\n')
