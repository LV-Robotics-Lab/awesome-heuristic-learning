"""Audit objectives from memberships and bitsets, then summarize three executions."""
from collections import Counter
import csv
from hashlib import sha256
import json
import os
from pathlib import Path
from statistics import mean
import subprocess
import sys
from data import parse,unpack,root,lab

work=Path(sys.argv[1]).resolve()
browser=json.loads((work/'browser.json').read_text())
for file,digest in browser['pins'].items():assert sha256((lab/file).read_bytes()).hexdigest()==digest
problems=json.loads((lab/'problems.json').read_text())
def key(row):return row['task'],row['id'],int(row['mode']),int(row['seed'])
runs={name:{key(r):r for r in rows} for name,rows in [('browser',browser.pop('rows')),
      ('cpu',json.loads((work/'cpu.json').read_text())),('fixed',json.loads((work/'fixed.json').read_text()))]}
assert all(len(xs)==564 for xs in runs.values())
report={**browser,'native_compiler':subprocess.check_output([os.environ.get('CXX','clang++'),'--version'],text=True).splitlines()[0],
        'timing':'Browser monotonic milliseconds, independent native CPU milliseconds, aligned native cutoff replay.',
        'modes':{},'covered_source_lines':{},'observations':{},'matched_ordered_solutions_and_counters':{},
        'case_columns':['case','seed','mode','published','reference','browser','cpu','browser_deadline_passes','browser_ms','cpu_ms']}
all_rows=[]
for task,configs in problems.items():
    ratings={}
    table=list(csv.DictReader((lab/(task+'.csv')).open()))
    tests=[r for k,r in runs['browser'].items() if k[0]==task]
    assert len(tests)==len(table)
    report['covered_source_lines'][task]=sorted({x for r in tests for x in r['stops']})
    report['observations'][task]=dict(sum((Counter(r['stat']) for r in tests),Counter()))
    for name,info in configs.items():
        blob=(lab/'input'/(name+'.bin')).read_bytes()
        assert sha256(blob).hexdigest()==info['sha256']
        score=parse(task,unpack(task,blob))
        for r in table:
            if r['name']!=name:continue
            k=task,name,int(r['mode']),int(r['seed'])
            val=score(r['sets' if task=='cover' else 'bits'])
            assert val==int(r['cost' if task=='cover' else 'cut'])==info['archive'][r['seed']+'_'+r['mode']]
            for rows in runs.values():assert score(rows[k]['solution'])==rows[k]['metrics'][0]
            b,c,f=[runs[h][k] for h in ('browser','cpu','fixed')]
            assert b['solution']==f['solution'] and b['metrics']==f['metrics'],k
            row=[name,k[3],k[2],val,info['reference'],b['metrics'][0],c['metrics'][0],b['threshold'],b['ms'],c['ms']]
            all_rows.append(row)
            ratings.setdefault(k[2],[]).append(row)
    report['matched_ordered_solutions_and_counters'][task]=len(tests)
    report['modes'][task]={}
    for mode,rows in sorted(ratings.items()):
        result={'trials':len(rows)}
        for label,i in [('published',3),('browser',5),('native_cpu',6)]:
            result[label]={'reference_hits':sum(r[i]==r[4] for r in rows),
              'mean_gap_percent':round(mean((r[i]/r[4]-1)*(100 if task=='cover' else -100) for r in rows),5)}
        report['modes'][task][mode]=result
print(json.dumps(report['modes'],indent=2))
report['aligned_sha256']=sha256(json.dumps([(k,v['metrics'],v['solution']) for k,v in sorted(runs['browser'].items())]).encode()).hexdigest()
report['cases']=all_rows
(root/'verified.json').write_text(json.dumps(report,indent=2).rsplit('"cases":',1)[0]+'"cases": [\n    '+
    ',\n    '.join(json.dumps(row) for row in all_rows)+'\n  ]\n}\n')
