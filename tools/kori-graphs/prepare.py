"""Normalize undirected DIMACS adjacency and pin the release independently."""
from hashlib import sha256
from pathlib import Path
import csv
import io
import json
import subprocess
import sys
import tarfile

REV='1eee18e784b768a96a762386da5f245502f4fa72'
NP='258af6d9bb872fc4cc10d88f0ba034fcf9ed303a'
COLOR='https://mat.tepper.cmu.edu/COLOR/instances/instances.tar'
COLOR_HASH='cf71468f3d56f9d6871c7d59e54d2b9661c26e27cb4555d318062775b98fa388'
HERE=Path(__file__).resolve().parent
SITE=HERE.parents[1]/'docs/lab/kori-graphs'
SOURCES=['color.cpp','board.hpp','orbit.hpp','partial.hpp','search.cpp','band.hpp']
SEEDS=[137,353,701]
MODES={'color':[0,1,6],'clique':[0,1,4,3]}
def digest(data):
    return sha256(data).hexdigest()

def shape(header):
    p,kind,n,m=next(line.split() for line in header.splitlines() if line.startswith(b'p '))
    assert p==b'p' and kind in (b'edge',b'edges',b'col')
    return int(n),int(m)

def unpack(raw,binary):
    if binary:
        head,tail=raw.split(b'\n',1)
        size=int(head)
        n,m=shape(tail[:size])
        bits=tail[size:]
        k=0
        for i in range(n):
            k+=1+i//8
            assert bits[k-1] & (255>>(i%8))==0
        assert len(bits)==k
    else:
        n,m=shape(raw)
        starts=[sum(i//8+1 for i in range(j)) for j in range(n+1)]
        bits=bytearray(starts[-1])
        for line in raw.splitlines():
            if not line.startswith(b'e '):continue
            x,y=sorted(int(z)-1 for z in line.split()[1:])
            assert 0<=x<y<n
            bits[starts[y]+x//8]|=128>>(x%8)
    edges=sum(i.bit_count() for i in bits)
    assert m in (edges,2*edges),(n,m,edges)
    return n,edges,bits

def get(repo,rev,name):
    return subprocess.check_output(['git','-C',str(repo),'show',rev+':'+name])

def prepare(project,work):
    SITE.mkdir(parents=True,exist_ok=True)
    (SITE/'LICENSE.txt').write_bytes(get(project,REV,'LICENSE'))
    for name in SOURCES+['check.py','clique.csv','color.csv','shop.csv','cover.csv','cut.csv','facility.csv']:
        raw=get(project,REV,'extensions/optimization/'+name)
        (work/name).write_bytes(raw)
        if name in SOURCES:
            (SITE/(name+'.txt')).write_bytes(raw)
        elif name in ['clique.csv','color.csv']:
            (SITE/name).write_bytes(raw)
    subprocess.run([sys.executable,'-B','check.py'],cwd=work,check=True)
    archive=(work/'instances.tar').read_bytes()
    assert digest(archive)==COLOR_HASH
    graphs={}
    payload=bytearray()
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        for task,modes in MODES.items():
            rows=list(csv.DictReader((work/(task+'.csv')).read_text().splitlines()))
            key='name' if task=='color' else 'instance'
            cases=list(dict.fromkeys(row[key] for row in rows))
            assert len(cases)==(44 if task=='color' else 34)
            for name in cases:
                selected=[row for row in rows if row[key]==name]
                assert sorted((int(r['mode']),int(r['seed'])) for r in selected)==sorted((m,s) for m in modes for s in SEEDS)
                if task=='color':
                    f=next(name+suffix for suffix in ['.col','.col.b'] if name+suffix in tar.getnames())
                    raw=tar.extractfile(f).read()
                else:
                    f='instances/clique/DIMACS_cliques/'+name+'.clq.b'
                    raw=get(work/'np',NP,f)
                n,m,packed=unpack(raw,f.endswith('.b'))
                if task=='color':
                    assert all((int(r['n']),int(r['edges']))==(n,m) for r in selected),name
                if name.startswith('queen'):
                    size=int(name.split('_')[-1])
                    assert n==size**2
                    for i,j in enumerate_rows(n,packed):
                        a=abs(i//size-j//size);b=abs(i%size-j%size)
                        assert a==0 or b==0 or a==b
                assert name not in graphs
                graphs[name]=dict(task=task,n=n,m=m,offset=len(payload),length=len(packed),file=f,sourceHash=digest(raw))
                payload.extend(packed)
    (SITE/'adjacency.bin').write_bytes(payload)
    (SITE/'graphs.json').write_text(json.dumps(graphs,indent=2)+'\n')
    print(len(graphs),'graphs',len(payload),'bytes',digest(payload))

def enumerate_rows(n,bits):
    start=0
    for i in range(n):
        for j in range(i):
            if bits[start+j//8]&(128>>(j%8)):yield i,j
        start+=1+i//8

if __name__=='__main__':
    prepare(*(Path(i).resolve() for i in sys.argv[1:]))
