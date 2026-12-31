"""Isolate the change in ONE decision when only the depth renderer changes.

For each desk registration start the native controller on the observed
browser prefix. Substitute the native raster of exactly the same pose for
that scan only. Never step the robot or claim a success for an edited scan.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys
import tempfile

import numpy as np
from pack import POLICY


def check(source,folder):
    sys.path.insert(0,str(source.resolve()))
    from sim import one, reel, world
    from sim.scene import BIN, HOME, RIM, STEP, mj
    assert sha256((source/'sim/one.py').read_bytes()).hexdigest()==POLICY
    value=json.loads((folder/'film.json').read_text())
    parts,sigma,seed=reel.sequence('film')
    assert seed==29 and value['rule']==13
    raw=np.memmap(folder/'film.raw',dtype=np.uint8,mode='r')
    assert raw.size==value['bytes']

    def read(spec,kind='<f8'):
        offset,n=spec
        return np.frombuffer(raw,offset=offset,dtype=kind,count=n)

    commands=read(value['history']).reshape(-1,20)
    packet=value['packet']
    votes=value['votes']
    scans=[p for p in packet if not p['detail']]
    assert [p['step'] for p in scans[:len(votes)]]==[v['step'] for v in votes]

    class Decision(Exception):
        pass

    def test_one(index,replacement):
        stop=votes[index]['step']

        class Port:
            step=shot=vote=0
            choice=None
            changed=False

            def sense(self,which='wrist',detail=False):
                if self.changed:
                    raise Decision()
                item=packet[self.shot]
                self.shot+=1
                assert self.step==item['step'] and detail==item['detail'] and which=='wrist'
                z=read(item['depth']).reshape(540,960)
                if self.step==stop:
                    assert self.vote==index and not detail
                    z=replacement
                    self.changed=True
                return z,None,value['focal'],np.array(item['pos']),np.array(item['rot']).reshape(3,3)

            def tick(self,target,steps=1):
                if self.changed:
                    raise Decision()
                sample=commands[self.step:self.step+steps]
                assert np.max(np.abs(sample[:,:9]-target))<1e-11
                self.step+=steps
                return sample[-1,9:18].copy()

            def begin(self,pixels,info):
                if self.changed:
                    self.choice=(pixels,info)
                    raise Decision()
                old=votes[self.vote]
                assert self.step==old['step']
                assert np.array_equal(pixels,read(old['pixels'],'<u4'))
                self.vote+=1

        p=Port()
        api=world.Port(HOME.copy(),np.r_[BIN,RIM],STEP,world.calibrated_arm(),
            p.tick,p.sense,lambda name:None,p.begin,lambda:None,lambda **info:None,lambda:p.step*STEP)
        try:
            one.clear(api,min(24,2*len(parts)+2),'wrist')
        except Decision:
            pass
        assert p.changed and p.step==stop
        return p.choice

    report=[]
    rng=np.random.default_rng(seed)
    with tempfile.TemporaryDirectory() as tmp:
        observer=world.World(parts,tmp,noise=sigma,seed=seed,commands=False,log=False)
        m,d=observer.m,observer.d
        try:
            for i,(item,vote) in enumerate(zip(scans,votes)):
                # The current camera transforms in mj_step precede the final
                # qpos integration. Use that pre-integration state exactly.
                d.qpos[:]=item['pose']
                mj.mj_forward(m,d)
                depth,mask,f,xyz,R=observer.sense('wrist')
                assert abs(f-value['focal'])<1e-10
                pose_err=max(np.max(np.abs(xyz-item['pos'])),np.max(np.abs(R.ravel()-item['rot'])))
                assert pose_err<1e-11,pose_err
                order=1+rng.permutation(len(parts))
                assert np.array_equal(order,vote['info']['audit_order'])
                web=read(item['depth']).reshape(540,960)
                clean=read(item['sensor'],'<f4').reshape(540,960)
                noise=rng.normal(0,sigma,web.shape)
                assert np.array_equal(clean+noise,web),'Unexpected camera noise stream'
                # The original native Port uses this same deterministic noise.
                assert observer.rng.bit_generator.state==rng.bit_generator.state
                diff=np.abs(web-depth)*1000
                object_pixels=diff[mask!=0]
                selected=diff.ravel()[read(vote['pixels'],'<u4')]
                info=vote['info']
                row=dict(attempt=i+1,step=item['step'],object=value['events'][i]['name'],
                         camera_pose_max_abs=float(pose_err),native_object_pixels=len(object_pixels),
                         median_mm=float(np.median(object_pixels)),p99_mm=float(np.quantile(object_pixels,.99)),
                         over_0_3mm=int((object_pixels>.3).sum()),max_mm=float(object_pixels.max()),
                         selected_pixels=len(selected),selected_max_mm=float(selected.max()),
                         selected_over_0_3mm=int((selected>.3).sum()),original_rank=info['index']+1,
                         original_xy_mm=(1000*np.array(info['xy'])).tolist(),changed_object=None,
                         changed_rank=None,changed_xy_mm=None,grip_separation_mm=None)
                alternative=test_one(i,depth)
                if alternative:
                    pix,choice=alternative
                    hist=np.bincount(mask.ravel()[pix])
                    hist[0]=0
                    changed=observer.names_by_mask.get(int(hist.argmax()))
                    row.update(changed_object=changed,changed_rank=choice.get('index',-1)+1,
                               changed_xy_mm=(1000*choice['xy']).tolist(),
                               grip_separation_mm=float(1000*np.linalg.norm(choice['xy']-info['xy'])))
                print(i+1,row['object'],row['original_rank'],row['changed_object'],row['changed_rank'],
                      row['grip_separation_mm'],flush=True)
                report.append(row)
        finally:
            observer.cam.close()
    assert len(report)==len(votes)==15
    (folder/'optics.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('measurements',type=Path)
    a=cli.parse_args()
    check(a.source,a.measurements)
