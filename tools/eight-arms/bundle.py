"""Publish static inputs and audit rows. Browser answers are computed independently."""
import csv,hashlib,json,os,shutil,sys
from pathlib import Path
src,dest,audit=[Path(v).resolve() for v in sys.argv[1:4]]
tools=Path(sys.argv[4]).resolve() if len(sys.argv)>4 else Path(__file__).parent
tools.mkdir(exist_ok=True,parents=True)
data=dest/'data'
read=lambda key:json.loads((audit/(key+'.json')).read_bytes())
meta=read('menu')
native=read('native')
gpu=read('reference')
comparison=read('browser')
fixed='519ad928d0720bf5acde4689d128479584b2d08e'
for sample,c in zip(meta,comparison['checks'],strict=True):
    assert sample['key']==c['key']
    sample['ticks']={r['policy']:r['ticks'] for r in c['run']}
    if sample['group']=='cuarms':
        entry=gpu[sample['seed']]
        sample['reference']={k:entry[k] for k in ('sha','bases')}
        sample['reference']['peak']=c['comparator']['peak']
assert len(meta)==25
(dest/'menu.json').write_text(json.dumps(meta,separators=(',',':'))+'\n')
shutil.copyfile(src/'bench/cuarms/LICENSE',data/'LICENSE.txt')
shutil.copyfile(src/'bench/cuarms/README.md',data/'CREDITS.md')
shutil.copyfile(src/'LICENSE',dest/'Apache-2.0.txt')
shutil.copyfile(src/'env/roboballet/LICENSE',dest/'RoboBallet-LICENSE.txt')
shutil.copyfile(src/'env/roboballet/README.md',dest/'RoboBallet-README.md')
shutil.copyfile('ccd/BSD-LICENSE',dest/'libccd-LICENSE.txt')
shutil.copyfile('mj334/LICENSE',dest/'MuJoCo-LICENSE.txt')
docs=Path(os.environ.get('DOCS',Path(__file__).resolve().parents[2]/'docs'))
shutil.copyfile(docs/'lab/microduck-zero/WASI-LICENSE.txt',dest/'WASI-LICENSE.txt')
sources=['planner/policy.py','planner/search.cpp','planner_short/policy.py','bench/arena.py','bench/run.py',
         'bench/sim/roboballet/environments/base_env.py','bench/sim/roboballet/environments/planning_env.py']
folder=dest/'source'
folder.mkdir(exist_ok=True)
for n,path in enumerate(sources):
    shutil.copyfile(src/path,folder/(str(n)+'.txt'))
(dest/'source.json').write_text(json.dumps(dict(sha=fixed,files=sources))+'\n')
def csvrows(name,rows):
    with (tools/name).open('w',newline='') as f:
        w=csv.DictWriter(f,rows[0].keys(),lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
rows=[]
pairs=[]
for z in comparison['checks']:
    key=z['key']
    for r in z['run']:
        orig=next(v for v in native if v['key']==key and v['policy']==r['policy'])
        browser=r['report']
        row=dict(scene=key,method=r['policy'],commands_sha256=orig['sha256'],commands=orig['commands'],
                 targets=orig['targets'],solved_native=orig['solved'],solved_browser=browser['solved'],
                 home_native=orig['home'],home_browser=browser['home'],makespan_s_native=orig['makespan_s'],
                 makespan_s_browser=browser['makespan_s'],elapsed_sim_s=browser['episode_s'],
                 endpoint_contacts=browser['collisions'],intermediate_contact_intervals=browser['fine_steps'],
                 contact_worst_mm=browser['deepest_mm'],samples_between= r['samples'],boundary_checks=r['checks'],
                 max_angle_error_rad=r['maxQ'],max_speed_error_rad_s=r['maxV'],
                 missed_targets=' '.join(map(str,browser['missed'])))
        rows.append(row)
    pairs.append(dict(scene=key,**z['IK']))
csvrows('results.csv',rows)
csvrows('proposals.csv',pairs)
rows=[]
for n,r in enumerate(gpu):
    b=comparison['checks'][n]['comparator']
    rows.append(dict(scene='cuarms'+str(n),method='published cuArms path, RoboBallet mesh audit',
                     samples=b['samples'],contacts_ms=b['contactMS'],peak_ms=b['peak'],solved_native=r['native']['solved'],
                     solved_browser=b['report']['solved'],home=b['report']['home'],time_s=b['report']['makespan_s'],
                     bins_native=r['native']['steps_with_contact'],bins_browser=b['report']['steps_with_contact'],
                     deepest_mm_native=r['native']['deepest_mm'],deepest_mm_browser=b['report']['deepest_mm'],
                     max_angle_error_rad=b['maxQ'],max_depth_error_m=b['maxDepth']))
csvrows('reference.csv',rows)
print(comparison['version'],len(pairs),'cells')
