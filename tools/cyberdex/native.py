"""Run each original measure() once. Optional nominal samples are test-only files."""
import argparse,json,platform
from pathlib import Path
from origin import sources,LEDGER,REF,NAMES

parser=argparse.ArgumentParser()
parser.add_argument('checkout',type=Path)
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--samples',type=Path)
args=parser.parse_args()
ih,root=sources(args.checkout)
np=ih.np
published={m['id']:m for m in json.loads((root/LEDGER).read_bytes())['moves']}
if args.samples:args.samples.mkdir(parents=True,exist_ok=True)
summary={'revision':REF,'mujoco':ih.mj.__version__,'numpy':np.__version__,
         'python':platform.python_version(),'system':platform.system()+' '+platform.machine(),
         'cases':{},'publishedDiffs':[]}

def against_page(a,b,path):
    if isinstance(b,dict):
        for k,v in b.items():
            if k!='turned':against_page(a[k],v,path+'/'+k)
        return
    same=round(a,4)==b if isinstance(b,float) and isinstance(a,float) else a==b
    if not same:summary['publishedDiffs'].append([path,a,b])

original=ih.rollout
for name in NAMES:
    move=ih.MOVES[name]
    scene=ih.Scene(move)
    weights,omega=ih.load(scene)
    pub=published[name]
    assert ih.to_bytes(scene,weights).hex()==pub['bytes']
    draws=ih.starts(11,seed=1)
    offsets={}
    nominal=True
    def observe(s,w,*a,**kw):
        global nominal
        if nominal and args.samples:
            data=np.empty((10000,21+s.m.nq+5))
            def frame(k,turns,lean):
                data[k,:21]=s.d.ctrl
                data[k,21:-5]=s.d.qpos
                data[k,-5:-2]=s.d.xpos[s.piece]
                data[k,-2:]=turns,lean
            result=original(s,w,*a,on_step=frame,**kw)
            assert result['seconds']==20.
            data.astype('<f8').tofile(args.samples/(name+'.bin'))
        else:
            result=original(s,w,*a,**kw)
        nominal=False
        if 'offset' in kw:
            i=draws.index(kw['offset'])
            offsets[str(i)]={**ih._brief(move,result),'offset':list(draws[i])}
        return result
    # The wrapper only records native returns and uses the original callback.
    ih.rollout=observe
    try:
        report=ih.measure(move,weights,omega)
    finally:
        ih.rollout=original
    assert len(offsets)==10
    against_page(report,pub['report'],name)
    del report['about']
    summary['cases'][name]={**report,'offsets':offsets}
    print(name,report['nominal']['turns'],report['entry'],'published differences so far',len(summary['publishedDiffs']),flush=True)
    args.out.write_text(json.dumps(summary,indent=2,allow_nan=False)+'\n')
