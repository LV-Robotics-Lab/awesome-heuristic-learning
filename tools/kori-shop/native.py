"""Run the untouched C++17 release without browser hooks or reference values."""
from pathlib import Path
import csv
import json
import os
import subprocess
import sys
from extract import SITE

def reference(work):
    compiler=os.environ.get('CXX','c++')
    kernel=work/'shop'
    kernel.with_suffix('.cpp').write_bytes((SITE/'shop.cpp.txt').read_bytes())
    subprocess.run([compiler,'-O3','-std=c++17',str(kernel.with_suffix('.cpp')),'-o',str(kernel)],check=True)
    data=json.loads((SITE/'instances.json').read_text())
    runs=[]
    differences=[]
    for i,row in enumerate(csv.DictReader((SITE/'shop.csv').read_text().splitlines())):
        name=row['instance']
        jobs,machines,*ops=data[name]
        res=subprocess.run([str(kernel),*(row[k] for k in ['mode','candidates','seed'])],
             input=' '.join(map(str,data[name]))+'\n',capture_output=True,text=True,check=True)
        lines=res.stdout.splitlines()
        summary=list(map(int,lines[0].split()))[:8]
        expected=[int(row[k]) for k in ('candidates','initial','cost','restarts','stuck','side','worse','better')]
        if summary!=expected:
            differences.append((name,row['mode'],row['seed'],summary,expected))
        starts=list(map(int,lines[1].split()))
        assert len(starts)==jobs*machines and min(starts)>=0
        end=[x+y for x,y in zip(starts,ops[1::2])]
        assert max(end)==summary[2]
        assert all(x%machines==0 or end[x-1]<=starts[x] for x in range(len(starts)))
        for m in range(machines):
            tasks=sorted((starts[x],end[x]) for x,v in enumerate(ops[::2]) if v==m)
            assert len(tasks)==jobs and all(a[1]<=b[0] for a,b in zip(tasks,tasks[1:]))
        saves=[list(map(int,line.split())) for line in res.stderr.splitlines() if line.strip()]
        assert saves[-1][1]==summary[2]
        runs.append([name,int(row['seed']),int(row['mode']),summary,starts,saves])
        if i%120==119:print(i+1,'runs checked',len(differences),'differences',flush=True)
    print(len(runs),'runs',len(differences),'differences',differences[:2],flush=True)
    report={'compiler':subprocess.check_output([compiler,'--version'],text=True).splitlines()[0],
            'differences':differences,'runs':runs}
    (work/'native.json').write_text(json.dumps(report,separators=(',',':'))+'\n')

if __name__=='__main__':reference(Path(sys.argv[1]))
