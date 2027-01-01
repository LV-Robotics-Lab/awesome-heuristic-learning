"""Join the two Gerald appearance plans and the fixed-camera diagnostics."""
import argparse
import csv
import json
from pathlib import Path

GROUPS = [('table', 'masked'), ('table', 'adapt'), ('all', 'adapt')]
TASKS = ['jepa', 'jepa_perturbation', 'cube_turn', 'marker_insertion', 'airpods_insertion']


def load(path):
    return json.loads(path.read_bytes())


def save(out, rows):
    with out.open('w') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def compare_images(job, live, local, rows):
    ident = job['id']
    obs = {o['at']: o for o in live['observations']}
    aligned = {a['i']: a for a in live['aligned']}
    native = local.get('masks', [])
    fixed = live['fixed']
    if native and fixed['used'] == len(native):
        assert len(fixed['masks']) == len(native)
    for i in range(max(len(local['cameras']), len(live['cameras']))):
        ncam, ns = local['cameras'][i] if i < len(local['cameras']) else ('', '')
        bcam, bs = live['cameras'][i] if i < len(live['cameras']) else ('', '')
        a = aligned.get(i)
        assert bool(a) == ((ncam, ns) == (bcam, bs))
        m = obs.get(bs, {})
        k = m.get('target')
        counts = m.get('counts', [''] * 4)
        seq = m['steps'][k] if k is not None else []
        n = native[i] if i < len(native) else [''] * 8
        exact = int(n[7] == fixed['masks'][i]) if n[7] and i < len(fixed['masks']) else ''
        row = dict(trial=ident, request=i+1, native_step=ns, native_camera=ncam,
                   chrome_step=bs, chrome_camera=bcam, rgb_mae=round(a['mae'], 8) if a else '',
                   rgb_changed_channels=a['diff'] if a else '', native_J=n[3], native_E=n[4],
                   native_P=n[5], native_A=n[6], chrome_J=counts[0], chrome_E=counts[1],
                   chrome_P=counts[2], chrome_A=counts[3], target='JEPA'[k] if k is not None else '',
                   chrome_before=seq[0] if seq else '', chrome_foreground=seq[1] if len(seq)==4 else '',
                   chrome_clean=seq[2] if len(seq)==4 else '', chrome_crop=seq[-1] if seq else '',
                   chrome_function=m.get('fn',''), chrome_line=m.get('route',''),
                   native_rgb_fixed_mask_equal=exact,
                   live_mask_equal=int(n[7]==m['hash']) if n[7] and m and a else '')
        rows.append(row)


