"""Run the pinned v3 evaluators and the three published interventions."""
import argparse
import json
import sys
import time
from pathlib import Path

from cases import jobs


def run(root, output, selected=None):
    rows=list(jobs(root))
    assert len({rec['key'] for rec,_ in rows}) == len(rows) == 851
    sys.path.insert(0,str(root))
    import aoi
    from aoi import disturbance, eval_aoi
    from v3.sim import eval as strict
    assert strict.mj.__version__ == '4.2.0' and strict.np.__version__ == '2.6.0'
    done={json.loads(line)['key'] for line in output.read_text().splitlines()} if output.exists() else set()
    start=time.monotonic()
    with output.open('a') as f:
        for rec, reference in rows:
            name, seed, policy=rec['name'],rec['seed'],rec['revision']
            key=rec['key']
            if key in done or selected and key not in selected:
                continue
            if rec['push']:
                controller=aoi.RGBPolicy if policy=='aoi' else disturbance.InitialFramePolicy
                result=disturbance.trial(name,seed,controller)
            else:
                args=(name,seed,rec['word'],policy=='aoi',rec['wide'])
                result=eval_aoi.trial(args) if policy=='aoi' else strict.trial(args)
            print(json.dumps(dict(key=key,score=result),separators=(',',':')),file=f,flush=True)
            done.add(key)
            if len(done)<=7 or len(done)%10==0 or len(done)==len(rows) or result['passed']!=reference['passed']:
                print(len(done),key,reference['passed'],result['passed'],result.get('reason',''),
                      result.get('seconds'),round(time.monotonic()-start,2),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--only',nargs='+')
    args=p.parse_args()
    run(args.source.resolve(),args.output,args.only)
