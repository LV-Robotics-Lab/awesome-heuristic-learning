"""Extract the 74 referenced routing datasets from the two benchmark sites."""
import csv
import gzip
import json
import re
import subprocess
import sys
import tarfile
from hashlib import sha256
from pathlib import Path

work = Path(sys.argv[1]).resolve()
lab = Path(__file__).resolve().parents[2] / 'docs/lab/kori-routes'
pins = {
    'ALL_tsp.tar.gz':'0b0b9a2958ea0ac7c854bf2589b37b76b38b27bca04815d86489e4d76fa3ac61',
    '5.7z':'985cc2a416155655d23dc15a349ac5b6ffd06ea9b3112e6a3342d7d405419da0',
    '12.7z':'57100678091539d5d2326ecc12ec00a9ef18758e9a8953cbbd7f17c99ce24247'
}
for filename, pin in pins.items():
    assert sha256((work/filename).read_bytes()).hexdigest() == pin,filename

tsp_ref = (work/'TSP-BEST.html').read_text(encoding='latin1')
cvrp_ref = (work/'instances.html').read_text().replace('{,}','')
docs={}
with tarfile.open(work/'ALL_tsp.tar.gz') as tar:
    for file in tar:
        if file.name.endswith('.tsp.gz'):
            docs[file.name[:-7]] = gzip.decompress(tar.extractfile(file).read()).decode('latin1')

def scalar(s,k):
    return re.search(r'^\s*'+k+r'\s*:\s*(\S+)',s,re.M)[1]

def read(task, name, reference):
    if task=='tsp':
        raw=docs[name]
        fleet=1
        capacity=0
        official=int(re.search(r'\b'+name+r'\s*:\s*(\d+)',tsp_ref,re.I)[1])
        source=name+'.tsp.gz'
    else:
        key='5.7z' if name.startswith('B-') else '12.7z'
        raw=subprocess.check_output(['bsdtar','-xOf',str(work/key),name+'.vrp']).decode('latin1')
        fleet=int(name.split('-k')[-1])
        capacity=int(scalar(raw,'CAPACITY'))
        line=next(x for x in cvrp_ref.split('</tr>') if re.search(r'\b'+name+r'\s*</a>',x))
        source=int(re.search(r'download/instance/(\d+)',line)[1])
        n,k,q,official=map(int,re.findall(r'\$(\d+)\$',line)[:4])
        assert (n,k,q)==(int(scalar(raw,'DIMENSION'))-1,fleet,capacity)
        assert re.search(r'>\s*yes\s*</span>',line)
    assert official==reference,(name,official,reference)
    assert scalar(raw,'EDGE_WEIGHT_TYPE')=='EUC_2D'
    dim=int(scalar(raw,'DIMENSION'))
    section=raw.split('NODE_COORD_SECTION')[1].strip().splitlines()[:dim]
    coords=[]
    for i,line in enumerate(section):
        index,x,y=map(float,line.split())
        assert index==i+1
        coords.append([int(v) if v.is_integer() else v for v in [x,y]])
    assert len(coords)==dim
    if task=='cvrp':
        demands=raw.split('DEMAND_SECTION')[1].strip().splitlines()[:dim]
        assert len(demands)==dim
        for i,line in enumerate(demands):
            index,item=map(int,line.split())
            assert index==i+1 and 0<=item<=capacity
            coords[i].append(item)
        assert raw.split('DEPOT_SECTION')[1].split()[:2]==['1','-1'] and coords[0][2]==0
    return dict(name=name,source=source,fleet=fleet,capacity=capacity,optimum=official,points=coords)

data={}
for task,size in [('cvrp',47),('tsp',27)]:
    data[task]={}
    for row in csv.DictReader((lab/(task+'.csv')).open()):
        name=row['name']
        if name not in data[task]:
            data[task][name]=read(task,name,int(row['optimum']))
        assert data[task][name]['optimum']==int(row['optimum'])
        if task=='tsp':
            assert len(data[task][name]['points'])==int(row['n'])
    assert len(data[task])==size
    print(task,size)
out=lab/'instances.json'
out.write_text(json.dumps(data,separators=(',',':'))+'\n')
print(sha256(out.read_bytes()).hexdigest())
