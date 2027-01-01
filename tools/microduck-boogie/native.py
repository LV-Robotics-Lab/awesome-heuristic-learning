"""Recheck the pinned dance serially, one fresh process per setting."""
import argparse
import csv
from hashlib import sha256
from pathlib import Path
from importlib.util import find_spec
import json
import sys

MANIFEST=json.loads(Path(__file__).with_name('inputs.json').read_text())
PINS={p:v[1] for p,v in MANIFEST['project']['files'].items() if p.endswith('.py')}
PINS.update({'microduck_rl/'+p:v[1] for p,v in MANIFEST['microduck_rl']['files'].items() if p.endswith('.py')})
MODES={'normal':(.5, False),'hard':(1., False),'blind':(.5, True)}


def upstream(directory):
    directory=Path(directory).resolve()
    bam=find_spec('bam')
    if bam is None or not bam.origin:
        raise ValueError('Add the Rhoban/bam checkout root to PYTHONPATH')
    roots={'project':directory,'microduck_rl':directory/'microduck_rl',
           'bam':Path(bam.origin).resolve().parents[1]}
    for key,manifest in MANIFEST.items():
        for path,(size,digest) in manifest['files'].items():
            file=roots[key]/path
            if file.stat().st_size!=size or sha256(file.read_bytes()).hexdigest()!=digest:
                raise ValueError('Please use '+manifest['commit']+' for '+str(file))
    sys.path.insert(0,str(directory))
    import run
    return run


def main():
    p=argparse.ArgumentParser()
    p.add_argument('project',type=Path)
    p.add_argument('mode',choices=MODES)
    p.add_argument('--seed',type=int,default=200000)
    p.add_argument('--count',type=int,default=400)
    p.add_argument('--out',type=Path,default=Path(__file__).resolve().parent)
    a=p.parse_args()
    r=upstream(a.project)
    import numpy
    print(sys.version.split()[0],numpy.__version__,r.mujoco.__version__,flush=True)
    done=0
    with (a.out/(a.mode+'.csv')).open('w',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(['seed','mode','fall_index','complete'])
        for i in range(a.count):
            seed=a.seed+i
            t=r.dance(seed,a.project/'boogie.py',*MODES[a.mode])
            w.writerow([seed,a.mode,'' if t is None else round(50*t),int(t is None)])
            done+=t is None
            if (i+1)%40==0:
                print(a.mode,done,'of',i+1,flush=True)
            f.flush()


if __name__=='__main__':
    main()
