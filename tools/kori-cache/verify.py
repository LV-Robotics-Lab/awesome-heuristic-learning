"""Compare the web module to each get() in the pinned author's C++ program."""
import csv
import gzip
import json
import hashlib
from pathlib import Path
import struct
import subprocess as sp
import sys
from tempfile import TemporaryDirectory

HERE=Path(__file__).resolve().parent
MOD=HERE.parents[1]/'docs/lab/kori-cache'
source=Path(sys.argv[1])
trace=Path(sys.argv[2]).resolve()
buf=trace.read_bytes()
ids=struct.unpack('>6015I',gzip.decompress(buf))
native=struct.pack('=6015I',*ids)
def digest(b):
    return hashlib.sha256(b).hexdigest()
def run(args):
    return sp.check_output(args,input=native).decode().splitlines()
def change(file,old,new):
    s=file.read_text()
    assert s.count(old)==1
    file.write_text(s.replace(old,new))

extra=r"""
template<class T> void inspect(int cap,const char *name,const vector<Key> &ids){
    T f(cap); ARC arc(cap);
    cout.precision(17);
    for(Key x : ids){
        victim=arcVictim=-1;
        bool h=f.get(x),a=arc.get(x); auto &r=f.m.at(x);
        cout<<cap<<' '<<name<<' '<<x<<' '<<int(h)<<' '<<victim<<' '<<r.heat<<' '<<r.rank<<' '<<int(a)<<' '<<arcVictim<<' '<<arc.p<<'\n';
    }
}
int main(){
    vector<Key> ids;Key x;while(fread(&x,4,1,stdin))ids.push_back(x);
    for(int c : {500,1000,2000}){
        inspect<Decay>(c,"decay",ids);inspect<Blend>(c,"blend",ids);
    }
}
"""
scores=[r for r in csv.DictReader((source/'scores.csv').read_text().splitlines()) if r['trace']=='glimpse']
result={'source':'koriyoshi2041/heuristic-learning-experiments@1eee18e784b768a96a762386da5f245502f4fa72/extensions/cache',
        'data':'cache2k/cache2k-benchmark@738948d580e757377e755f0c3bfa2ac8f818ffcd',
        'gzipSHA256':digest(buf),'uint32beSHA256':digest(gzip.decompress(buf)),'requests':len(ids),'blocks':len(set(ids)),
        'cppSHA256':{},'runtime':sp.check_output(['node','-v'],text=True).strip()}
with TemporaryDirectory() as temp:
    root=Path(temp)
    for f in ['v2.hpp','blend.hpp','cache.cpp']:
        b=(source/f).read_bytes()
        assert b==(MOD/(f+'.txt')).read_bytes()
        result['cppSHA256'][f]=digest(b)
        (root/f).write_bytes(b)
    cpp=root/'cache.cpp'
    binary=root/'run'
    build=['c++','-std=c++17','-O2',cpp,'-o',binary]
    sp.check_call(build)
    totals=list(csv.DictReader(run([binary,'500','1000','2000'])))
    for a,b in zip(scores,totals,strict=True):
        assert all(a[k]==v for k,v in b.items())
    result['authorCppMisses']=[{k:int(v) for k,v in t.items()} for t in totals]
    # Record decisions without changing update logic, operation order or inputs.
    change(cpp,'struct ARC{','int victim=-1,arcVictim=-1;\nstruct ARC{')
    change(cpp,'void drop(int k){','void drop(int k){if(k<2)arcVictim=L[k].front();')
    for h in ['v2.hpp','blend.hpp']:
        change(root/h,'q.erase(q.begin());','victim=y;q.erase(q.begin());')
    cpp.write_text(cpp.read_text().split('int main(')[0]+extra)
    sp.check_call(build)
    lines=run([binary])
    web=json.loads(sp.check_output(['node',HERE/'check.mjs',trace]))
    assert len(lines)==len(web)==len(ids)*6
    result['webVsCpp']=[]
    for i in range(0,len(lines),len(ids)):
        cap,rule=web[i][:2]
        count=hits=arc=split=0
        diff=[0.,0.,0.]
        for j in range(i,i+len(ids)):
            row=lines[j].split()
            arr=web[j]
            assert all(str(arr[k])==row[k] for k in (0,1,2,3,4,7,8)),(j,row,arr)
            for a,k in enumerate((5,6,9)):
                diff[a]=max(diff[a],abs(arr[k]-float(row[k])))
            count+=1
            hits+=arr[3]
            arc+=arr[7]
            split+=arr[3]!=arr[7]
        assert diff[0]<1e-12 and diff[1]<1e-9 and diff[2]<1e-12
        result['webVsCpp'].append(dict(slots=cap,rule=rule,misses=count-hits,arcMisses=count-arc,
            hitAndEvictionMatchesBothPolicies=count,disagreeingHitOutcomesAgainstARC=split,
            maxAbsDiff=dict(zip(('heat','rank','arcTarget'),diff))))
(HERE/'verified.json').write_text(json.dumps(result,indent=2)+'\n')
print('Verified',len(web),'paired reads')
