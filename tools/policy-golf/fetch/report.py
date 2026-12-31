"""Pair final hits, first hit and total hits by seed. Never select episodes by outcome."""
import argparse
import csv
import json
from pathlib import Path
from statistics import median
import sys
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from native import TASKS


def paired(records, browser, tag, legacy):
    result = json.loads((browser/(tag+('-312' if legacy or tag=='hand' else '')+'.json')).read_bytes())
    assert result['tag']==tag and len(result['results'])==500
    assert set(result['lines'])==set(range(result['total']))
    for lo in range(0,500,50):
        with np.load(records/f'{tag}-{lo:03}-{lo+50:03}.npz',allow_pickle=False) as a:
            samples = a['obs']
            for i,row in enumerate(a['ok']):
                k=i+lo
                steps=len(row)
                latest=samples[i,-1]
                got=result['results'][k]
                assert got['seed']==300000+k and got['steps']==steps and got['tag']==tag
                length=len(got['goal'])
                assert np.array_equal(got['goal'],latest[length:2*length])
                assert np.isfinite(got['qpos']).all() and np.isfinite(got['final']).all()
                yield [tag,k+300000,int(row[-1]),int(got['success']),
                       int(np.argmax(row)+1) if row.any() else -1,got['first'],int(row.sum()),got['hits']]


def report(args):
    all_rows=[]
    for tag in [*TASKS,'reach30']:
        rows=list(paired(args.records,args.browser,tag,args.legacy))
        _,_,native,browser,first,first_web,hits,hits_web=map(np.array,zip(*rows))
        print(tag, 'last',native.sum(),browser.sum(),'gains',sum(native<browser),'losses',sum(native>browser),
              'first differs',sum(first!=first_web),'total hits differ',sum(hits!=hits_web),
              'first medians among hits',median(first[first>0]),median(first_web[first_web>0]))
        all_rows.extend(rows)
    with args.out.open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(['program','seed','native_final','chrome_final','native_first','chrome_first','native_hits','chrome_hits'])
        w.writerows(all_rows)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('records',type=Path)
    p.add_argument('browser',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--legacy',action='store_true')
    report(p.parse_args())