def summary(rows):
    marked = [r for r in rows if r['reported'] != '']
    matched = [r for r in rows if r['chrome'] != '']
    both = [r for r in matched if r['reported'] != '']
    return dict(native=[sum(r['native'] for r in rows), len(rows)],
                published=[sum(r['reported'] for r in marked), len(marked)],
                native_matches=sum(r['native']==r['reported'] for r in marked),
                published_nonzero_steps=sum(r['reported_steps']>0 for r in marked),
                matched_nonzero_steps=sum(r['native_steps']==r['reported_steps']>0 for r in marked),
                chrome=[sum(r['chrome'] for r in matched), len(matched)],
                chrome_matches_native=sum(r['native']==r['chrome'] for r in matched),
                chrome_matches_published=[sum(r['reported']==r['chrome'] for r in both),len(both)],
                matched_live_steps=sum(r['native_steps']==r['chrome_steps'] for r in matched))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('published', type=Path)
    p.add_argument('full', type=Path)
    p.add_argument('paired', type=Path)
    p.add_argument('out', type=Path)
    p.add_argument('--require-full-browser', action='store_true')
    args = p.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    records = {}
    with args.published.open() as f:
        for rec in csv.DictReader(f):
            records[rec['layout'],rec['revision']] = rec
    assert len(records)==3000
    rows = {}
    per_frame = []
    reports = {}
    full, pairs = load(args.full/'plan.json'), load(args.paired/'plan.json')
    assert full['rev']==pairs['rev'] and full['native']==pairs['native']
    assert full['suite']=='full' and len(full['jobs'])==3000
    assert pairs['suite']=='paired' and len(pairs['jobs'])==43 and pairs['detail']
    versions, runtimes = set(), set()
    full_browser = 0
    for folder, suite in ((args.full,full), (args.paired,pairs)):
        for job in suite['jobs']:
            ident=job['id']
            local = load(folder/(ident+'.native.json'))
            assert job==local['case']
            result = folder/(ident+'.chrome.json')
            live = load(result) if result.exists() else {}
            if suite is pairs and not live:
                raise ValueError(f'Missing browser check for {ident}')
            if live:
                assert (live['seed'],live['task'],live['layout'],live['revision']) == (
                    job['seed'],job['task'],job['layout'],job['revision'])
                assert live['arm'] == ('original' if job['surface']=='stock' else job['surface'])
                expected = {k: job['look'].get(k) for k in ('arm','t','q')}
                expected['m']=job['look'].get('m',1)
                assert live['look']==expected
                versions.add(live['chrome'])
                if suite is full:
                    full_browser+=1
                else:
                    compare_images(job,live,local,per_frame)
                    runtimes.add(tuple(live['fixed']['runtime']))
            record = {}
            if job['published'] is not None:
                record=records[job['layout'],job['revision']]
                assert (record['seed'],record['task'],int(record['passed']),int(record['logged_steps']))==(
                    job['seed'],job['task'],int(job['published']),job['recorded'])
            fixed=live.get('fixed',{})
            fixed_ok = ''
            if fixed:
                expected=local['err'].split('(')[0]
                fixed_ok=int(fixed['used']==len(local['cameras']) and fixed['steps']==local['steps']
                             and expected==fixed['error'] and fixed['different']==0)
            def rgb(key):
                return ' '.join(map(str,job['look'].get(key, [])))
            row=dict(layout=job['layout'],task=job['task'],seed=job['seed'],revision=job['revision'],
                     surface=job['surface'],table_rgb=rgb('t'),arm_rgb=rgb('arm'),wall_rgb=rgb('q'),
                     light=job['look'].get('m',1),archive_line=record.get('line_1based',''),
                     reported=int(job['published']) if record else '',reported_steps=job['recorded'] if record else '',
                     native=int(local['ok']),native_steps=local['steps'],native_error=local['err'].split('(')[0],
                     native_line=local['fault'] or '', native_cameras=len(local['cameras']),
                     chrome=int(live['ok']) if live else '',chrome_steps=live.get('steps',''),
                     chrome_error=live.get('err',''),chrome_line=live.get('fault') or '',
                     chrome_cameras=len(live['cameras']) if live else '',
                     branch=(live.get('branch') or {}).get('name',''),branch_line=(live.get('branch') or {}).get('line',''),
                     same_input_frames=fixed.get('used',''),same_input_steps=fixed.get('steps',''),
                     same_input_max_abs=fixed.get('max_abs',''),same_input_within_1e_9=fixed_ok,
                     live_prefix_1e_9=live.get('initial',''))
            if ident in rows:
                # An explicitly rerun native trial should agree with its first evaluation.
                prior=rows[ident]
                for k in ('seed','task','native','native_steps','native_line'):
                    assert row[k]==prior[k], (ident,k,row[k],prior[k])
                if prior['chrome']!='':
                    first = load(args.full / (ident + '.chrome.json'))
                    # 'commands' and 'images' hash the complete sequences. Compare
                    # after each closed loop, before considering fixed RGB tests.
                    for k in ('chrome','ok','steps','err','fault','branch','calls',
                              'cameras','observations','commands','images'):
                        assert first[k] == live[k], (ident, k)
            rows[ident]=row
    assert len(rows)==3016
    if args.require_full_browser:
        assert full_browser==3000
    out=list(rows.values())
    for group, rev in GROUPS:
        cohort=[r for r in out if r['surface']==group and r['revision']==rev and r['reported']!='']
        assert len(cohort)==1000
        group_result=summary(cohort)
        print(group,rev,group_result)
        group_result['tasks']={task:summary([r for r in cohort if r['task']==task]) for task in TASKS}
        reports[group+'-'+rev]=group_result
    detail=[rows[job['id']] for job in pairs['jobs']]
    assert len(detail)==43
    fixed_masks=[r for r in per_frame if r['native_rgb_fixed_mask_equal']!='']
    aligned=[r for r in per_frame if r['rgb_mae']!='']
    fixed_counts=[r['same_input_max_abs'] for r in detail if r['same_input_max_abs'] is not None]
    exceptions=[ident for ident,r in rows.items() if r['reported']!='' and r['reported']!=r['native']]
    disagreements=[ident for ident,r in rows.items() if r['chrome']!='' and r['chrome']!=r['native']]
    fixed=dict(cases=len(detail),within_1e_9=sum(r['same_input_within_1e_9'] for r in detail),
               commands=sum(r['same_input_steps'] for r in detail),images=sum(r['same_input_frames'] for r in detail),
               maximum_absolute_error=max(fixed_counts),
               mask_hash_matches=[sum(r['native_rgb_fixed_mask_equal'] for r in fixed_masks),len(fixed_masks)])
    metrics=dict(program_revision=full['rev'],native=full['native'],chrome=sorted(versions),
                 pyodide=sorted(runtimes),full_chrome_rows=full_browser,
                 plans=reports,detailed_checks=summary(detail),fixed_native_rgb=fixed,
                 same_request_camera_step_frames=len(aligned),
                 aligned_live_mask_matches=[sum(r['live_mask_equal']==1 for r in aligned),
                    sum(r['live_mask_equal']!='' for r in aligned)],
                 mean_absolute_channel_delta=sum(r['rgb_mae'] for r in aligned)/len(aligned),
                 native_differs_from_published=exceptions,chrome_differs_from_native=disagreements)
    print('Detailed sample',metrics['detailed_checks'],fixed)
    print('Differences',exceptions,disagreements)
    save(args.out/'look-results.csv',out)
    save(args.out/'look-frames.csv',per_frame)
    (args.out/'look-checks.json').write_text(json.dumps(metrics,indent=2)+'\n')


if __name__=='__main__':
    main()
