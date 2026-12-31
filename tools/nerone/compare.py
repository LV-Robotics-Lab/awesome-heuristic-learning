"""Join source results, fresh native runs, Chrome, and the test-only witnesses."""
import argparse
import csv
from hashlib import sha256
import json
import math
from pathlib import Path
import platform

import scipy
from pack import REV, POLICY, KERNEL
from earlier import KEYS, OLD

BASIS=('first','inside','carried','closures','replans','sweeps','two_pad_samples','all_samples')
PREVIOUS=Path(__file__).resolve().parents[1]/'nero'/'verification.json'


def read(path):
    return json.loads(path.read_text())


def write(path,rows):
    with path.open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def blade(row):
    t=row.get('blade')
    if t and 'touches' not in t:
        [t]=t.values()
    return t


def metrics(row):
    d=dict(steps=round(row['seconds']*1000))
    d.update({k:row[k] for k in BASIS})
    b=blade(row)
    d.update(tool_steps=b['touches'] if b else None,blade_steps=b['blade_steps'] if b else None)
    return d


def cell(row):
    b=blade(row)
    return -1 if b and b['blade_steps'] else row['first']


def earlier(native,chrome,out):
    """Anchor older Chrome figures to their own pinned verification file."""
    published=read(PREVIOUS)
    aligned=read(native/'inputs.json')
    assert published['policy_sha256']==OLD
    assert set(published['scenes'])==set(KEYS)==set(aligned)-{'arm'}
    summary=dict(previous_revision=published['revision'],previous_results_sha256=sha256(PREVIOUS.read_bytes()).hexdigest(),
                 alignment=aligned,totals={},cases={},native_comparison_to_prior_gallery={})
    table=[]
    archive=published['scenes']
    for key in KEYS:
        prev=archive[key]
        one=read(native/(key+'.json'))
        old=read(native/('legacy.'+key+'.json'))
        full=read(chrome/(key+'.json'))
        assert one['inputs']==old['inputs']
        assert one['engine_sha256']==old['engine_sha256']
        assert old['source_sha256']==OLD and one['source_sha256']==POLICY
        assert full['key']==key and full['rule']==13
        assert one['seed']==old['seed']==prev['seed']==aligned[key]['seed']
        assert one['noise_m']==old['noise_m']==prev['noise_m']==aligned[key]['noise_m']
        assert one['total']==old['total']==full['result']['total']==prev['total']
        # The old browser figure came with its own counters and an 18-pass cap.
        # Keep its archived totals separate from the fresh native rerun.
        fields=('first','inside','carried','closures','replans','two_pad_samples','all_samples')
        def subset(row):
            return dict(steps=round(row['seconds']*1000),**{m:row[m] for m in fields})
        old_values=subset(old)
        changes={k:[x,old_values[k]] for k,x in subset(prev['native']).items() if old_values[k]!=x}
        if changes:
            summary['native_comparison_to_prior_gallery'][key]=changes
        data=dict(scene=key,objects=one['total'],seed=one['seed'],sigma_m=one['noise_m'])
        results={'one_native':subset(one),'one_chrome':subset(full['result']),
                 'previous_native':old_values,'previous_chrome_archived':subset(prev['browser'])}
        for side,measurements in results.items():
            total=summary['totals'].setdefault(side,dict(objects=0,first=0,inside=0,carried=0,closures=0,replans=0))
            total['objects']+=one['total']
            for k,v in measurements.items():
                data[side+'_'+k]=v
                if k in total:
                    total[k]+=v
        table.append(data)
        def different(obs):
            return [x for x,item in obs.items() if not item['first']]
        summary['cases'][key]=dict(native_first_misses=different(one['objects']),
                chrome_first_misses=different({o['name']:o for o in full['result']['objects']}),
                score_calls=full['scored'],stops=full['n'])
        if key=='impact':
            a,b=one['events'][0],full['history'][0]['event']
            assert a['cancel']==b['cancel']=='view changed' and a['name']==b['name']=='Eraser'
            check=read(native/'collision.json')
            live=full['collision']
            for field in ('first','last','touch','applied','at'):
                assert check[field]==live[field],field
            for field in ('peak_N','shift_mm'):
                assert abs(check[field]-live[field])<1e-6,field
            summary['impact']={'native_monitor':check,'chrome_monitor':live,
              'trigger_for_approach_mm':6,'native_recorded_mm':a['mismatch_mm'],
              'chrome_recorded_mm':b['mismatch_mm'],'native_time_s':a['rescan'],'chrome_time_s':b['rescan'],
              'trigger_in_earlier_controller_mm':16,'earlier_native_recorded_mm':old['events'][0]['mismatch_mm'],
              'earlier_native_time_s':old['events'][0]['rescan'],'chrome_observations':full['inspections'][0]}
    write(out/'earlier.csv',table)
    return summary


