"""Pin both input sets, then run the untouched C++ release on every board."""
import csv
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys

REV='1eee18e784b768a96a762386da5f245502f4fa72'
KORF='e17d87a7058198e190fbc4e67700f1630c693280'
INPUT_HASH='bf5f8b5259291e0138d919edde231beaddc18e3cd4dde60d692329ece1beeddb'
HERE=Path(__file__).resolve().parent
SITE=HERE.parents[1]/'docs/lab/kori-puzzle15'

def prepare(project,work):
    work.mkdir(parents=True,exist_ok=True)
    SITE.mkdir(parents=True,exist_ok=True)
    def read(repo,revision,name):
        return subprocess.check_output(['git','-C',str(repo),'show',revision+':'+name])
    def source(name):
        return read(project,REV,'extensions/puzzle15/'+name)
    for name in ('solve.cpp','patterns.h','scores.csv','bench.py','check.py'):
        code=source(name)
        (work/name).write_bytes(code)
        if not name.endswith('.py'):
            (SITE/(name if name.endswith('.csv') else name+'.txt')).write_bytes(code)
    (SITE/'LICENSE.txt').write_bytes(read(project,REV,'LICENSE'))
    raw=read(work/'korf',KORF,'test_full.txt')
    assert sha256(raw).hexdigest()==INPUT_HASH
    (work/'test_full.txt').write_bytes(raw)
    subprocess.run([sys.executable,'-B','check.py'],cwd=work,check=True)
    current=Path.cwd()
    try:
        os.chdir(work)
        bench=runpy.run_path('bench.py')
        sets={key:list(bench['inputs'](key)) for key in ['korf','286954']}
    finally:
        os.chdir(current)
    for items in sets.values():
        assert len(items)==100 and all(bench['valid'](board) for board,_ in items)
    boards={'korf':[b for b,_ in sets['korf']],'generated':[b for b,_ in sets['286954']]}
    (SITE/'boards.json').write_text(json.dumps(boards,separators=(',',':'))+'\n')
    compiler=os.environ.get('CXX','c++')
    subprocess.run([compiler,'-std=c++17','-O3','solve.cpp','-o','solve'],cwd=work,check=True)
    refs={(r['split'],int(r['id']),int(r['mode'])):r for r in csv.DictReader((work/'scores.csv').read_text().splitlines())}
    assert len(refs)==600
    runs=[]
    for version in (1,2,4):
        items=[(key,i+1,b,l) for key,rows in sets.items() for i,(b,l) in enumerate(rows)]
        result=subprocess.run(['./solve',str(version),'4000000'],input=''.join(' '.join(map(str,b))+'\n' for _,_,b,_ in items),
            cwd=work,text=True,capture_output=True,check=True)
        scores=result.stdout.strip().splitlines()
        assert len(scores)==200
        for (key,i,board,optimal),line in zip(items,scores):
            path,expanded,bound,_ms=line.split()
            r=refs[key,i,version]
            assert int(expanded)==int(r['expanded']) and int(bound)==int(r['bound']),(key,i,version,line,r)
            if path=='-':
                assert not r['steps'] and int(expanded)==4_000_000
            else:
                bench['check'](board,path)
                assert int(r['steps'])==len(path)
                if optimal is not None:assert len(path)==optimal==int(r['optimal'])
                else:assert path==r['moves']
            runs.append(['korf' if key=='korf' else 'generated',i,version,path,int(expanded),int(bound)])
        print('Mode',version,'solved',sum(r[3]!='-' for r in runs[-200:]),flush=True)
    report={'compiler':subprocess.check_output([compiler,'--version'],text=True).splitlines()[0],'runs':runs}
    (work/'native.json').write_text(json.dumps(report,separators=(',',':'))+'\n')

if __name__=='__main__':prepare(*(Path(arg).resolve() for arg in sys.argv[1:]))
