"""Run the exact two released programs on the eight pre-existing NERO starts.

The current trial harness already has six named layouts. The two random starts
use the original seed-42 generator from sim.run. Both programs receive the
same wrist-only port and trial limit from sim.trials.execute.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys
import tempfile

from pack import POLICY

KEYS=('impact','test','difficult','stream','live','desk','tight','dev')
OLD='4bdbc9e1ce235ea569d1a0a88a63c5fd796094741d9a9e261bcc1717832b210f'


def run(source, out):
    sys.path.insert(0,str(source.resolve()))
    from sim import cases, trials
    from sim.trials import mj, np
    import scipy
    assert (mj.__version__, np.__version__, scipy.__version__)==('4.2.0','2.6.0','1.18.1')
    out.mkdir(exist_ok=True,parents=True)
    # The dev/test names exist in sim.run but not in the numbered sim.panel.
    # Expose their exact input tuples through the same dispatcher locally.
    regular=trials.scene
    def dispatch(key):
        return (*cases.sample(42,key),42) if key in ('dev','test') else regular(key)
    trials.scene=dispatch
    try:
        for scene in KEYS:
            for module,sha in [('sim.one',POLICY),('sim.policy',OLD)]:
                assert sha256((source/(module.replace('.','/')+'.py')).read_bytes()).hexdigest()==sha
                tag=scene if module=='sim.one' else 'legacy.'+scene
                dest=out/(tag+'.json')
                if dest.exists():
                    continue
                with tempfile.TemporaryDirectory() as temp:
                    _,row=trials.execute((module,scene,Path(temp),False))
                    assert not row.get('error'),row.get('error')
                    assert row['seed']==(42 if scene in ('dev','test') else 12)
                    dest.write_text(json.dumps(row,indent=2,allow_nan=False,default=lambda x:x.tolist())+'\n')
                    print(tag,row['first'],row['carried'],row['total'],row['closures'],row['replans'],flush=True)
    finally:
        trials.scene=regular


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('out',type=Path)
    args=cli.parse_args()
    run(args.source,args.out)