def parameters(native,out):
    """Join the original Part constructors with the actually shipped wrench inputs."""
    root=Path(__file__).resolve().parents[2]/'docs/lab'
    rows=[]
    for module in ('nerone','nero'):
        raw=(root/module/'fixtures.js').read_text()
        scenes=json.loads(raw[raw.index('{'):raw.rindex('}')+1])['scenes']
        for key,spec in scenes.items():
            original=read(native/(key+'.json'))
            assert original['seed']==spec['seed'] and original['noise_m']==spec['sigma']
            shots={p['body']:p for p in spec['flights']}
            for item,obj in zip(original['inputs'],spec['objects'],strict=True):
                assert obj['name']==item['name']
                hit=shots.pop(obj.get('body'),None)
                assert bool(hit)==bool(item['release'])
                if hit:
                    assert len(hit['force'])==6 and hit['ticks']==24
                    assert round(item['release']*1000)==hit['start']
                f=hit['force'] if hit else [None]*6
                rows.append(dict(scene=key,seed=spec['seed'],depth_sigma_m=spec['sigma'],object=obj['name'],
                    **{name:item[name] for name in ('x','y','z','yaw','pitch','roll','height','scale','grams','friction')},
                    launch_ms=hit['start'] if hit else None,pulse_ms=hit['ticks'] if hit else None,
                    **dict(zip(('vx','vy','vz'),item['velocity'],strict=True)),spin=item['spin'],
                    support_N=hit['weight'] if hit else None,
                    **dict(zip(('Fx_N','Fy_N','Fz_N','Tx_Nm','Ty_Nm','Tz_Nm'),f,strict=True))))
            assert not shots
    assert len({v['scene'] for v in rows})==177
    write(out/'parameters.csv',rows)
    return dict(parts=len(rows),pulses=sum(v['launch_ms'] is not None for v in rows))


def sensitivity(observed,out):
    optics=read(observed/'optics.json')
    dynamics=read(observed/'dynamics.json')
    poses=dynamics['closed_loop']
    assert len(optics)==len(poses)==15
    for a,b in zip(optics,poses,strict=True):
        assert a['step']==b['chrome_scan_ms'] and a['object']==b['object']
        assert a['camera_pose_max_abs']<1e-11
    output=out/'sensitivity.json'
    output.write_text(json.dumps(dict(single_scan=optics,**dynamics),indent=2,allow_nan=False)+'\n')
    drive=dynamics['same_commands']
    return dict(file=output.name,sha256=sha256(output.read_bytes()).hexdigest(),
        measured_scans=len(optics),
        support_vote_pixels=sum(r['selected_pixels'] for r in optics),
        maximum_vote_depth_difference_mm=max(r['selected_max_mm'] for r in optics),
        native_labeled_pixels=sum(r['native_object_pixels'] for r in optics),
        native_labeled_over_0_3mm=sum(r['over_0_3mm'] for r in optics),
        maximum_labeled_depth_difference_mm=max(r['max_mm'] for r in optics),
        rank_changed=[r['attempt'] for r in optics if r['original_rank']!=r['changed_rank']],
        maximum_grip_difference_mm=max(r['grip_separation_mm'] for r in optics),
        same_commands_max_translation_mm=max(drive['maximum_translation_mm'].values()),
        same_commands_first_over_0_1mm=drive['first_over_0_1mm'])


