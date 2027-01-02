"""Pin known solutions against every parsed problem, preserving edge and row order."""
from array import array
from collections import defaultdict
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parent
lab=root.parents[1]/'docs/lab/kori-sets'
source={'cover':'https://people.brunel.ac.uk/~mastjjb/jeb/orlib/files/',
        'cut':'https://raw.githubusercontent.com/NicolasBoumal/maxcut/cd9393800f7f729fbff409555f575f70e8e27ef9/Gset/'}
def parse(task,v):
    n,m=v[:2]
    if task=='cut':
        assert len(v)==m*3+2
        edges=list(zip(v[2::3],v[3::3],v[4::3]))
        assert all(i!=j and 1<=min(i,j)<=max(i,j)<=n and w in (-1,1) for i,j,w in edges)
        def score(x):
            assert len(x)==n and set(x)<=set('01')
            return sum(w for i,j,w in edges if x[i-1]!=x[j-1])
    else:
        fees=v[2:2+m]
        off=2+m
        cols=[[] for _ in range(m)]
        for i in range(n):
            k=v[off];off+=1
            row=v[off:off+k]
            assert len(set(row))==k and row and min(row)>=1 and max(row)<=m
            for j in row:cols[j-1].append(i)
            off+=k
        assert off==len(v)
        def score(x):
            chosen=list(map(int,x.split()))
            assert len(set(chosen))==len(chosen) and 0<=min(chosen)<=max(chosen)<m
            assert len({i for j in chosen for i in cols[j]})==n
            return sum(fees[j] for j in chosen)
    return score

# U16 words with delta coding only within cover rows. Negative differences
# wrap modulo 65536, reserving no sentinel in the cover format.
def pack(task,values):
    v=list(values)
    if task=='cover':
        p=2+v[1]
        for i in range(v[0]):
            k=v[p];p+=1
            for j in range(p+k-1,p,-1):v[j]=(v[j]-v[j-1])%65536
            p+=k
    else:
        for j in range(4,len(v),3):v[j]%=65536
    words=array('H',v)
    if sys.byteorder!='little':words.byteswap()
    return gzip.compress(words.tobytes(),compresslevel=6,mtime=0)

def unpack(task,blob):
    words=array('H')
    words.frombytes(gzip.decompress(blob))
    if sys.byteorder!='little':words.byteswap()
    v=words.tolist()
    if task=='cover':
        p=2+v[1]
        for i in range(v[0]):
            k=v[p];p+=1
            for j in range(p+1,p+k):v[j]=(v[j]+v[j-1])%65536
            p+=k
    else:
        for j in range(4,len(v),3):
            if v[j]==65535:v[j]=-1
    return v

def prepare(work):
    (work/'raw').mkdir(parents=True,exist_ok=True)
    (lab/'input').mkdir(exist_ok=True)
    manifest={}
    for task in ['cover','cut']:
        metric,ref,field=('cost','opt','sets') if task=='cover' else ('cut','ref','bits')
        tab=defaultdict(list)
        for row in csv.DictReader((lab/(task+'.csv')).open()):
            tab[row['name']].append(row)
        manifest[task]={}
        for name,rows in tab.items():
            path=work/'raw'/name
            if not path.exists():
                subprocess.run(['curl','--fail','--location','--retry','2',source[task]+name+('.txt' if task=='cover' else ''),'-o',str(path)],check=True)
            raw=path.read_bytes()
            values=list(map(int,raw.split()))
            score=parse(task,values)
            payload=pack(task,values)
            assert unpack(task,payload)==values
            archive={}
            for r in rows:
                value=score(r[field])
                assert value==int(r[metric]),(name,r['mode'],r['seed'],value,r[metric])
                archive[r['seed']+'_'+r['mode']]=value
            assert len(archive)==len(rows)==(12 if task=='cover' else 20)
            assert len(set(r[ref] for r in rows))==1
            (lab/'input'/(name+'.bin')).write_bytes(payload)
            manifest[task][name]={'raw':sha256(raw).hexdigest(),'sha256':sha256(payload).hexdigest(),
                                  'reference':int(rows[0][ref]),'archive':archive}
        print(task,len(tab),'verified',sum(map(len,tab.values())))
    blob=(json.dumps(manifest,separators=(',',':'))+'\n').encode()
    (lab/'problems.json').write_bytes(blob)
    print('problems.json',sha256(blob).hexdigest())

if __name__=='__main__':prepare(Path(sys.argv[1]).resolve())
