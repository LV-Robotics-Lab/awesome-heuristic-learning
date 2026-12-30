"""Build an evidence file from independently measured native and browser episodes."""
import argparse
import json
from pathlib import Path
from collections import Counter
from inputs import check, PINS, PIN, ARM


def read(path):
    return json.loads(path.read_bytes())


def high(a,b):
    assert len(a)==len(b)
    return max(abs(x-y) for x,y in zip(a,b))


def summary(row):
    result,obs=row['result'],row['record']
    assert obs['counts']['control']==obs['counts']['state']==round(result['seconds']/.02)
    assert obs['counts']['goal']==len(obs['goals'])==len(obs['arms'])
    assert obs['counts']['width']==len(obs['widths'])
    assert obs['counts']['run']==len(obs['durations'])
    return dict(success=result['success'],reason=result['reason'],seconds=round(result['seconds'],6),
                counts=obs['counts'],sha256=obs['hashes'],firstMaskBGRY=obs['first']['mask'],
                firstMeanRGB=[round(x,4) for x in obs['first']['mean']],
                firstRGB_sha256=obs['first']['sha'],
                kicks=[[name,time] for name,time,*_ in obs['kicks']],
                widthsBelow40mm=sum(value<.04 for arm,value in obs['widths']))


def pair(n,b):
    identity=lambda d: tuple(d['result'][k] for k in ['task','split','seed'])
    task,split,seed=identity(n)
    assert (task,split,seed)==identity(b) and split=='test' and 500<=seed<1000
    assert b['direct']['identical'] is True
    a,c=n['record'],b['record']
    op=b['trace']['ops']
    expected=dict(control='control',physics='state',judge='state',see='rgb',masks='rgb',
                  width='width',goal='goal',run='run')
    assert all(op.get(k,0)==c['counts'][v] for k,v in expected.items())
    assert op['result']==1 and sum(op.values())==b['trace']['operations']
    gap=high(a['initial'],c['initial'])
    # Same seed and initial sampling followed by 600 physical settling steps.
    assert gap<1e-5,(task,seed,gap)
    shared=b.get('shared')
    if shared:
        assert shared['goals']==c['counts']['goal'] and shared['requests']==c['counts']['run']
        assert shared['rgb']==c['counts']['rgb'] and shared['width']==c['counts']['width']
        assert all(shared[k]<1e-12 for k in ['maxPositionM','maxRotationElement','maxOpeningM','maxRequestS'])
    return dict(task=task,seed=seed,native=summary(n),chrome=summary(b),
                directCompileEqualsStepped=True,operationCounts=op,checkpoint=b['trace']['stop'],
                nativeOnChromeInputs=shared,maxAbsSettledQpos=gap,
                sameArmSequence=a['arms']==c['arms'],
                verdictAgrees=n['result']['success']==b['result']['success'])


def scans(folder):
    file=folder/'native.jsonl'
    source=read(folder/'native-versions.json')
    assert source['commit']==PIN
    groups={}
    for text in file.read_text().splitlines():
        row=json.loads(text)
        group=groups.setdefault(row['task'],{})
        assert row['split']=='test' and 500<=row['seed']<1000 and row['seed'] not in group
        group[row['seed']]=row
    checks={}
    for task,items in sorted(groups.items()):
        assert list(sorted(items))==list(range(min(items),max(items)+1))
        checks[task]=dict(inclusiveSeeds=[min(items),max(items)],total=len(items),
                          verdicts=dict(Counter(r['reason'] for r in items.values())),
                          failures=[s for s,r in sorted(items.items()) if not r['success']])
    return source,checks,groups


def main():
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('source',type=Path)
    args.add_argument('pairs',type=Path)
    args.add_argument('trials',type=Path)
    args.add_argument('output',type=Path)
    opts=args.parse_args()
    check(opts.source)
    meta=read(opts.pairs/'versions.json')
    assert meta['files']['policy.py.txt']==[4999,PINS['policy.py']]
    assert meta['commit']==PIN
    source,scan,groups=scans(opts.trials)
    rows=[]
    for f in sorted(opts.pairs.glob('*.browser.json')):
        n=read(f.with_name(f.name.replace('.browser.json','.native.json')))
        r=pair(n,read(f))
        prior=groups.get(r['task'],{}).get(r['seed'])
        if prior:
            ref=r['native']
            for k in ('seconds','success','reason'):
                assert prior[k]==ref[k],(r['task'],r['seed'],k,prior[k],ref[k])
        rows.append(r)
    assert {r['task'] for r in rows if r['seed']==500}=={'letters','letters_push','earbuds','cube','markers'}
    shared=[r['nativeOnChromeInputs'] for r in rows if r['nativeOnChromeInputs']]
    metrics={k:sum(r[k] for r in shared) for k in ['rgb','width','goals','requests']}
    metrics.update({k:max((r[k] for r in shared),default=None) for k in
                    ['maxPositionM','maxRotationElement','maxOpeningM','maxRequestS']})
    report=dict(upstream='https://github.com/weivwang/camera-only-arms/tree/'+PIN,
                arm='https://github.com/google-deepmind/mujoco_menagerie/tree/'+ARM+'/agilex_piper',
                sourceSHA256=PINS['policy.py'],policyBytes=4999,native=source,browser=meta,
                nativeScan=scan,paired=len(rows),sameVerdicts=sum(r['verdictAgrees'] for r in rows),
                commonInputPairs=len(shared),commonInput=metrics,cases=rows)
    opts.output.write_text(json.dumps(report,indent=2,sort_keys=True,allow_nan=False)+'\n')
    print('Paired',len(rows),'agree',report['sameVerdicts'],'common inputs',len(shared),metrics)
    for r in rows:
        print(r['task'],r['seed'],*(str(r[k]['success'])+'@'+str(r[k]['seconds']) for k in ('native','chrome')))


if __name__=='__main__':
    main()
