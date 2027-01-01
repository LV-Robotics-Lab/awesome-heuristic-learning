"""Extract only the three inputs, capacity and (where available) comparison outputs."""
from argparse import ArgumentParser
from pathlib import Path
import csv
import gzip
import hashlib
import io
import json
import zipfile

import numpy as np

ARCHIVE='https://zenodo.org/records/11046967'
INDEX=107228733
INDEX_HASH='ce400df8fff378dcde0f6660a4ca4e03286d5a3f41dd253e4ebd65d61d597758'
COMMIT='d26bc1f40dc0cdf34405cd5e599a6f6af09742e9'
BASE=Path(__file__).resolve().parent
OUTPUT=BASE.parents[1]/'docs/lab/battery53'
# Zaixi · https://x.com/lizaixi01/status/2138879382521602555
RULE='f=lambda t,q,s:.792+1.56*q+t*(345-.135*t+.186*s)*1e-6'
f=lambda t,q,s:.792+1.56*q+t*(345-.135*t+.186*s)*1e-6
assert len(RULE.encode())==53


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def baseline(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as data:
        def arr(i,k):
            buf=data.read(f'MIT results/Experiment{i}/{k}_label.npy')
            a=np.load(io.BytesIO(buf),allow_pickle=False).reshape(-1)
            assert a.size==14170 and a.dtype==np.float32 and np.all(np.isfinite(a))
            return a
        return np.stack([np.stack([arr(i,k) for k in ('true','pred')]) for i in range(1,11)])


def features(z,prefix,subset):
    d='HUST' if subset=='hust' else 'MIT'
    for name in z.namelist():
        if not (name.startswith(prefix+f'data/{d} data/') and name.endswith('.csv')):
            continue
        cell=Path(name).stem
        if subset=='test' and int(cell.split('-')[-1])%5:
            continue
        if subset=='later' and not cell.startswith('2018-04-'):
            continue
        raw=z.read(name)
        hdr=raw.splitlines()[0].decode('utf-8-sig').strip().split(',')
        assert [hdr[i] for i in (5,12,13,16)] == ['CC charge time','CV Q','CV charge time','capacity']
        table=np.loadtxt(io.BytesIO(raw),skiprows=1,delimiter=',')
        assert table.shape[1]==17 and np.isfinite(table).all()
        idx=np.arange(len(table))
        if subset=='test':
            # Original dataloader includes the cycle index and label in filtering.
            values=np.column_stack([table,idx])
            good=(abs(values-values.mean(axis=0))<=3*values.std(axis=0,ddof=1)).all(axis=1)
            idx=idx[good][:-1]
        yield cell,idx,table[idx][:,[5,12,13,16]]


def build(source,output,report):
    output.mkdir(exist_ok=True,parents=True)
    report.mkdir(exist_ok=True,parents=True)
    with source.open('rb') as fp:
        fp.seek(INDEX)
        assert sha(fp.read())==INDEX_HASH
    stats=[]
    sheets={}
    with zipfile.ZipFile(source) as z:
        assert z.comment.decode('ascii')==COMMIT
        prefix=z.namelist()[0]
        assert prefix=='wang-fujin-PINN4SOH-d26bc1f/'
        nets=baseline(z.read(prefix+'results/Ours/MIT results.zip'))
        for key,ncells,nrows in [('test',23,14170),('later',36,29119),('hust',77,144366)]:
            cells=[]
            chunks=[]
            i=0
            for cell,indices,x in features(z,prefix,key):
                n=len(x)
                t,q,s,capacity=x.T
                health=capacity/1.1
                assert health.min()>0
                est=f(t,q,s)
                err=100*abs(est/health-1)
                metric={'dataset':key,'cell':cell,'records':n,'mape_pct':float(err.mean()),'pinn_mape_pct':''}
                values=x.astype('<f8').tobytes()
                if key=='test':
                    y=nets[:,0,i:i+n]
                    assert np.array_equal(y,np.broadcast_to(health.astype('<f4'),y.shape))
                    pred=nets[:,1,i:i+n]
                    metric['pinn_mape_pct']=float(np.mean(abs(pred.astype(float)/y-1))*100)
                    values+=indices.astype('<u4').tobytes()+pred.T.astype('<f4').tobytes()
                else:
                    assert np.array_equal(indices,np.arange(n))
                stats.append(metric)
                cells.append({'id':cell,'n':n,'at':i})
                chunks.append(values)
                i+=n
            assert i==nrows and len(cells)==ncells
            raw=b''.join(chunks)
            assert len(raw)==nrows*(76 if key=='test' else 32)
            filename=key+'.bin'
            payload=gzip.compress(raw,compresslevel=6,mtime=0)
            (output/filename).write_bytes(payload)
            sheets[key]={'name':filename,'digest':sha(raw),'n':nrows,'cells':cells}
            chosen=[k for k in stats if k['dataset']==key]
            mape=sum(r['mape_pct']*r['records'] for r in chosen)/nrows
            print(key,ncells,nrows,len(payload),mape,sha(raw))
            if key=='test':
                print('PINN',sum(r['pinn_mape_pct']*r['records'] for r in chosen)/nrows)
                assert sum(r['mape_pct']<r['pinn_mape_pct'] for r in chosen)==20
    with (report/'cells.csv').open('w',newline='') as fp:
        table=csv.DictWriter(fp,fieldnames=stats[0].keys(),lineterminator='\n')
        table.writeheader()
        table.writerows(stats)
    doc=dict(source=ARCHIVE,commit=COMMIT,formula=RULE,sets=sheets)
    content=json.dumps(doc,separators=(',',':'))+'\n'
    (output/'cells.json').write_text(content)
    print('cells.json',sha(content.encode()))


if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,help='PINN4SOH-v1.zip from Zenodo record 11046967')
    parser.add_argument('--output',type=Path,default=OUTPUT)
    parser.add_argument('--report',type=Path,default=BASE)
    build(**vars(parser.parse_args()))
