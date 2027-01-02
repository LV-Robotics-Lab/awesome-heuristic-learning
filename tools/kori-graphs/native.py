"""Run the original terminal programs, keeping CPU-clock outcomes separate."""
from pathlib import Path
import json
import csv
import subprocess
import os
import sys
from prepare import REV,SITE,HERE,MODES,enumerate_rows,digest

def native(work):
    data=(SITE/'adjacency.bin').read_bytes()
    dims=json.loads((SITE/'graphs.json').read_text())
    cpp=os.environ.get('CXX','c++')
    compiler=subprocess.check_output([cpp,'--version'],text=True).splitlines()[0]
    summary=dict(revision=REV,compiler=compiler,cliqueLAPACK='Accelerate' if sys.platform=='darwin' else 'System LAPACK',
        scope='Original C++ CLI, one process at a time, 150 ms color and 180 ms clique CPU targets. Reference hits vary with machine, clock and implementation.',
        adjacency=digest(data),results={})
    details=[]
    for task,modes in MODES.items():
        src='color.cpp' if task=='color' else 'search.cpp'
        libs=(['-framework','Accelerate'] if sys.platform=='darwin' else ['-llapack','-lblas']) if task=='clique' else []
        subprocess.run([cpp,'-O3','-std=c++17',src,*libs,'-o',task],cwd=work,check=True)
        rows=list(csv.DictReader((work/(task+'.csv')).read_text().splitlines()))
        runs={m:dict(runs=0,authorHits=0,hits=0,equalObjective=0,legal=0,rows=[]) for m in modes}
        summary['results'][task]=runs
        for name,d in dims.items():
            if d['task']!=task:continue
            n=d['n'];m=d['m'];offset=d['offset']
            bits=data[offset:offset+d['length']]
            head=f'{n} {m}\n'.encode()
            sample=head+(bits if task=='clique' else ''.join(f'{i} {j}\n' for i,j in enumerate_rows(n,bits)).encode())
            starts=[sum(i//8+1 for i in range(j)) for j in range(n+1)]
            for row in rows:
                if row.get('name',row.get('instance'))!=name:continue
                mode=int(row['mode']);seed=int(row['seed']);ref=int(row['ref'])
                r=runs[mode]
                out=subprocess.check_output(['./'+task,str(mode),str(seed),'150' if task=='color' else '180'],cwd=work,input=sample,timeout=10)
                values,solution=[list(map(int,line.split())) for line in out.decode().splitlines()]
                if task=='color':
                    initial,score,steps,restarts,us,lower=values
                    author=int(row['colors'])
                    assert len(solution)==n and min(solution)>=0 and max(solution)+1==score
                    assert all(solution[i]!=solution[j] for i,j in enumerate_rows(n,bits))
                else:
                    score,steps,restarts,us,spectral,eigenUs=values
                    author=int(row['size'])
                    assert len(set(solution))==len(solution)==score and min(solution)>0 and max(solution)<=n
                    assert all(bits[starts[i-1]+(j-1)//8]&(128>>((j-1)%8)) for i in solution for j in solution if i>j)
                assert us>=0
                r['runs']+=1;r['legal']+=1;r['hits']+=score==ref;r['authorHits']+=author==ref;r['equalObjective']+=score==author
                r['rows'].append([name,seed,score,author,ref,steps,restarts,us])
                details.append([name,mode,seed,values,solution])
            print(task,name,len(details),flush=True)
    (work/'native-details.json').write_text(json.dumps(details,separators=(',',':'))+'\n')
    summary['rowFields']=['name','seed','nativeObjective','publishedObjective','reference','steps','starts','cpu_us']
    with (HERE/'native.json').open('w') as f:
        f.write(json.dumps(summary,separators=(',',':'))+'\n')
    for task,runs in summary['results'].items():
        print(task,{m:{k:v for k,v in r.items() if k!='rows'} for m,r in runs.items()})
if __name__=='__main__':native(Path(sys.argv[1]).resolve())
