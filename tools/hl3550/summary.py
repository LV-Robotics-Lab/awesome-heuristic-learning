"""Pair independently computed native and browser trials on the full official holdout."""
import csv
import json
import sys
from pathlib import Path

TASKS=('slot','turn','marker','impact','earbud')
MODES=('nominal','perturbed')
KEYS=[(i,m,s) for i in range(5) for m in range(2) for s in range(10000,10200)]
COLUMNS=['task','mode','seed','native_pass','browser_pass','native_steps','browser_steps',
         'native_metric','browser_metric','native_plan','browser_plan','max_xy_mm','first_action_linf',
         'rgb_frames_read','native_fire','fire','contact','substep','displaced','lock_t','retry','travel6_mm']
def rows(p):
    with p.open() as f:
        for line in f:yield json.loads(line)
def keyed(records,native=False):
    table={}
    for r in records:
        k=(r['task_id'],r['perturbed'],r['seed']) if native else (r['task'],r['mode'],r['seed'])
        if k in table:raise ValueError(f'Duplicate run {k}')
        table[k]=r
    if set(table)!=set(KEYS):raise ValueError('Expected 2,000 matched starts')
    return table

def diff(a,b):
    return max(abs(x-y) for x,y in zip(a,b,strict=True))

def bounds(vals):
    v=list(vals)
    return [min(v),max(v)]

def measure(keys,native,chrome):
    n=[native[k] for k in keys]
    b=[chrome[k] for k in keys]
    return dict(total=len(keys),native=sum(i['success'] for i in n),chrome=sum(i['ok'] for i in b),
         same_verdict=sum(i['success']==j['ok'] for i,j in zip(n,b,strict=True)),
         same_cycle=sum(i['steps']==j['steps'] for i,j in zip(n,b,strict=True)),
         max_gap=max(abs(i['steps']-j['steps']) for i,j in zip(n,b,strict=True)),
         native_steps=sum(i['steps'] for i in n),chrome_steps=sum(i['steps'] for i in b),
         distinct_images_read=bounds(i['imagesRead'] for i in b))
def report(root):
    native=keyed(rows(root/'native.jsonl'),True)
    starts=keyed(rows(root/'starts.log'))
    stream=rows(root/'holdout.log')
    meta=next(stream)
    assert meta['total']==2000 and meta['browser']
    chrome=keyed(stream)
    data=[]
    qpos=physical=mx_xy=action=0.
    for k in KEYS:
        i,m,seed=k
        a,b,c=native[k],chrome[k],starts[k]
        assert b['perturb']==bool(m) and len(b['plan'])==6 and len(b['first'])==5
        assert b['guess']==b['plan'][0] and b['acts']==b['steps']==b['grades']==b['renders']
        assert b['solves']==b['ik']==8*b['steps'] and b['strikes']==int(i==3)
        assert b['imagesRead']>0 and (i==3 or b['imagesRead']==1 and b['lastImageRead']==0)
        contact=b['contact'] or {}
        if i==3 and contact and b['hit']:
            assert b['fire']<=contact['cycle']<=b['hit'] and 1<=contact['sub']<=8
        qpos=max(qpos,diff(b['qpos'],c['qpos']))
        physical=max(physical,diff(b['physical'],c['physical']))
        xy_delta=220*diff(b['plan'][1:5],c['plan'][1:5])
        first=diff(b['first'],c['first'])
        mx_xy=max(mx_xy,xy_delta)
        action=max(action,first)
        data.append([TASKS[i],MODES[m],seed,int(a['success']),int(b['ok']),a['steps'],b['steps'],
            a['final_metric'],round(b['metric'],6),c['plan'][0],b['plan'][0],round(xy_delta,6),round(first,8),
            b['imagesRead'],a.get('perturbation_step'),b['fire'],contact.get('cycle'),contact.get('sub'),b['hit'],
            b['lock'],b['retry'],round(b['travel6']*1000,4) if i==3 else None])
    assert physical<1e-9
    def largest(field):
        k=max(KEYS,key=lambda k:diff(chrome[k][field],starts[k][field]))
        a,b=starts[k][field],chrome[k][field]
        j=max(range(len(a)),key=lambda j:abs(a[j]-b[j]))
        i,m,seed=k
        return dict(task=TASKS[i],mode=MODES[m],seed=seed,index=j,native=a[j],chrome=b[j])

    cmd=['acts','solves','ik','grades','renders','strikes','imagesRead','retry','ops','span']
    allb=chrome.values()
    impacts=[b for b in allb if b['task']==3]
    report=dict(browser=meta['browser'],holdout=measure(KEYS,native,chrome),
        per_task={name:{mode:measure([(i,m,s) for s in range(10000,10200)],native,chrome)
                    for m,mode in enumerate(MODES)} for i,name in enumerate(TASKS)},
        reset_checks=sum(s%25==0 for i,m,s in KEYS),
        max_abs_initial_qpos=qpos,max_abs_sampled_physical_params=physical,
        max_abs_initial_xy_mm=mx_xy,max_abs_first_action=action,
        largest_action_difference=largest('first'),largest_qpos_difference=largest('qpos'),
        both_identified=sum(chrome[k]['guess']==starts[k]['plan'][0]==(0,1,2,4,3)[k[0]] for k in KEYS),
        chrome_counts={key:sum(r[key] for r in allb) for key in cmd},
        paths=sorted({path for b in allb for path in b['paths']}),
        operations=sorted({key for b in allb for key in b['seen']}),
        impact=dict(contacts=sum(b['contact'] is not None for b in impacts),
                  displaced=sum(b['hit'] is not None for b in impacts),
                  replanned=sum(b['lock'] is not None for b in impacts),
                  same_fire=sum(n['perturbation_step']==chrome[k]['fire'] for k,n in native.items() if k[0]==3),
                  fire_cycle=bounds(b['fire'] for b in impacts),
                  lock_t=bounds(b['lock'] for b in impacts if b['lock'] is not None),
                  moved_before_lock=sum(b['lock'] is not None and b['hit'] is not None and b['lock']>=b['hit'] for b in impacts),
                  contact_to_displacement=bounds(b['hit']-b['contact']['cycle'] for b in impacts if b['contact'] and b['hit']),
                  displacement_to_lock=bounds(b['lock']-b['hit'] for b in impacts if b['hit'] and b['lock'] is not None),
                  active_camera_frames=bounds(b['imagesRead'] for b in impacts),
                  travel6_mm=bounds(b['travel6']*1000 for b in impacts)),
        misses=[dict(zip(COLUMNS,row)) for row in data if not all(row[3:5])])
    with (root/'results.csv').open('w',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(COLUMNS);w.writerows(data)
    (root/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    print(json.dumps(report['holdout']))
    print(json.dumps(report['impact']))
if __name__=='__main__':report(Path(sys.argv[1]))
