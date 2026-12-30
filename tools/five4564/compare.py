"""Join independent runs by seed. Never provide a published answer to the demo."""
import argparse
from collections import Counter
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import sys
import mujoco
import numpy
from inputs import ARCHIVE, EVIDENCE, FAIL, FILES, MINIFIED, OUT, PIN, POLICY, TASKS, group, verify


def read(path):
    data={}
    for line in path.read_text().splitlines():
        row=json.loads(line)
        seed=row['seed']
        if seed in data:
            raise ValueError(f'Duplicate seed {seed}')
        data[seed]=row
    return data


def comparable(row):
    # These three fields describe an input outside the contact evaluator.
    return {k:v for k,v in row.items() if k not in ('task','condition','offset_mm')}


def compare(rows,reference):
    fields=Counter()
    worst={}
    disagreements=[]
    for seed,x in rows.items():
        a,b=comparable(x),comparable(reference[seed])
        if (a['passed'],a.get('reason')) != (b['passed'],b.get('reason')):
            disagreements.append(dict(seed=seed,test=a,reference=b))
        for k in a.keys() | b.keys():
            if a.get(k)!=b.get(k):
                fields[k]+=1
                if type(a.get(k)) in (int,float) and type(b.get(k)) in (int,float):
                    delta=round(abs(a[k]-b[k]),10)
                    worst[k]=max(worst.get(k,0),delta)
    return dict(tested=len(rows),matches=len(rows)-len(disagreements),disagreements=disagreements,
                exact_evaluator_records=sum(comparable(x)==comparable(reference[j]) for j,x in rows.items()),
                different_fields=dict(sorted(fields.items())),max_absolute_deltas=dict(sorted(worst.items())))


def process(root,native,folder,full):
    jobs,published=verify(root)
    ids=group(jobs)
    native=read(native)
    tests=read(folder/'browser.jsonl')
    versions=json.loads((folder/'versions.json').read_bytes())
    actions=json.loads((folder/'actions.json').read_bytes())
    assert versions['commit']==PIN and versions['policy']==POLICY and versions['source']==MINIFIED
    assert versions['mujoco']==mujoco.__version__=='4.2.0'
    assert versions['files']['bridge.py']==sha256((OUT/'bridge.py').read_bytes()).hexdigest()
    assert set(tests)<=set(native)<=set(published) and FAIL in tests
    if full:
        assert set(tests)==set(published)
    browser={seed:test['result'] for seed,test in tests.items()}
    for seed,n in native.items():
        row=published[seed]
        assert n['task']==row['task'] and n['condition']==row['condition']
        if n['condition']=='shifted':
            numpy.testing.assert_allclose(n['offset_mm'],row['offset_mm'],rtol=0,atol=1e-12)
    total,ops=0,0
    transitions={}
    for seed,test in tests.items():
        ref=published[seed]
        t=test['task']
        assert TASKS[t]==ref['task'] and ref['condition']==test['condition']
        assert ids[t][int(ref['condition']=='shifted')][test['layout']-1]==seed
        assert round(test['steps']*.002,3)==test['result']['seconds']
        assert test['result']['seed']==seed and test['steps']>0
        total+=test['steps']
        ops+=test['ops']
        if 'trace' not in test:
            continue
        trace=test['trace']
        c=trace['calls']
        assert all(c['tick › '+op]==test['steps'] for op in ['ctrl.set','mj_step','checkSolver','measure'])
        assert any(k.endswith(' › IK.solve › IK.fk › mj_kinematics') for k in c)
        assert any(k.endswith(' › IK.solve › numpy.linalg.solve') for k in c)
        assert trace['rows']['return command']==test['steps']
        if t=='pods':
            assert c['tick › Policy.step › EarbudPolicy.run › EarbudPolicy.move']>5000
            assert c['tick › Policy.step › EarbudPolicy.run › numpy.linalg.svd']==1
        if t=='disturb' and trace['checkpoint']:
            assert trace['checkpoint']['step']>=test['result']['push_step']
        transitions[seed]=trace['checkpoint']
    for key,row in actions['checks'].items():
        test=tests[row['seed']]
        assert 'trace' in test and row['steps']==test['steps']
        assert row['max_ctrl_delta']<actions['tolerance'] and row['max_start_delta']<actions['tolerance']
        row['checkpoint']=transitions[row['seed']]
    table=[]
    for task,pair in ids.items():
        for c,seeds in enumerate(pair):
            row=dict(task=task,condition='shifted' if c else 'normal')
            for label,data in [('release',published),('native',native),('chrome',browser)]:
                runs=[data[seed] for seed in seeds if seed in data]
                row[label]={'passed':sum(r['passed'] for r in runs),'n':len(runs)}
            table.append(row)
    buf=io.StringIO(newline='')
    writer=csv.writer(buf,lineterminator='\n')
    writer.writerow(['task','condition','layout','seed','native_pass','native_reason','native_s','native_mm',
                     'chrome_pass','chrome_reason','chrome_s','chrome_mm','matched_release_native','matched_release_chrome'])
    for task,pair in ids.items():
        for c,seeds in enumerate(pair):
            for layout,seed in enumerate(seeds,1):
                if seed not in tests:
                    continue
                def fields(r):
                    return [int(r['passed']),r.get('reason',''),r['seconds'],r.get('max_error_mm','')]
                def match(r):
                    return int(fields(r)[:2]==fields(published[seed])[:2])
                writer.writerow([task,'shifted' if c else 'normal',layout,seed,*fields(native[seed]),
                    *fields(browser[seed]),match(native[seed]),match(browser[seed])])
    contents=buf.getvalue().encode()
    report={
        'upstream':'https://github.com/evildoer798/heuristic-learning-five-tasks/tree/'+PIN,
        'archive_sha256':ARCHIVE,'manifest_sha256':FILES[EVIDENCE+'manifest.json'],
        'episodes_sha256':FILES[EVIDENCE+'episodes.jsonl'],'submission_bytes':4564,'decoded_bytes':10333,
        'browser_runtime':versions,'native_runtime':{k:actions[k] for k in ('python','numpy','mujoco')},
        'trials':table,
        'native_vs_release':compare(native,published),'chrome_vs_release':compare(browser,published),
        'chrome_vs_native':compare(browser,native),'chrome_steps':total,'chrome_operations':ops,
        'op_by_op_trials':len(transitions),'same_inputs':actions,
        'special_case':{'task':'marker','condition':'shifted','layout':13,
            'release':comparable(published[FAIL]),'native':comparable(native[FAIL]),'chrome':browser[FAIL]},
        'results_csv_sha256':sha256(contents).hexdigest()
    }
    return report,contents


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('native',type=Path)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--full',action='store_true')
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    report,results=process(args.root.resolve(),args.native,args.folder,args.full)
    target=Path(__file__).parent if args.write else args.folder
    if args.write:
        assert args.full, 'Only publish complete checks'
    (target/'checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    (target/'results.csv').write_bytes(results)
    print('Trial/label agreement, exact rows, max final error (mm)')
    for key in ['native_vs_release','chrome_vs_release','chrome_vs_native']:
        row=report[key]
        print(key,row['tested'],row['matches'],row['exact_evaluator_records'],row['max_absolute_deltas'].get('max_error_mm',0))
    print('Chrome steps',report['chrome_steps'],'command checks',report['same_inputs']['steps'])
