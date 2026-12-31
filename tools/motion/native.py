"""Run the author's two-arm task and outcome checks from the source checkouts."""
from pathlib import Path
import argparse
import json
import platform
import time
import numpy as np
from prepare import inputs, sha, SRC, BASE


class Log:
    def __init__(self):
        self.commands=[]
        self.cameras=[]

    def __call__(self,m,d):
        self.commands.append(d.ctrl.copy())

    def on_frame(self,i,image):
        self.cameras.append([int(i),len(self.commands)])


def checklist(rows):
    for k,c in rows.items():
        if 'rail' in c:
            for a in range(2):
                yield k,a,'jepa'
        elif c['kind']=='photo':
            yield k,0,'jepa'
        elif c['kind']=='check':
            yield k,0,'adaptive'
        else:
            yield k,0,'forward'
    for k,c in rows.items():
        if 'rail' in c:
            for a in range(2):
                for method in ('rgb','clipped','constant','latest','linear'):
                    yield k,a,method
        elif c['kind']=='check':
            for method in ('full','softmax'):
                yield k,0,method
        elif c['kind']=='goal':
            for method in ('template','direct','fixed'):
                yield k,0,method


def run(src,out):
    rows=inputs(src)
    from motion import bench as b
    from goal_jepa import evaluate as g
    from goal_jepa import sim, adaptive
    import controller
    from motion.report import build
    assert build()==json.loads((b.DATA/'summary.json').read_bytes())
    assert sha((src/'compact.py').read_bytes())=='dda25febf82a5268db50dfce63e8400ccc6c4543075b3d0483989eca0dba9c21'
    assert sha((src/'motion'/'compact.py').read_bytes())=='f933271fcf05d9bca9bae2a84c2eae331b046cc731caeefc61c46f63e7b03b25'
    # The submitted wrappers were regenerated from the readable files by inputs().
    policy,base=b.agents()
    fixed=g.original()
    done=set()
    if out.exists():
        for a in out.read_text().splitlines():
            row=json.loads(a)
            done.add((row['key'],row['twin'],row['method']))
    stream=out.open('a')
    model=g.Model()
    rail=b.Rail()
    prior=None
    t0=time.monotonic()
    print(SRC,BASE,platform.python_version(),platform.machine(),len(done),'complete',flush=True)
    try:
        for key,twin,method in checklist(rows):
            if (key,twin,method) in done:
                continue
            case=rows[key]
            if prior!=key:
                prior=key
                photo=sim.photograph(case)
                decide=g.template(photo,g.TRAIN/'transitions.npz')
                columns=[decide(None,j) for j in range(4)]
                clips=rail.twins(case['kind'],case['rail']) if 'rail' in case else None
            stats=Log()
            slots=[]
            show=dict(key=key,twin=twin,method=method)
            origin=0
            watcher=None
            if case['kind']=='check':
                watcher=adaptive.Monitor(photo.copy(),method)
                make=watcher.policy
            elif clips:
                frames,positions,hit=clips[twin]
                rgb=frames[:3].copy()
                origin=positions[-1]
                predicted=b.forecasts(rgb)[method]
                show.update(positions=positions,hit=hit,estimate=predicted,
                    sensor=sha(rgb.tobytes()),columns=columns)
                if method=='jepa':
                    make=lambda:policy(photo.copy(),rgb.copy())
                else:
                    make=lambda:base(columns,predicted)
            elif method=='jepa':
                make=lambda:policy(photo.copy())
            elif method=='fixed':
                make=fixed
            else:
                decide=g.template(photo,g.TRAIN/'transitions.npz') if method=='template' else model.planner(photo,method)
                def choose(head,letter):
                    dst=decide(head,letter)
                    slots.append([int(letter),int(dst)])
                    return dst
                make=lambda:controller.policy(choose)
            result=b.run(case,make,origin,stats)
            assert 'error' not in result and len(stats.commands)==result['steps'],(key,twin,method,result)
            if watcher:
                show['checks']=watcher.history
                slots=[pair[:2] for pair in watcher.history]
            show.update(score=result,cameras=stats.cameras,choices=slots,photo=sha(photo.tobytes()),
                targets=sha(np.asarray(stats.commands,dtype='<f8').tobytes()))
            stream.write(json.dumps(show,separators=(',',':'),allow_nan=False)+'\n')
            stream.flush()
            done.add((key,twin,method))
            if len(done)%20==0:
                print(len(done),key,twin,method,result['success'],round(time.monotonic()-t0,1),flush=True)
    finally:
        stream.close()
        rail.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    run(args.source.resolve(),args.output)
