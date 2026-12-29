"""Score every phase on 128 drops, then lock one phase for fresh validation.

Usage: python3 tools/pen/sweep.py --out /tmp/dex5-sweep
       python3 tools/pen/sweep.py --out /tmp/dex5-sweep --validate
Only validation needs the Python dependencies of prepare.py.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor, as_completed
from csv import reader, writer
from io import StringIO
from pathlib import Path
import json
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
START, N = 845230, 128
TEST, M = 1845230, 1024
HEADER = ['seed','tick','seconds','effective_turns','outcome']


def simulate(job, source):
    mode, path, size = job
    command = ['node', str(HERE/'phase-trials.mjs'), str(mode), str(path)]
    if source:
        command.append(str(source))
    for attempt in range(3):
        result = subprocess.run(command, text=True, stdout=subprocess.PIPE)
        if result.returncode == 0:
            break
        if result.returncode >= 0 or attempt == 2:
            result.check_returncode()
        print(f'Retrying interrupted block {job}', file=sys.stderr)
    rows = list(reader(StringIO(result.stdout)))
    assert len(rows) == size
    for seed,tick,seconds,turns,outcome in rows:
        assert mode=='observed' or int(tick)==mode
        assert 0<=int(tick)<48 and 0<float(seconds)<=60 and float(turns)>=0
        assert outcome in ('Dropped','Fail','Pass')
    return mode,rows


def run(jobs,options):
    data={}
    with ThreadPoolExecutor(max_workers=options.workers) as pool:
        futures=[pool.submit(simulate,j,options.source) for j in jobs]
        for i,f in enumerate(as_completed(futures),1):
            mode,rows=f.result()
            data.setdefault(mode,[]).extend(rows)
            print(f'{i}/{len(jobs)}  {mode}  seeds {rows[0][0]}–{rows[-1][0]}  '
                  f'{sum(r[4]=="Pass" for r in rows)}/{len(rows)} passed', flush=True)
    for rows in data.values():
        rows.sort(key=lambda r:int(r[0]))
    return data


def save(path,rows):
    with path.open('w',newline='') as f:
        csv=writer(f,lineterminator='\n')
        csv.writerow(HEADER)
        csv.writerows(rows)


def read(path):
    with path.open() as f:
        csv=reader(f)
        assert next(csv)==HEADER
        return list(csv)


def check_grid(rows):
    assert len(rows)==48*N
    mapping={(int(r[1]),int(r[0])):r for r in rows}
    assert set(mapping)=={(p,s) for p in range(48) for s in range(START,START+N)}
    counts=[sum(mapping[p,s][-1]=='Pass' for s in range(START,START+N)) for p in range(48)]
    return mapping,counts


def sweep(options):
    data=run([(p,'default',N) for p in ['observed',*range(48)]],options)
    rows=[r for p in range(48) for r in data[p]]
    grid,counts=check_grid(rows)
    # Check all the rerun observed episodes and all the old fixed episodes.
    with (HERE/'fixed-phase.csv').open() as f:
        pairs=list(reader(f))[1:]
    assert len(pairs)==N
    for row,pair in zip(data['observed'],pairs):
        s,p=map(int,row[:2])
        assert s==int(pair[0]) and p==(36+int(pair[1]))%48
        assert row[2:]==pair[2:5] and row==grid[p,s]
        assert grid[36,s][2:]==pair[5:8]
    save(options.out/'phase-grid.csv',rows)
    save(options.out/'observed.csv',data['observed'])
    print('Passes by starting tick',counts)
    print('Maximizers',[i for i,c in enumerate(counts) if c==max(counts)])


def validate(options):
    # Use the same generator as the original 128 trials, disjoint seed range.
    from prepare import release
    _,counts=check_grid(read(options.out/'phase-grid.csv'))
    tick=counts.index(max(counts))
    print('Locked tick',tick,flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        jobs=[]
        for seed in range(TEST,TEST+M,32):
            path=Path(tmp)/f'{seed}.json'
            path.write_text(json.dumps([(s,release(s)) for s in range(seed,seed+32)]))
            jobs.extend((mode,path,32) for mode in ['observed',tick])
        data=run(jobs,options)
    for mode in ['observed',tick]:
        assert [int(r[0]) for r in data[mode]]==list(range(TEST,TEST+M))
    for a,b in zip(data['observed'],data[tick]):
        if a[1]==b[1]:
            assert a==b
    save(options.out/'validation.csv',data['observed']+data[tick])
    print('Validation passes, observed and fixed',*[sum(r[4]=='Pass' for r in data[k]) for k in ['observed',tick]])


if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--source',type=Path,help='Path to the pinned 365b.py, optional')
    parser.add_argument('--workers',type=int,default=4)
    parser.add_argument('--validate',action='store_true')
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    (validate if args.validate else sweep)(args)
