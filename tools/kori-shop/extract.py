"""Pin the numerical input separately from the author's experiment table."""
from hashlib import sha256
import csv
import json
from pathlib import Path
import re
import subprocess
import sys

REV='1eee18e784b768a96a762386da5f245502f4fa72'
HASH='7f36d103332f94cfdeb76358e40927a57cfa7a426ebeaabd4de666350c69f028'
HERE=Path(__file__).resolve().parent
SITE=HERE.parents[1]/'docs/lab/kori-shop'

def extract(repo,file):
    def read(name):
        return subprocess.check_output(['git','-C',str(repo),'show',REV+':'+name])
    data=file.read_bytes()
    assert sha256(data).hexdigest()==HASH
    rows=data.decode('ascii').splitlines()
    records={}
    for i,s in enumerate(rows):
        match=re.fullmatch(r'\s*instance\s+([a-z]+[0-9]+)\s*',s)
        if not match:continue
        name=match[1]
        pos=next(n for n in range(i+1,i+13) if re.fullmatch(r'\s*\d+\s+\d+\s*',rows[n]))
        j,m=map(int,rows[pos].split())
        pairs=[]
        for line in rows[pos+1:pos+1+j]:
            values=list(map(int,line.split()))
            assert len(values)==2*m and sorted(values[::2])==list(range(m)),(name,values)
            assert min(values[1::2])>=0
            pairs.extend(values)
        assert name not in records
        records[name]=[j,m,*pairs]
    csv_bytes=read('extensions/optimization/shop.csv')
    refs=list(csv.DictReader(csv_bytes.decode().splitlines()))
    assert len(records)==82 and len(refs)==984
    assert set(records)=={r['instance'] for r in refs}
    assert len({(r['instance'],r['seed'],r['mode']) for r in refs})==984
    assert set(int(r['seed']) for r in refs)=={8191,16381,32771}
    assert set(int(r['mode']) for r in refs)=={1,2,3,6}
    assert all(r['candidates']=='16384' for r in refs)
    SITE.mkdir(parents=True,exist_ok=True)
    (SITE/'instances.json').write_text(json.dumps(records,separators=(',',':'))+'\n')
    (SITE/'shop.csv').write_bytes(csv_bytes)
    (SITE/'shop.cpp.txt').write_bytes(read('extensions/optimization/shop.cpp'))
    (SITE/'LICENSE.txt').write_bytes(read('LICENSE'))
    print(len(records),'instances',sum(v[0]*v[1] for v in records.values()),'operations')
    print('Maximum dimensions',max(v[0] for v in records.values()),max(v[1] for v in records.values()))
    for name,(j,m,*pairs) in records.items():
        seq=pairs[::2]
        split=next((k for k in range(m//3,m-m//3+1) if all(set(seq[a*m:a*m+k])==set(seq[:k]) for a in range(j))),0)
        if split or name=='ft06':
            print(name,j,m,split,[(r['mode'],r['initial'],r['cost'],r['ub']) for r in refs if r['instance']==name and r['seed']=='8191'])

if __name__=='__main__':
    extract(Path(sys.argv[1]),Path(sys.argv[2]))
