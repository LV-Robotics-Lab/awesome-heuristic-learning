"""Report matched scores separately from per-step and sensor agreement."""
from pathlib import Path
import csv
import gzip
import hashlib
import json
import sys

import numpy as np

src,native,browser=map(Path,sys.argv[1:4])
here=Path(__file__).resolve().parent
web=here.parents[1]/'docs/lab/kilobyte-libero'
def digest(b):
    return hashlib.sha256(b).hexdigest()

def rows(file):
    with (src/'bookfix/results'/file).open() as f:
        return {int(r['index']):r for r in csv.DictReader(f) if r.get('task','5')=='5'}
pair=rows('pairs.csv')
other=rows('physical.csv')

def read(name):
    data=json.loads(gzip.decompress((browser/(name+'.json.gz')).read_bytes()))
    steps=data['observed']
    assert [r[0] for r in steps]==list(range(520))
    return data,[np.array(v) for v in zip(*steps)]

def score(hit,grip):
    return bool(np.all(hit[-10:]) and np.min(grip[-10:])>.07)

def compare(name,source,upstream=False):
    data,a=read(name)
    with np.load(source) as n:
        assert data['hash']==digest(n['image'].tobytes()),name
        assert n['invalid']==-1 and len(n['actions'])==520
        assert a[2].shape==(520,7) and np.isfinite(a[2]).all()
        assert data['last']['passed']==score(a[7],a[8])
        assert data['last']['physical']==all(i&1 and not i&4 for i in a[9][-10:])
        d=dict(source_ok=int(score(n['success'],n['grip'])),browser_ok=int(data['last']['passed']),
               hit_matches=int(np.sum(n['success']==a[7])),
               grip_matches=int(np.sum((n['grip']>.07)==(a[8]>.07))))
        for key,col in [('angles',1),('actions',2),('grip',8)]:
            err=np.abs(a[col]-n[key].astype(float)).reshape(520,-1)
            d[key+'_max_abs']=float(err.max())
            d[key+'_within_1e-7']=int(np.sum(err.max(axis=1)<=1e-7))
    if not upstream:
        with np.load(source.parent/'extra.npz') as n:
            record=n['trace'][10:]
            for key,col,left,right in [('qpos',3,0,23),('qvel',4,23,44),('ref_mm',5,44,47),('control',6,47,56)]:
                err=np.abs(a[col]-record[:,left:right])
                d[key+'_max_abs']=float(err.max())
                d[key+'_within_1e-7']=int(np.sum(err.max(axis=1)<=1e-7))
            d['native_floor']=int(np.all(n['floor']))
    d.update(browser_floor=int(data['last']['physical']),book_tilt_deg=round(data['last']['angle'],6),
             ref_z_mm=round(data['last']['ref'][2],6),image_sha256=data['hash'])
    return d

sample={}
for v in (990,994):
    direct=src/'bookfix/sample'
    if v==994:direct/='v3'
    sample[str(v)]=compare(f'matched-15-{v}',direct/'5-15.npz',True)
output=[]
groups={}
for setname,v in [('matched',990),('matched',994),('fresh',990)]:
    items=[]
    for k in range(10,50):
        name=f'{setname}-{k}-{v}'
        alt='-native' if setname=='matched' and k==15 else ''
        ref=pair[k]['live_last10' if v==990 else 'base_last10'] if setname=='matched' else other[k]['last10']
        d=compare(name+alt,native/name/f'5-{k}.npz')
        ui=sample[str(v)] if alt else d
        item=dict(group=setname,bytes=v,index=k,published_ok=int(ref),ui_ok=ui['browser_ok'],
                  ui_physical=ui['browser_floor'],ui_image='released' if alt else 'local',**d)
        items.append(item);output.append(item)
    total=lambda key:sum(r[key] for r in items)
    diff=lambda a,b:[r['index'] for r in items if r[a]!=r[b]]
    groups[f'{setname}-{v}']=dict(trials=len(items),published=total('published_ok'),
        browser=total('ui_ok'),native=total('source_ok'),browser_local_camera=total('browser_ok'),
        browser_floor=total('ui_physical'),browser_published_disagreements=diff('ui_ok','published_ok'),
        browser_native_same_image_disagreements=diff('browser_ok','source_ok'),
        browser_misses=[r['index'] for r in items if not r['ui_ok']],
        same_image_ticks={key:total(key) for key in items[0] if key.endswith(('_matches','_within_1e-7'))},
        same_image_steps=520*len(items))
with (here/'pairs.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(output[0]),lineterminator='\n');w.writeheader();w.writerows(output)
data,_=read('matched-15-990')
summary=dict(upstream='619lyz/kilobyte-libero',revision='3174d98521c9d61bc97204ae9ce9a33129ebab68',
             task='LIBERO-10 #05, shelve a book, fixed instruction, shifted caddy, no hardware',
             criterion='Over all last 10 of 520 ticks, LIBERO in_box true and finger separation greater than 70 mm.',
             physical='At all ten final ticks the book contacts the caddy floor and no outside body.',
             camera='UI uses published RGB for matched #15. Native comparisons always use locally rendered RGB. All 120 native/browser pairs verified identical noisy images.',
             published='Matched 990 B uses the published 1000 B reference runs, audited by the author through 990 B action replay. Fresh 990 B and matched 994 B use published direct runs.',
             engine='MuJoCo 2.3.7, robosuite 1.4.0, 20 Hz policy, 500 Hz physics and torque control',
             python_browser=data['versions'],chrome=data['chrome'],source_files={n:digest((web/n).read_bytes()) for n in
                 ['src/bookfix.py.txt','src/shift.py.txt','scene.bin','physics.bin','cell.wasm','paired.bin','matched.bin','fresh.bin']},
             episodes=120,control_ticks=62400,physics_steps_excluding_settle=1560000,
             call_count_checks_per_tick={'f.exp':6,'f.where':1,'osc.run_controller':25,'mj.step':25},
             sample15_published_input=sample,groups=groups)
(here/'verified.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(groups,indent=2))
