"""Evaluate a published configuration in its recorded Gymnasium version.

This script publishes controller configurations and generator initializations.
Expected actions and observations are written to a private local test directory.
"""
import argparse
from array import array
import hashlib
import json
from pathlib import Path
import subprocess as sp
import sys

ROOT = Path(__file__).resolve().parents[3]
SITE = ROOT/'docs/lab/classic/box'
REV = '7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15'
CASES = {
    'lunar':('LunarLander-v3','lunar_lander',{'initial':71,'contact':72,'tuned':79}),
    'walker':('BipedalWalker-v3','bipedal_walker',
              {'initial':74,'tuned':80,'gait1':704,'gait2':717,'improved':727}),
}


def write_parameters(rows):
    configs={}
    for scene,(_,_,versions) in CASES.items():
        configs[scene]={}
        for key,line in versions.items():
            cfg=json.loads(rows[line-1])['config']
            configs[scene][key]=dict(line=line,config=cfg)
    SITE.mkdir(exist_ok=True,parents=True)
    text="// Generated from the eight pinned trials by tools/lbg/box2d/record.py.\n"
    text+="export const trials="+json.dumps(configs,indent=2)+";\n"
    (SITE/'parameters.js').write_text(text)


def run(args):
    base = args.checkout.resolve()/'heuristic_learning'
    assert sp.check_output(['git','-C',base,'rev-parse','HEAD'],text=True).strip()==REV
    ledger = (base/'results/trials.jsonl').read_bytes()
    assert hashlib.sha256(ledger).hexdigest()=='b1fa384fd965668b588cbfa4ab21a1f8da2694b98428dbeb084a9edec97ffc1c'
    rows = ledger.splitlines()
    sys.path.insert(0,str(base))
    import gymnasium as gym
    import numpy as np
    import Box2D
    from hl_benchmark.policies.factory import make_policy
    from hl_benchmark.envs import make_env
    print('Versions',gym.__version__,np.__version__,Box2D.__version__,flush=True)
    assert Box2D.__version__=='2.3.10' and np.__version__=='1.26.4'
    data = {}
    args.out.mkdir(exist_ok=True,parents=True)
    for scene,(env_id,name,versions) in CASES.items():
        for key,line in versions.items():
            ref = json.loads(rows[line-1])
            if ref['runtime_metadata']['packages']['gymnasium']!=gym.__version__:
                continue
            if args.only and key not in args.only:
                continue
            assert ref['environment']==env_id and ref['pass_fail']=='pass'
            label = scene+'-'+key
            env = make_env(env_id)
            agent = make_policy(env_id,ref['policy_version'],action_space=env.action_space,config=ref['config'])
            checks,trace,zero = [],array('d'),[]
            for seed,entry in enumerate(ref['per_episode'],1000):
                assert seed==entry['seed']
                env.action_space.seed(seed)
                agent.reset(seed)
                obs,_ = env.reset(seed=seed)
                zero.append(list(map(float,obs)))
                total=0.
                k=0
                while True:
                    action=agent.act(obs)
                    obs,reward,done,limit,_=env.step(action)
                    total+=float(reward)
                    k+=1
                    if scene=='lunar': trace.append(action)
                    else: trace.extend(action.tolist())
                    trace.extend(obs.tolist())
                    trace.append(float(reward))
                    if done or limit:break
                checks.append([k,total,entry['steps'],entry['score']])
            env.close()
            exact=sum(n==a and val==b for n,val,a,b in checks)
            mean=sum(x[1] for x in checks)/len(checks)
            print(label,line,'exact',exact,'of',len(checks),'steps',sum(x[0] for x in checks),'mean',mean,flush=True)
            assert len(checks)==50
            if sys.byteorder!='little':trace.byteswap()
            details=dict(checks=checks,config=ref['config'],version=gym.__version__,
                         line=line,initial=zero,exact=exact,scene=scene,id=key,source=name)
            (args.out/(label+'.bin')).write_bytes(trace.tobytes())
            (args.out/(label+'.json')).write_text(json.dumps(details)+'\n')
            data[label]=details
    assert data, 'Install the Gymnasium version recorded for the requested trials.'
    if args.write:
        write_parameters(rows)
        # PCG64 output is generated online. No captured episode states are needed.
        streams=[]
        for n in range(1000,1050):
            rng=np.random.PCG64(n).state['state']
            streams.append([str(rng['state']),str(rng['inc'])])
        SITE.mkdir(exist_ok=True,parents=True)
        (SITE/'seeds.json').write_text(json.dumps(streams,separators=(',',':'))+'\n')
        for scene,(_,name,_) in CASES.items():
            target=ROOT/'docs/media/sources'/('hl-'+name+'.py.txt')
            target.parent.mkdir(exist_ok=True,parents=True)
            target.write_bytes((base/'hl_benchmark/policies'/(name+'.py')).read_bytes())


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('checkout',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--only',nargs='+')
    ap.add_argument('--write',action='store_true')
    run(ap.parse_args())
