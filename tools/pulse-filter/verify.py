"""Build the offline MIT source bundle. Check every input and output in order."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import shutil
import struct
import sys

here=Path(__file__).resolve().parent
web=here.parents[1]/'docs/lab/pulse-filter'
rev='1ef369e8500738d950e950fcf8334e5e3442f512'
files=['sensor/generate.py','sensor/policy.py','sensor/baseline.py',
       'denoise/control/signals.py','denoise/seed/policy.py']+[
       f'denoise/submissions/{name}.py' for name in 'WXYZRSTU']


def verify(repo,reference=None):
    base=repo/'examples'
    source={k:(base/k).read_text() for k in files}
    hashes={k:hashlib.sha256((base/k).read_bytes()).hexdigest() for k in files}
    archive=web/'source.json'
    if archive.exists():assert source==json.loads(archive.read_text()),'Wrong upstream revision'
    archive.write_text(json.dumps(source,indent=2,ensure_ascii=False)+'\n')
    shutil.copyfile(repo/'LICENSE',web/'LICENSE')
    ns={'__name__':'tester'}
    exec((web/'trace.py.txt').read_text(),ns)
    pp=json.loads(ns['prepare'](json.dumps(source)))
    scoring=runpy.run_path(str(base/'sensor/evaluate.py'))['score']
    scores=json.loads((base/'sensor/scores.json').read_text())
    final=json.loads((base/'denoise/scores.json').read_text())
    results={'revision':rev,'sha256':hashes,'python':sys.version.split()[0],'scores':{}}
    count=0
    wire=bytearray()
    for name in ['sensor/policy.py','sensor/baseline.py','denoise/seed/policy.py']+[
            'denoise/submissions/'+x+'.py' for x in 'UXRSTWYZ']:
        detect=name.startswith('sensor/')
        original=ns['_source'](source[name])['Detector' if detect else 'Filter']
        for group,rows in ns['data'].items():
            kind,split=group.split('/')
            if detect!=(kind=='detect'):continue
            # The authors evaluated only two selected revisions and the baseline
            # on the holdout. Keep the other candidates on the fit/dev splits.
            part=name.rsplit('/',1)[1].removesuffix('.py')
            if split=='holdout' and part not in ('policy','X','U'):continue
            stats={'records':len(rows),'samples':0}
            mae=0.
            digest=hashlib.sha256()
            sample=[]
            for i,row in enumerate(rows):
                baseline=original()
                observer,cls=ns['programs'][name]
                observed=cls()
                for t,x in enumerate(row['x']):
                    y=baseline.step(x)
                    yy,events=observer.step(observed,x)
                    assert y==yy and type(y)==type(yy)
                    assert events[0][1]=='step' and all(e[1].startswith('step') for e in events)
                    digest.update(struct.pack('<id',x,float(y)))
                    if not detect:
                        mae+=abs(y-row['y'][t])
                        if reference:wire.extend(struct.pack('<idd',x,row['y'][t],float(y)))
                    if i==0 and t in (0,100,len(row['x'])-1):
                        sample.append([t,x,y])
                stats['samples']+=len(row['x'])
                count+=len(row['x'])
            if detect:
                metrics,records=scoring(rows,original)
                for k,v in metrics.items():
                    assert v==scores[split][part][k],(name,split,k,v,scores[split][part])
                stats.update(metrics)
                stats['example']=next((r for r in records if r['case'].endswith('00-1')),None)
            else:
                stats['mae']=mae/stats['samples']
                if split=='holdout':
                    target=final['holdout'][{'policy':'seed','X':'r1-X','U':'r2-U'}[part]]['mae']
                    assert abs(target-stats['mae'])<1e-9
                if split=='dev' and part!='policy':
                    target=final['r1' if part in 'WXYZ' else 'r2']['metrics'][part]['mae']
                    assert abs(target-stats['mae'])<1e-9
            stats['firstRecord']=sample
            stats['sha256']=digest.hexdigest()
            results['scores'][name+'#'+split]=stats
            print(name,split,stats.get('f1',stats.get('mae')),flush=True)
    if reference:reference.write_bytes(wire)
    results['matched']=count
    (here/'verified.json').write_text(json.dumps(results,indent=2)+'\n')
    print('observations',count)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('upstream',type=Path)
    p.add_argument('--reference',type=Path,help='Local binary comparison file outside the site')
    args=p.parse_args()
    verify(args.upstream.resolve(),args.reference)
