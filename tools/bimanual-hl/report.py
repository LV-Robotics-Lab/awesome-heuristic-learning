"""Pair fresh episodes on case, version and seed. Keep exceptions separate."""
from pathlib import Path
from collections import Counter
import argparse
import csv
import json

HERE=Path(__file__).resolve().parent


def rows(path):
    out={}
    for line in path.read_text().splitlines():
        v=json.loads(line)
        key=(v['index'],v['version'])
        assert key not in out,key
        if 'shadow' in v:
            assert v['shadow']['peak']==0 and v['shadow']['steps']==v['sim_steps']
        if v.get('error'):
            assert key[1]=='v1' and v['key']=='T_world_plate' and v['line']==77 and v['passed'] is None
        out[key]=v
    return out


def status(v):
    if v.get('error'):return 'KeyError'
    if v['unsafe']:return 'unsafe'
    if v['passed']:return 'pass'
    if v['safe_refusal']:return 'safe_refusal'
    return 'fail'


def stop(v):
    return v.get('key') or v['terminal_reason']


def angles(v):
    return v.get('metrics',{}).get('lid_deg')


def record(pair):
    a,b=pair
    assert (a['suite'],a['label'],a['seed'])==(b['suite'],b['label'],b['seed'])
    report={k:a[k] for k in ('version','index','suite','seed','label')}
    for label,v in (('native',a),('browser',b)):
        report.update({label+'_'+key:val for key,val in {
            'status':status(v),'why':stop(v),'actions':v['steps'],'substeps':v['sim_steps'],
            'lid_deg':angles(v),'peak_tilt':v.get('metrics',{}).get('physics_audit',{}).get('peak_box_tilt_deg'),
            'arm_contacts':v.get('metrics',{}).get('physics_audit',{}).get('arm_arm_collision_steps'),
            'C1':v.get('criteria',{}).get('C1_open_box'),
            'S':v.get('criteria',{}).get('S_safe_and_valid'),
            'V':v.get('criteria',{}).get('V_visual_proof'),
            'passed':v['passed'],'unsafe':v['unsafe']}.items()})
    report.update(same_status=status(a)==status(b),same_stop=stop(a)==stop(b),
                  same_criteria=(a['criteria']==b['criteria'] if 'criteria' in a and 'criteria' in b else None),
                  same_phase_order=[x[1] for x in a['phases']]==[x[1] for x in b['phases']],
                  same_phases=a['phases']==b['phases'],same_looks=a['looks']==b['looks'],
                  same_digest=a['digest']==b['digest'],same_substeps=a['sim_steps']==b['sim_steps'],
                  same_first_rgb=a['first']==b['first'])
    return report


def summary(pairs):
    a,b=zip(*pairs)
    rows=[record(p) for p in pairs]
    counts={k:sum(v[k] is True for v in rows) for k in rows[0] if k.startswith('same_')}
    counts['verdict_pairs']=sum(v['same_criteria'] is not None for v in rows)
    counts['paired_exceptions']=sum(v['native_status']==v['browser_status']=='KeyError' for v in rows)
    def result(xs):
        return dict(status=dict(Counter(map(status,xs))),substeps=sum(x['sim_steps'] for x in xs))
    return dict(n=len(rows),native=result(a),browser=result(b),**counts,
                differing_status=[x['index'] for x in rows if not x['same_status']],
                differing_criteria=[x['index'] for x in rows if x['same_criteria'] is False],
                differing_stops=[x['index'] for x in rows if not x['same_stop']])


def main(path,rect=False):
    ext='-413' if rect else ''
    cases=rows(path/'native.jsonl')
    chrome=rows(path/('chrome'+ext+'.jsonl'))
    keys=[(i,v) for i in range(38) for v in ['r13','r12','v1']]
    assert sorted(keys)==sorted(cases)==sorted(chrome)
    pairs=[(cases[k],chrome[k]) for k in keys]
    with (path/('pairs'+ext+'.csv')).open('w',newline='') as f:
        table=csv.DictWriter(f,fieldnames=list(record(pairs[0])),lineterminator='\n')
        table.writeheader()
        for pair in pairs:table.writerow(record(pair))
    out={'all':summary(pairs)}
    for suite,a,b in [('golden',0,22),('development',22,38)]:
        out[suite]={v:summary([(cases[j,v],chrome[j,v]) for j in range(a,b)]) for v in ('r13','r12','v1')}
    if (path/('traced'+ext+'.jsonl')).is_file():
        out['traced']=[]
        for key,row in rows(path/('traced'+ext+'.jsonl')).items():
            base=chrome[key]
            assert {k:v for k,v in row.items() if k!='evidence'}==base,key
            e=row['evidence']
            assert e['calls']['act']==e['actions']+int(bool(row.get('error')))
            assert e['calls']['mj_step']==e['keys']['physics']==e['keys']['audit']
            assert e['calls']['command']==2*e['keys']['physics']
            assert e['steps']==base['sim_steps'] and e['actions']==base['steps']
            assert e['images']>0 and e['arms']>0 and len(e['reads'])>0
            assert e['sync']==e['keys']['physics']
            if 'single' in e:assert e['single']==1
            if not row.get('error'):
                assert all(e['keys'][k]==1 for k in ('open','safe','evidence','passed','verdict'))
            out['traced'].append(dict(index=key[0],version=key[1],events=e['events'],physics=e['keys']['physics'],
                                      inputs=e['images'],parameters=len(e['reads']),single=e.get('single'),synced=e['sync']))
    (path/('checks'+ext+'.json')).write_text(json.dumps(out,indent=2)+'\n')
    print(json.dumps(out,indent=2))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--folder',type=Path,default=HERE)
    p.add_argument('--rect',action='store_true')
    args=p.parse_args()
    main(args.folder,args.rect)
