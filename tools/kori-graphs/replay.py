"""Feed the browser's observed cutoff decisions into independently compiled C++."""
import json
import os
from pathlib import Path
import subprocess
import sys
from prepare import REV, SITE, HERE, SOURCES, enumerate_rows

CLOCK='''
#include <cstdlib>
static int probes=0, warm=atoi(getenv("KG_WARM")), late=atoi(getenv("KG_LATE")), stop=atoi(getenv("KG_STOP"));
static clock_t recordedClock(){
    int i=++probes;
    if(stop && i>=stop)return KG_MS*1000;
    if(late && i>=late)return KG_MS*750+1;
    if(warm && i>=warm)return KG_MS*125;
    return 0;
}
'''

def replay(work):
    wasm=json.loads((HERE/'verified.json').read_text())
    assert wasm['revision']==REV and wasm['runs']==804
    data=(SITE/'adjacency.bin').read_bytes()
    dims=json.loads((SITE/'graphs.json').read_text())
    cpp=os.environ.get('CXX','c++')
    compiler=subprocess.check_output([cpp,'--version'],text=True).splitlines()[0]
    folder=work/'replay'
    folder.mkdir(exist_ok=True)
    for name in SOURCES:
        code=(SITE/(name+'.txt')).read_text().replace('clock()', 'recordedClock()')
        if name.endswith('.cpp'):
            code=code.replace('using namespace std;',CLOCK+'\nusing namespace std;')
            code=code.rstrip()[:-1]+'cout<<probes<<"\\n";\n}\n'
        (folder/name).write_text(code)
    out=dict(revision=REV,compiler=compiler,chrome=wasm['chrome'],scope='Original native source with only the clock replaced and its call count printed. Native LAPACK and libc++ run independently of browser CLAPACK and Emscripten. Compare final objectives, move counts, attempts and clock checks at matched cutoffs. No solution or heuristic parameters are copied from the browser.',results={})
    for task,modes in wasm['results'].items():
        src='color.cpp' if task=='color' else 'search.cpp'
        libs=(['-framework','Accelerate'] if sys.platform=='darwin' else ['-llapack','-lblas']) if task=='clique' else []
        ms='150' if task=='color' else '180'
        subprocess.run([cpp,'-O3','-std=c++17',src,'-DKG_MS='+ms,*libs,'-o',task],cwd=folder,check=True)
        results={mode:dict(runs=0,sameObjective=0,sameCounters=0,differences=[]) for mode in modes}
        out['results'][task]=results
        for name,d in dims.items():
            if d['task']!=task:continue
            n=d['n'];m=d['m'];offset=d['offset']
            bits=data[offset:offset+d['length']]
            sample=f'{n} {m}\n'.encode()+(bits if task=='clique' else ''.join(f'{i} {j}\n' for i,j in enumerate_rows(n,bits)).encode())
            for mode,record in modes.items():
                stats=results[mode]
                for row in record['rows']:
                    if row[0]!=name:continue
                    _,seed,score,_,_,_,steps,attempts,_,checks,warm,late,stop=row
                    env=dict(os.environ,KG_WARM=str(warm),KG_LATE=str(late),KG_STOP=str(stop))
                    ans=subprocess.check_output(['./'+task,mode,str(seed),ms],cwd=folder,input=sample,env=env,timeout=15)
                    values,witness,count=[list(map(int,line.split())) for line in ans.decode().splitlines()]
                    if task=='color':_,obj,moves,tries,*_=values
                    else:obj,moves,tries,*_=values
                    stats['runs']+=1
                    same=score==obj
                    exact=(steps,attempts,checks)==(moves,tries,count[0])
                    stats['sameObjective']+=same
                    stats['sameCounters']+=exact
                    if not (same and exact):
                        stats['differences'].append(dict(name=name,seed=seed,native=[obj,moves,tries,count[0]],browser=[score,steps,attempts,checks]))
            print(task,name,flush=True)
        print({m:(r['sameObjective'],r['sameCounters']) for m,r in results.items()},flush=True)
    (HERE/'replay.json').write_text(json.dumps(out,indent=2)+'\n')
if __name__=='__main__':replay(Path(sys.argv[1]).resolve())
