"""Passive, test-only observer shared by native and Chrome passes."""
import hashlib
import json
import sys
import numpy as np


class Observer:
    def __init__(self, episode):
        self.e=episode
        self.h={k: hashlib.sha256() for k in ['rgb','width','goal','run','control','state']}
        self.n={k:0 for k in self.h}
        self.first=None
        self.arms=[]
        self.openings=[]
        self.initial=episode.data.qpos.tolist()
        self.goals=[]
        self.runs=[]
        self.kicks=[]
        h=episode.handle
        self.code={h.see.__code__:'rgb',h.width.__code__:'width',h.L.__code__:'goal',
                   h.run.__code__:'run',episode.controller.write_controls.__code__:'control',
                   episode.world.kick.__code__:'kick'}
        mon=sys.monitoring
        self.tool=mon.COVERAGE_ID
        mon.use_tool_id(self.tool,'Verification')
        mon.register_callback(self.tool,mon.events.PY_START,self.start)
        mon.register_callback(self.tool,mon.events.PY_RETURN,self.finish)
        for c,k in self.code.items():
            mon.set_local_events(self.tool,c,mon.events.PY_START if k=='run' else mon.events.PY_RETURN)

    def add(self,kind,value):
        self.h[kind].update(value)
        self.n[kind]+=1

    def start(self,c,off):
        t=float(sys._getframe(1).f_locals['t'])
        self.add('run',np.float64(t).tobytes())
        self.runs.append(t)

    def finish(self,c,off,value):
        k=self.code[c]
        if k=='rgb':
            assert value.dtype==np.uint8 and value.shape==(480,640,3)
            self.add(k,value.tobytes())
            if self.first is None:
                # Diagnostics after the sensor call, never substituted for I.
                a=value.astype(int)
                r,g,b=np.rollaxis(a,2)
                valid=7*a.max(2)>8*a.min(2)+64
                valid[:70]=valid[400:]=False
                warm=valid&(r>=g)&(r>b)
                split=12*g>7*r+5*b
                counts=[int(v.sum()) for v in (valid&(b>r)&(b>g),valid&(g>r)&(g>=b),warm&~split,warm&split)]
                self.first=dict(mask=counts,mean=value.mean((0,1)).tolist(),sha=hashlib.sha256(value.tobytes()).hexdigest())
        elif k=='control':
            self.add(k,self.e.data.ctrl.tobytes())
            self.add('state',self.e.data.qpos.tobytes()+self.e.data.qvel.tobytes())
        else:
            loc=sys._getframe(1).f_locals
            if k=='width':
                arm=loc['arm']
                self.add(k,arm.encode()+np.float64(value).tobytes())
                self.openings.append([arm,float(value)])
            elif k=='goal':
                arm=loc['arm']
                g=self.e.controller.goal[arm]
                flat=np.concatenate([g.position,g.rotation.flatten(),[g.width]])
                self.add(k,arm.encode()+flat.tobytes())
                self.arms.append(arm)
                self.goals.append(flat.tolist())
            elif k=='kick':
                self.kicks.append([loc['name'],round(self.e.clock(),6),*loc['linear'],loc['spin']])

    def report(self):
        mon=sys.monitoring
        for c in self.code:
            mon.set_local_events(self.tool,c,0)
        for ev in (mon.events.PY_START,mon.events.PY_RETURN):
            mon.register_callback(self.tool,ev,None)
        mon.free_tool_id(self.tool)
        return dict(counts=self.n,hashes={k:h.hexdigest() for k,h in self.h.items()},
                    initial=self.initial,final=self.e.data.qpos.tolist(),first=self.first,
                    arms=''.join(self.arms),goals=self.goals,widths=self.openings,
                    durations=self.runs,kicks=self.kicks)


def native():
    import argparse
    from pathlib import Path
    import time
    from inputs import check
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('examples',nargs='+',help='task/seed')
    args=parser.parse_args()
    root=args.source.resolve()
    check(root)
    sys.path.insert(0,str(root))
    import policy
    from arena.episode import Episode
    args.out.mkdir(exist_ok=True,parents=True)
    for case in args.examples:
        task,seed=case.split('/')
        assert 500<=int(seed)<1000 and str(int(seed))==seed
        t=time.monotonic()
        episode=Episode(task,'test',int(seed))
        observer=Observer(episode)
        result=episode.run(policy.play).as_dict()
        row=dict(result=result,record=observer.report())
        print(case,result['success'],round(result['seconds'],2),row['record']['counts'],round(time.monotonic()-t,1),flush=True)
        (args.out/f'{task}-{seed}.native.json').write_text(json.dumps(row,allow_nan=False,separators=(',',':'))+'\n')


if __name__=='__main__':
    native()