def ledger(native,chrome,tags,out):
    """One row per registration. Keep canceled attempts and untried objects."""
    table=[]
    for tag in tags:
        source=read(native/(tag+'.json'))
        browser=read(chrome/(tag+'.json'))
        for engine in ('native','chrome'):
            is_native=engine=='native'
            row=source if is_native else browser['result']
            events=source['events'] if is_native else [v['event'] for v in browser['history']]
            objects=row['objects'] if is_native else {v['name']:v for v in row['objects']}
            indexed={round(a['closure']*1000):a for a in row['attempts']}
            assert len(indexed)==row['closures']
            def detail(name,j,event):
                state=objects[name]
                grip=indexed.pop(round(event['close']*1000)) if 'close' in event else {}
                if grip:
                    assert grip['name']==name
                rank=event.get('index' if is_native else 'rank')
                def when(key):
                    return None if event.get(key) is None else round(1000*event[key])
                table.append(dict(scene=browser['key'],rule=browser['rule'],platform=engine,
                    registration=j,object=name,action=event.get('rule'),rank=None if rank is None else rank+1,
                    start_ms=when('start'),cancel=event.get('cancel'),abort=event.get('abort'),
                    closure_ms=when('close'),release_ms=when('release'),end_ms=when('end'),
                    measured_gap_mm=event.get('measured'),mismatch_mm=event.get('mismatch_mm'),
                    **{key:grip.get(key) for key in ('bilateral_samples','carry_samples','max_gap_ms',
                              'supported','lift_mm','over_opening','success')},
                    clearance_mm=state['clearance_mm'],drift_mm=state['drift_mm'],
                    first=state['first'],delivered=state['delivered'],inside=state['inside']))
            for j,e in enumerate(events,1):
                detail(e['name'],j,e)
            assert not indexed
            for name in objects:
                if not any(e['name']==name for e in events):
                    detail(name,None,{})
    write(out/'attempts.csv',table)
    return len(table)


