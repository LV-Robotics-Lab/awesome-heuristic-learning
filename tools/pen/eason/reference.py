"""Compare the released planner on independent CPU trials, with or without shared phase and friction math."""
import argparse
import csv
import hashlib
import ctypes
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np

LAB = Path(__file__).resolve().parents[2]
arg = argparse.ArgumentParser()
arg.add_argument("repo", type=Path)
arg.add_argument("out", type=Path)
arg.add_argument("seeds", type=int, nargs="+")
arg.add_argument("--align", type=Path, help="Pyodide phase values from check.mjs --phases")
args = arg.parse_args()
sys.path.insert(0, str(args.repo.resolve()))
from control import clearance, direction, Hand, goal, capture, predict, trace, wave, amp, mj, ROOT
import control
import verify
from verify import replay as replay_trajectory
for path,digest in json.loads((ROOT/"manifest.json").read_bytes()).items():
    assert hashlib.sha256((ROOT/path).read_bytes()).hexdigest()==digest,path

assert mj.__version__ == '3.15.0' and np.__version__ == '2.2.6'

def align(folder):
    """Share the oscillator phases and the joint friction exponential with the browser."""
    here=LAB/'mj315'
    sys.path.insert(0,str(here))
    from build import constants
    (folder/'powers.h').write_text(constants())
    lib=folder/'update.so'
    cmd=['cc','-O3','-Wno-attributes','-shared','-fPIC','-ffp-contract=off','-I',str(folder),'-I',str(here),'-x','c','-','-o',str(lib),'-lm']
    subprocess.run(cmd, input=b'''
#include "friction.c"
void update(double *y,double *span,double *kin,double *v,double exponent){
    for(int i=0;i<22;i++)y[i]=kin[i]+span[i]*decay(exponent*v[i]*v[i]);
}
''',check=True)
    update=ctypes.CDLL(str(lib)).update
    update.restype=None
    update.argtypes=[ctypes.c_void_p]*4+[ctypes.c_double]
    def step(h):
        if not hasattr(h,'compact_kin'):
            h.compact_kin=np.ascontiguousarray(h.kin)
        update(h.friction.ctypes.data,h.span.ctypes.data,h.compact_kin.ctypes.data,h.v.ctypes.data,h.exponent)
        mj.mj_step(h.m,h.d)
    Hand.step=step
    global wave
    sine,cosine=(np.asarray(a)[:,None] for a in json.loads(args.align.read_bytes()))
    def aligned_wave(p,bounds):
        assert p[0]==27
        base,s,c=p[1:].reshape(3,22)
        return np.clip(base+s*sine+c*cosine,*bounds)
    wave=control.wave=verify.wave=aligned_wave


def run(row, path):
    p=np.load(ROOT/'selected.npz')['p'][0]
    seed=int(row['seed'])
    rng=np.random.default_rng(seed)
    start=[float(row[k]) for k in ['x','y','height','yaw','pitch']]
    hand,branch=Hand(),Hand()
    hand.reset(start)
    ref=goal(branch,p)
    prev=p
    choices=[]
    picked=[]
    frames=[]
    for cycle in range(112):
        # Identical to Planner.choose with exactly one process and no catch search.
        pool=[p,prev]
        for i in range(16):
            candidate=p.copy()
            candidate[1:]+=amp*rng.choice([.04,.08,.14,.23])*rng.normal(size=66)
            pool.append(candidate)
        state=capture(hand)
        scores=[predict(branch,state,c,ref) for c in pool]
        idx=int(np.argmax(scores))
        prev=pool[idx]
        picked.append(prev)
        q=trace(hand,wave(prev,hand.bounds))
        frames.append(q)
        choices.append([idx,float(scores[idx])])
        if clearance(q,direction(q)).min()<=0 or hand.d.warning.number.any():
            break
    np.savez(path,initial=start,p=picked,q=np.vstack(frames)[:12000])
    stats=replay_trajectory(path)
    return dict(seed=seed,choices=choices,stats=stats)


with tempfile.TemporaryDirectory() as tmp:
    if args.align:
        align(Path(tmp))
    cases={int(row['seed']):row for row in csv.DictReader((ROOT/'HL100'/'design.csv').open())}
    results=[]
    for seed in args.seeds:
        data=run(cases[seed],Path(tmp)/'trial.npz')
        print(seed,data['stats'],flush=True)
        results.append(data)
        args.out.write_text(json.dumps(results))
