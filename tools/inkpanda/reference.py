"""A serial, instrumented run of the frozen NumPy code and the official Python environment."""
from archive import digest, POLICY_HASH, FIRST_HASH
from pathlib import Path
import argparse,csv,json,sys,time
import numpy as np
from PIL import Image


def plain(x):
    return x.tolist() if hasattr(x,'tolist') else x


def encode(x):
    return json.dumps(x,default=plain,allow_nan=False,separators=(',',':'))


def run(work,out,name,seed,meta,log):
    mark=time.monotonic()
    import arena,metrics
    code=(work/('round1/plain.py' if name=='early' else 'plain.py')).read_bytes()
    if digest(code)!=(FIRST_HASH if name=='early' else POLICY_HASH):raise ValueError('Policy changed')
    scope={'__name__':'policy'}
    exec(compile(code,'policy.py','exec'),scope)
    target=np.array(Image.open(work/meta['file']))
    cells=meta['cells']
    metrics.validate_target(target,cells)
    world=arena.World(seed)
    obs=world.observe()
    scope['reset'](target.copy())
    fixed=dict(seed=seed,name=name,pose=world.pose,params=world.params,initial=obs)
    frames=[];actions=[];inputs=[]
    def note():
        d=world.data
        frames.append(np.r_[d.qpos,d.qvel,d.qfrc_bias[:23],d.qfrc_actuator[:23],d.site_xpos[world._tip],world.quality.nib_force])
    note()
    while world.tick<arena.MAX_TICKS and not world.failed:
        action=scope['act'](obs)
        if log:inputs.append(obs)
        if action is None:break
        q=np.asarray(action,dtype=float)
        assert len(q)==23 and np.isfinite(q).all()
        actions.append(q)
        obs=world.step(q.tolist())
        note()
    world.finish()
    verdict=metrics.score(world,target,cells)
    summary=dict(**fixed,tick=world.tick,result=verdict,ink=len(world.ink_points),last=obs)
    summary['tip_mm']=world.tip_height*1000
    summary['sample_ms']=round((time.monotonic()-mark)*1000)
    print(seed,name,verdict['reason'],round(verdict['score'],5),world.tick,summary['ink'],summary['sample_ms'],flush=True)
    (out/f'{seed}.json').write_text(encode(summary))
    if log:
        np.array(actions,dtype='<f8').tofile(out/f'{seed}.commands')
        np.asarray(frames,dtype='<f8').tofile(out/f'{seed}.state')
        np.asarray(world.ink_points,dtype='<f8').tofile(out/f'{seed}.ink')
        (out/f'{seed}.inputs').write_text(encode(inputs))
    return summary

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('work',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('seeds',type=int,nargs='*')
    p.add_argument('--revision',choices=('early','revised'))
    p.add_argument('--log',action='store_true')
    a=p.parse_args()
    a.output.mkdir(parents=True,exist_ok=True)
    sys.path.insert(0,str(a.work.resolve()))
    rows=json.loads((a.work/'targets.json').read_text())
    if a.revision:
        rows={a.revision:dict(rows['phrase'],seeds=[810701,810704])}
    options={s:(name,meta) for name,meta in rows.items() for s in meta['seeds']}
    for seed in a.seeds or options:
        name,meta=options[seed]
        run(a.work,a.output,name,seed,meta,a.log)
