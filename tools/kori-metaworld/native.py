"""Run the original Meta-World controller and expert, with no score-based early exit."""
from pathlib import Path
from importlib.metadata import version
import io,sys,csv,gzip,hashlib,json,warnings,subprocess
import numpy as np
import metaworld as mw
from metaworld import policies
from metaworld.env_dict import ALL_V3_ENVIRONMENTS_GOAL_OBSERVABLE as goal

rev='1eee18e784b768a96a762386da5f245502f4fa72'
lab=Path(__file__).resolve().parents[2]/'docs/lab/kori-metaworld'
pkg=Path(mw.__file__).parent
def read(path):
    return subprocess.check_output(['git','-C',sys.argv[1],'show',rev+':'+path])
def work(task):
    return 'peg-insert-side' if task=='peg-depth' else task
def filename(task):
    return 'sawyer_'+work(task).replace('peg-insert-side','peg-insertion-side').replace('-','_')+'_v3_policy.py'
def expert(task):
    return getattr(policies,filename(task)[0:-3].title().replace('_',''))()
def run():
    assert version('mujoco')=='3.3.0' and version('metaworld')=='3.1.1'
    lab.mkdir(parents=True,exist_ok=True)
    (lab/'source').mkdir(exist_ok=True)
    (lab/'LICENSE.txt').write_bytes(read('LICENSE'))
    (lab/'LICENSE-MetaWorld.txt').write_bytes((pkg.parent/'metaworld-3.1.1.dist-info/licenses/LICENSE').read_bytes())
    for name in ['first.py','controller.py','sideways.py','skills.py','scores.csv']:
        Path(name).write_bytes(read('extensions/metaworld/'+name))
        if name.endswith('.py'):(lab/'source'/(name+'.txt')).write_bytes(Path(name).read_bytes())
    sys.path.insert(0,str(Path.cwd()))
    import controller, first, sideways, skills
    warnings.filterwarnings('ignore',category=UserWarning)
    rows=list(csv.DictReader(open('scores.csv')))
    published={(r['task'],r['version'],int(r['seed'])):r for r in rows}
    tasks={}
    with open('native.csv','w') as result:
        out=csv.writer(result)
        out.writerow('task version seed ever first final last50 published match reset'.split())
        for task in dict.fromkeys(r['task'] for r in rows):
            name=work(task)
            (lab/'source'/(filename(task)+'.txt')).write_bytes((pkg/'policies'/filename(task)).read_bytes())
            variants=[x for x in dict.fromkeys(r['version'] for r in rows if r['task']==task) if x not in ['upstream','push','hold']]
            if name in ('peg-insert-side','assembly','disassemble'):
                if 'expert' not in variants:variants.insert(0,'expert')
                if 'v2' not in variants:variants.append('v2')
                variants.append('v1')
            seeds=sorted({int(r['seed']) for r in rows if r['task']==task})
            assert seeds==list(range(min(seeds),max(seeds)+1))
            snapshots=[]
            publishedMatches=0
            print(task,variants,len(seeds),flush=True)
            with open(task+'.f64','wb') as obs:
                for seed in seeds:
                    env=goal[name+'-v3-goal-observable'](seed=seed)
                    m,d=env.model,env.data
                    for v in variants:
                        o,_=env.reset()
                        if v==variants[0]:
                            if not snapshots:
                                box=env.sawyer_observation_space
                                cfg=dict(xml=env.model_name.split('/assets/')[-1],
                                    seeds=seeds,versions=['expert' if x in ('0','expert') else x if x.startswith('v') else 'v'+x for x in variants],
                                    box=[[float(i) if np.isfinite(i) else float(np.sign(i))*1e12 for i in a] for a in (box.low,box.high)],
                                    lo=env.mocap_low.tolist(),hi=env.mocap_high.tolist(),dt=m.opt.timestep,shape=[m.nq,m.nv,m.ngeom,m.nbody,m.nsite])
                                print(cfg['xml'],cfg['shape'],flush=True)
                            snapshots.append(np.concatenate([a.ravel() for a in (
                                o,np.array([d.time,getattr(env,'stick_init_pos',[0,0,0])[2] if name=='stick-push' else 0]),
                                d.qpos,d.qvel,d.qacc_warmstart,d.ctrl,d.mocap_pos,d.mocap_quat,m.body_pos,m.body_quat,m.site_pos,m.eq_data)]))
                        p=expert(task) if v in ['expert','0'] else sideways.Sideways(name) if v=='v3' else first.Policy(name) if v=='v1' else controller.Policy(name) if v=='v2' else skills.Skill(name,int(v))
                        ref=published.get((task,v,seed))
                        if ref and ref['start']:
                            start=ref['start']
                            x=' '.join('%.9f'%a for a in np.r_[o[:11],o[-3:]])
                            reset=hashlib.sha256(o.tobytes()).hexdigest()[:16]==start if ' ' not in start else np.allclose(np.fromstring(start,sep=' '),np.fromstring(x,sep=' '),rtol=0,atol=1.01e-9)
                        else:reset=''
                        trace=np.empty((500,44))
                        for i in range(500):
                            trace[i,:39]=o
                            a=p.get_action(o)
                            trace[i,39:43]=a
                            o,_,_,_,info=env.step(a)
                            trace[i,43]=info['success']
                        obs.write(trace.tobytes())
                        hits=np.flatnonzero(trace[:,43])
                        flags=(int(len(hits)>0),hits[0]+1 if len(hits) else 0,int(trace[-1,43]),int(trace[-50:,43].all()))
                        ok=flags==tuple(int(ref[k] or 0) for k in ['ever','first','final','last50']) if ref else ''
                        publishedMatches+=int(ok or 0)
                        key='expert' if v in ('0','expert') else v if v.startswith('v') else 'v'+v
                        out.writerow([task,key,seed,*flags,int(bool(ref)),ok,reset])
                    env.close();result.flush()
            snapshots=np.array(snapshots)
            cfg['width']=snapshots.shape[1]
            data=io.BytesIO()
            with gzip.GzipFile(fileobj=data,mode='wb',mtime=0) as stream:stream.write(snapshots.tobytes())
            (lab/(task+'.bin')).write_bytes(data.getvalue())
            print('matched',publishedMatches,flush=True)
            tasks[task]=cfg
            (lab/'tasks.json').write_text(json.dumps(tasks,separators=(',',':')))
if __name__=='__main__':run()
