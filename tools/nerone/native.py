"""Run unmodified sim.trials and sim.blade in a pinned checkout, one process."""
import argparse
import csv
from hashlib import sha256
import json
from pathlib import Path
import sys
import tempfile
import types

from pack import POLICY


def main(source, out, keys):
    sys.path.insert(0,str(source.resolve()))
    import scipy
    from sim import blade, trials, verify
    from sim.panel import scene
    from sim.trials import mj, np
    assert (mj.__version__, np.__version__, scipy.__version__)==('4.2.0','2.6.0','1.18.1')
    original=(source/'sim/one.py').read_bytes()
    assert sha256(original).hexdigest()==POLICY
    counts=original.replace(b's=lambda n,r:min(r*r/~n)', b's=lambda n,r:min(n)')
    assert len(counts)==len(original)-5
    assert sha256((source/'sim/policy.py').read_bytes()).hexdigest()=='4bdbc9e1ce235ea569d1a0a88a63c5fd796094741d9a9e261bcc1717832b210f'
    dev=next(csv.reader((source/'sim/results/search.csv').open()))[7:]
    keys=keys or ['film','handle-8','count.handle-8','legacy.handle-8','legacy.film',*[f'fresh-{i}' for i in range(120)],*[k for k in dev if k!='handle-8'],
                 'count.film',*['count.'+k for k in dev if k!='handle-8']]
    out.mkdir(exist_ok=True,parents=True)
    for tag in keys:
        dest=out/(tag+'.json')
        if dest.exists():
            continue
        mode,_,key=tag.rpartition('.')
        assert mode in ('','count','legacy')
        model={'count':'control_count_only','legacy':'sim.policy','':'sim.one'}[mode]
        with tempfile.TemporaryDirectory() as tmp:
            trial=Path(tmp)
            if mode=='count':
                # The published loss on row 2 is -min(l,r). Change only s.
                module=types.ModuleType(model)
                module.__file__=str(trial/'count.py')
                Path(module.__file__).write_bytes(counts)
                exec(compile(counts,module.__file__,'exec'),module.__dict__)
                sys.modules[model]=module
            tool=key!='film' and any(o.name in ('Knife','Scissors') for o in scene(key)[0])
            _,row=trials.execute((model,key,trial,tool or key=='film'))
            assert not row.get('error'), row.get('error')
            if tool:
                row['blade']=blade.audit(trial/key)
            if key=='film':
                row['replay']=verify.verify(trial/key)
            dest.write_text(json.dumps(row,indent=2,allow_nan=False,default=lambda x:x.tolist())+'\n')
            print('TEST',tag,row['first'],row['inside'],row['closures'],row['seconds'],row.get('blade',{}),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('keys',nargs='*',help='Default is the complete suite')
    a=p.parse_args()
    main(a.source,a.out,a.keys)
