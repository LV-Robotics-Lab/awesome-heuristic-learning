"""Probe every arm/target pair in planner_short from its first seed, one route attempt.
Run on the pinned source only. No multiprocess planner or stochastic restarts."""
from pathlib import Path
import os,sys,numpy as np,hashlib,json
from types import SimpleNamespace
os.environ['MUJOCO_GL']='disable'
src,audit=map(lambda s:Path(s).resolve(),sys.argv[1:3])
sys.path.insert(0,str(src/'bench'))
import arena,run,mujoco as mj
f=src/'planner_short/policy.py'
assert hashlib.sha256(f.read_bytes()).hexdigest()=='4b52688ef0f21940c23d183777aa7ab9dd3f60d7132327d8fde8200fd1d63187'
program=''.join(f.read_text().splitlines(keepends=True)[:132])+'    return distance,home,solve,route,d\n'
ns={}
exec(compile(program,str(f),'exec'),ns)
results={}
for r in json.loads((audit/'menu.json').read_bytes()):
    env=run.build(r['group'],r['seed'])
    p=SimpleNamespace(**arena.problem(env),model=env.world._model)
    dist,home,solve,route,d=ns['plan'](p)
    pairs=[]
    for t,a in zip(*np.where(dist<.902)):
        d.qpos[:]=p.qpos
        trajectory=[]
        def count(m,d,*args):
            trajectory.append(d.qpos[p.qadr[a]].tolist())
            return jac(m,d,*args)
        jac=mj.mj_jacSite
        mj.mj_jacSite=count
        try:
            q=solve(a,t,home[a])
        finally:
            mj.mj_jacSite=jac
        path=route(a,home[a],q,1) if q is not None else None
        pairs.append(dict(t=int(t),a=int(a),iterations=trajectory,solved=q is not None,
            path=path.tolist() if path is not None else None))
    results[r['key']]=dict(dist=dist.tolist(),margin=float(p.model.geom_margin.max()),pairs=pairs)
    print(r['key'],len(pairs),sum(p['solved'] for p in pairs),sum(p['path'] is not None for p in pairs),flush=True)
    del env,p,solve,route,d
(audit/'ik.json').write_text(json.dumps(results,separators=(',',':')))
