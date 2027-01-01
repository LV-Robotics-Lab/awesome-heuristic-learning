"""Check all 1,200 browser verdicts against individual native seed IDs."""
import argparse
import csv
import json
from pathlib import Path

from native import MODES

ROOT=Path(__file__).resolve().parent
AUTHOR=(369,272,0)


def records(path):
    with path.open() as file:
        return list(csv.DictReader(file))


def summary(path):
    rows=records(path)
    assert len(rows)==1200
    totals=[list(AUTHOR),[],[]]
    falls={}
    for mode in MODES:
        native=records(ROOT/(mode+'.csv'))
        tests=[r for r in rows if r['mode']==mode]
        assert len(native)==len(tests)==400
        for i,(r,ref) in enumerate(zip(tests,native,strict=True)):
            assert int(r['seed'])==int(ref['seed'])==200000+i
            assert ref['mode']==mode
            assert ref['fall_index']==r['native_fall']
            assert ref['complete']==r['native']
            for key in ('native','browser'):
                idx=r[key+'_fall']
                assert (r[key]=='1' and idx=='') or (r[key]=='0' and 0<=int(idx)<1152)
        for i,k in enumerate(('native','browser'),1):
            totals[i].append(sum(int(r[k]) for r in tests))
        falls[mode]={run:[int(r[run+'_fall'])+1 if r[run+'_fall'] else 0 for r in tests]
                     for run in ('native','browser')}
        same=sum(r['native']==r['browser'] for r in tests)
        at=sum(r['native_fall']==r['browser_fall'] for r in tests)
        print(mode,'same verdict',same,'same terminal index',at,
              'first 80',[sum(int(r[k])for r in tests[:80])for k in ('native','browser')])
    return totals,falls


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('path',type=Path,nargs='?',default=ROOT/'browser.csv')
    parser.add_argument('--out',type=Path,default=ROOT.parents[1]/'docs/lab/microduck-boogie/scores.js')
    args=parser.parse_args()
    counts,falls=summary(args.path)
    args.out.write_text('// Completed trials. Rows are published, native and browser. Columns are normal, hard and IMU off.\n'
                        +'export const scores='+json.dumps(counts,separators=(',',':'))+';\n'
                        '// Comparison panel only. Seed minus 200000 indexes the number of ticks before a fall. Zero means success.\n'
                        +'export const fellAfter='+json.dumps(falls,separators=(',',':'))+';\n')
    print(counts)
