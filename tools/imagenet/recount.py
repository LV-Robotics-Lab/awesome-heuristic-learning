"""Recount the two released recognition experiments and match rows by photo."""
import argparse
import csv
import gzip
import hashlib
from pathlib import Path

SPLITS={'valid':50_000,'v2':10_000}
HASHES={
 '6.2':{'valid':'0ccfeedfd4147c048a358567c8ab23377b48acfa9a6b6f3e82d7f198c1c47050',
        'v2':'bc51b1e06630d6e8290add07c75e489a79cf02266a9e0ee03df625d674f0c1b7'},
 '6.3':{'valid':'d50124143070eeaaa50f1eab10cd4530b8b8b52d9e88eb427d98928a9b9099e5',
        'v2':'ddd34d9bd55f7ae5514308e4029f2618d9486a3b57407cd1152ea2cbb935db57'}}


def table(root,version,split):
    base=root / 'imagenet' / version / 'evaluation'
    file=base / f'{split}.csv.gz'
    assert hashlib.sha256(file.read_bytes()).hexdigest()==HASHES[version][split]
    with (base/'classes.csv').open() as f:
        classes={int(r['class_id']):r['wnid'] for r in csv.DictReader(f)}
    assert len(classes)==len(set(classes.values()))==1000
    out={}
    with gzip.open(file,'rt') as f:
        for r in csv.DictReader(f):
            key=r['filename']
            y=classes[int(r['true_class'])]
            pred=[classes[int(r['pred'+str(i)])] for i in range(1,6)]
            assert key not in out and len(set(pred))==5
            out[key]=(r['sha256'],y,pred)
    assert len(out)==SPLITS[split]
    return out


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('repository',type=Path)
    p.add_argument('output',type=Path)
    a=p.parse_args()
    with a.output.open('w',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(['split','k','photos','correct_62','correct_63','both_right',
                    'only_63','only_62','both_wrong','same_top1','same_five_in_order'])
        for split,n in SPLITS.items():
            first,second=[table(a.repository,v,split) for v in HASHES]
            assert first.keys()==second.keys()
            bins={1:[0]*4,5:[0]*4}
            same1=same5=0
            for key,(h,y,u) in first.items():
                h2,y2,v=second[key]
                assert h==h2 and y==y2
                same1+=u[0]==v[0]
                same5+=u==v
                for k,values in bins.items():
                    values[2*int(y not in v[:k])+int(y not in u[:k])]+=1
            for k,(both,gained,lost,neither) in bins.items():
                assert both+gained+lost+neither==n
                row=[split,k,n,both+lost,both+gained,both,gained,lost,neither,same1,same5]
                print(*row)
                w.writerow(row)


if __name__=='__main__':
    main()