def report(src,native,chrome,observed,out):
    article=src/'sim/results'
    one=read(article/'one.json')
    rules={int(v['rule']):v for v in csv.DictReader((article/'search.csv').open())}
    dev=list(rules[13])[7:]
    fresh={r['scene']:r for r in csv.DictReader((article/'fresh.csv').open())}
    assert len(rules)==20 and len(dev)==48 and len(fresh)==120
    assert one['source_sha256']==POLICY and one['kernel_sha256']==KERNEL
    cases=['film',*dev,*fresh]
    ids=[*cases,*('count.'+s for s in ['film',*dev])]
    assert len(ids)==len(set(ids))==218
    a={k:read(native/(k+'.json')) for k in ids+['legacy.handle-8','legacy.film']}
    full={k:read(chrome/(k+'.json')) for k in ids}
    b={k:d['result'] for k,d in full.items()}
    assert all(a[s]['source_sha256']==POLICY for s in cases)
    assert all(a[s]['source_sha256']==a['count.film']['source_sha256'] for s in ids if s.startswith('count.'))
    assert all(a[k]['engine_sha256']==a['film']['engine_sha256'] for k in ids)
    for name,signature in a['film']['engine_sha256'].items():
        assert sha256((src/'sim'/name).read_bytes()).hexdigest()==signature
    assert all(v['source_sha256']==OLD for k,v in a.items() if k.startswith('legacy.'))
    assert all(full[k]['rule']==(2 if k.startswith('count.') else 13) for k in ids)
    assert len({tuple(v[j] for j in ('browser','mujoco','numpy','scipy')) for v in full.values()})==1
    assert a['film']['replay']['launch_pulses']==12 and max(a['film']['replay']['max_abs_error'].values())==0
    props=('first','inside','closures','blade_steps')

    # Every approach that reached its close-up test, including rejected grasps.
    checked=[]
    for tag in [*ids,*KEYS]:
        data=full[tag] if tag in full else read(chrome/(tag+'.json'))
        assert data['result']['replans']==sum(d['p55_mm']>6 for d in data['inspections'])
        for probe in data['inspections']:
            marker=next((j for j,v in enumerate(data['history'],1) if
                      round(v['event']['start']*1000)<=probe['at']<=round(v['event']['end']*1000)),None)
            event=data['history'][marker-1]['event']
            assert bool(event.get('cancel'))==(probe['p55_mm']>6)
            checked.append(dict(scene=data['key'],rule=data['rule'],attempt=marker,object=event['name'],
                  t_ms=probe['at'],nearby=probe['near'],in_view=probe['visible'],retained=probe['retained'],
                  above_6mm=probe['above'],p55_mm=probe['p55_mm'],replan=int(bool(event.get('cancel')))))
    write(out/'inspections.csv',checked)
    # Public per-run evidence. Author fields that are absent stay empty.
    rows=[]
    for tag in ids:
        key=full[tag]['key']
        v=a[tag]
        assert key==v['scenario'] and v['total']==b[tag]['total']
        rule=full[tag]['rule']
        is_fresh=key in fresh
        auth={k:None for k in props}
        ref=None
        if is_fresh:
            f=fresh[key]
            auth.update({k:int(f[k]) for k in props if f[k]!=''})
            assert v['seed']==int(f['seed'])
        elif key in dev:
            ref=int(rules[rule][key])
        elif rule==13:
            auth.update({k:one[k] for k in ('first','inside','closures')})
        else:
            auth['first']=int(rules[rule]['film_first'])
        kind='demo' if key=='film' else 'development' if key in dev else (
            'tools' if blade(a[tag]) else 'flex' if fresh[key]['object'] in ('Ribbon','Tissue') else 'rigid')
        row=dict(scene=key,rule=rule,split=kind,seed=v['seed'],sigma_m=v['noise_m'],
                 object=' '.join(v['objects']),published_cell=ref,**{'published_'+k:u for k,u in auth.items()})
        for method,values in [('native',v),('chrome',b[tag])]:
            row.update({method+'_'+k:u for k,u in metrics(values).items()})
            row[method+'_cell']=cell(values) if ref is not None else None
        row.update(score_evaluations=full[tag]['scored'],trace_stops=full[tag]['n'])
        rows.append(row)
    assert {s:sum(r['split']==s for r in rows) for s in ('tools','flex','rigid')}=={'tools':24,'flex':24,'rigid':72}
    write(out/'trials.csv',rows)

    def subset(method,keys):
        return {k:sum(method[i][k] for i in keys) for k in ('first','inside','carried','closures')}

    def checks(method):
        st={}
        for kind in ['rigid','tools','flex','all']:
            keys=[r['scene'] for r in rows if r['scene'] in fresh and (r['split']==kind or kind=='all')]
            st[kind]={'tests':len(keys),**subset(method,keys)}
            if kind=='tools':
                st[kind]['blade_steps']=sum(blade(method[k])['blade_steps'] for k in keys)
        st['different_from_author']={m:[i for i in fresh if fresh[i][m] and
             int(fresh[i][m])!=metrics(method[i])[m]] for m in props}
        return st

    def selected(method,rule):
        prefix='' if rule==13 else 'count.'
        scores={k:cell(method[prefix+k]) for k in dev}
        bad=[k for k,v in scores.items() if v!=int(rules[rule][k])]
        return dict(clean_first=sum(v==1 for v in scores.values()),blade_trials=sum(v==-1 for v in scores.values()),
                    different_from_author=bad)

    # Ordered logs give both the number of closures and full-object dwell margins.
    movie=[]
    for tag in ['film','count.film']:
        for method,layout in [('native',a[tag]),('chrome',b[tag])]:
            events=a[tag]['events'] if method=='native' else [p['event'] for p in full[tag]['history']]
            targets=layout['objects'] if method=='native' else {p['name']:p for p in layout['objects']}
            for order,e in enumerate(events,1):
                name=e['name']
                obj=targets[name]
                start=e['start']
                rank=e.get('rank' if method=='chrome' else 'index')
                movie.append(dict(run=method,rule=full[tag]['rule'],order=order,object=name,
                    start_ms=round(start*1000),rank_1based=None if rank is None else rank+1,
                    selected_x_mm=round(e['xy'][0]*1000,5),selected_y_mm=round(e['xy'][1]*1000,5),
                    gap_mm=round(e['opening']*1000,5),measured_mm=e.get('measured'),
                    closure_ms=round(e['close']*1000) if 'close' in e else None,
                    release_ms=round(e['release']*1000) if 'release' in e else None,
                    first=int(obj['first']),inside=int(obj['inside']),delivered=int(obj['delivered']),
                    clearance_mm=obj['clearance_mm'],drift_mm=obj['drift_mm']))
    write(out/'film.csv',movie)
    left=a['film']['events']
    right=[v['event'] for v in full['film']['history']]
    diffs=[j for j,(x,y) in enumerate(zip(left,right),1) if x['index']!=y['rank'] or x['name']!=y['name']]
    version='https://github.com/yusenthebot/GraspByCode/tree/'+REV+'/sim'
    p=full['film']
    report=dict(source=version,revision=REV,compact_sha256=POLICY,kernel_sha256=KERNEL,
        inputs_sha256={name:sha256((article/name).read_bytes()).hexdigest() for name in ('one.json','fresh.csv','search.csv')},
        engine_sha256=a['film']['engine_sha256'],
        control_sha256=a['count.film']['source_sha256'],previous_sha256=OLD,
        native_runtime=dict(python=platform.python_version(),mujoco=a['film']['mujoco'],numpy=a['film']['numpy'],
                            scipy=scipy.__version__,machine=platform.machine(),system=platform.system()),
        chrome_runtime={k:p[k] for k in ('browser','mujoco','numpy','scipy')},
        starts=len(cases),tests=len(ids),release_tests=len(cases),count_control_tests=len(ids)-len(cases),
        paired_starts_including_shared=len(cases)+len(KEYS),paired_runs_including_shared=len(ids)+len(KEYS),
        parameters=parameters(native,out),sensitivity=sensitivity(observed,out),
        object_ledger_rows=ledger(native,chrome,[*ids,*KEYS],out),
        demo={'seed':29,'published':{k:one[k] for k in ['steps','first','inside','closures','replans','two_pad_samples','all_samples','states_sha256']},
              'native':metrics(a['film']),'chrome':metrics(b['film']),
              'native_replay':{k:a['film']['replay'][k] for k in ['steps','samples','pad_samples','max_abs_error','welds','mocap','launch_pulses']},
              'native_states_sha256':a['film']['record_sha256']['states.npz'],
              'first_grip_XY_separation_mm':1000*math.dist(left[0]['xy'],right[0]['xy']),
              'first_name_or_rank_change':min(diffs,default=None),
              'trace':{k:p[k] for k in ('n','scored','traceSteps','hits')},
              'count_control':{'published_first':int(rules[2]['film_first']),'native':metrics(a['count.film']),'chrome':metrics(b['count.film'])}},
        published_fresh={k:sum(int(f[k]) for f in fresh.values() if f[k]) for k in props},
        fresh={'native':checks(a),'chrome':checks(b)},
        development={str(n):dict(published=dict(clean_first=int(rules[n]['first_without_blade']),blade_trials=int(rules[n]['blade_trials'])),
                                native=selected(a,n),chrome=selected(b,n)) for n in (13,2)},
        scissors={},legacy={},witness={},shared_starts=earlier(native,chrome,out),
        camera_inspections_including_shared=len(checked),kernel=read(observed/'kernel.json'))
    for rule,key in [(13,'handle-8'),(2,'count.handle-8')]:
        sample=full[key]['history'][0]['proposal']
        report['scissors'][str(rule)]=dict(native=blade(a[key]),chrome=blade(b[key]),
           chrome_first_pair={k:sample[k] for k in ('n','r','cost','candidates','index')})
    assert {'film','impact','handle-8','fresh-63','fresh-98','fresh-100','fresh-104'}<=set(report['kernel'])
    for path in sorted(observed.glob('*.check.json')):
        tag=path.name.removesuffix('.check.json')
        direct=read(observed/(tag+'.json'))
        evidence=read(path)
        if tag.startswith('legacy.'):
            report['legacy'][tag.split('.')[1]]=dict(native=metrics(a[tag]),chrome=metrics(direct['stats']))
        else:
            timed=full[tag] if tag in full else read(chrome/(tag+'.json'))
            assert direct['stats']==timed['result'],(tag,'different verdict or geometry')
            assert direct['events']==[p['event'] for p in timed['history']],(tag,'different events')
            differences=[]
            for x,y in zip(evidence['inspections'],timed['inspections'],strict=True):
                assert all(x[k]==y[k] for k in ('at','near','visible','retained','above')),(tag,x,y)
                differences.append(abs(x['p55_mm']-y['p55_mm']))
            assert max(differences,default=0)<1e-8,(tag,differences)
            evidence['max_inspection_error_mm']=max(differences,default=0)
            evidence['synchronous_pyodide_same_events_and_score']=True
        report['witness'][tag]=evidence
    assert {*report['kernel'],'count.handle-8','legacy.handle-8','legacy.film'}<=set(report['witness'])
    extended=list(full.values())+[read(chrome/(k+'.json')) for k in KEYS]
    report['trace_totals_including_shared']={k:sum(x[k] for x in extended) for k in ('n','scored','traceSteps','points')}
    report['trace_totals']={k:sum(row[k] for row in full.values()) for k in ('n','scored','traceSteps','points')}
    (out/'verification.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    print(json.dumps({k:report[k] for k in ('fresh','development','legacy','trace_totals')},indent=2))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('source','native','chrome','measurements'):
        p.add_argument(name,type=Path)
    p.add_argument('--out',type=Path,default=Path(__file__).parent)
    x=p.parse_args()
    x.out.mkdir(exist_ok=True,parents=True)
    report(x.source,x.native,x.chrome,x.measurements,x.out)
