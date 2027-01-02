"""Verify the archived browser outputs with C++ using just their timing cutoffs."""
from hashlib import sha256
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys

root=Path(__file__).resolve().parent
lab=root.parents[1]/'docs/lab/kori-falkenauer'
report=json.loads((root/'verified.json').read_text())
data=json.loads((lab/'instances.json').read_text())
work=Path(sys.argv[1]).resolve()
work.mkdir(parents=True,exist_ok=True)
os.chdir(work)
for path,digest in report['pins'].items():
    assert sha256((lab/path).read_bytes()).hexdigest()==digest
for filename in ('pack.cpp','repair.hpp'):
    shutil.copyfile(lab/(filename+'.txt'),filename)
inputs=[]
cuts=[]
for row in report['rows']:
    name=row['name']
    cap,_,items=data[name]
    inputs.append(' '.join(map(str,[name,cap,len(items),*items])))
    cuts.extend(map(str,row['positive_deadline_checks']))
Path('cutoffs.txt').write_text('\n'.join(cuts)+'\n')
compiler=os.environ.get('CXX','clang++')
subprocess.run([compiler,'-std=c++17','-O3','-I.',str(root/'aligned.cpp'),'-o','fixed'],check=True)
text=subprocess.run(['./fixed','85','2'],input='\n'.join(inputs)+'\n',check=True,
                    text=True,capture_output=True).stdout
ordered=[]
for line in text.splitlines():
    name,method,n,attempts,_,*groups=line.split()
    cap,_,items=data[name]
    bins=[list(map(int,r[:-1].split(','))) for r in groups]
    assert len(bins)==int(n) and sorted(x for b in bins for x in b)==sorted(items)
    assert all(0<sum(b)<=cap for b in bins)
    ordered.append([(name,method),[int(n),int(attempts),groups]])
assert len(ordered)==report['matched_ordered_bins_and_attempts']
assert sha256(json.dumps(ordered).encode()).hexdigest()==report['ordered_sha256']
print('Matched',len(ordered),'ordered packings and attempt counts')
