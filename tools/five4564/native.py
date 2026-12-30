"""Execute the inspected independent policy and original contact evaluator."""
import argparse
from pathlib import Path
import sys,time,json
import mujoco,numpy
from inputs import verify,examples


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--examples',action='store_true')
    args=parser.parse_args()
    assert (mujoco.__version__,numpy.__version__)==('4.2.0','2.5.5')
    root=args.root.resolve()
    jobs,published=verify(root)
    sys.path.insert(0,str(root))
    from sim import eval as benchmark
    from eval.shifted import run
    order={s:i for i,s in enumerate(examples(jobs))}
    rows=sorted(jobs,key=lambda row:order.get(row[1],1000))
    out=args.out
    out.parent.mkdir(exist_ok=True,parents=True)
    prior={r['seed']:r for r in map(json.loads,out.read_text().splitlines())} if out.exists() else {}
    start=time.monotonic()
    print(sys.version.split()[0],mujoco.__version__,numpy.__version__,len(prior),'already recorded',flush=True)
    with out.open('a') as stream:
        for task,seed,radius in rows:
            if seed in prior or (args.examples and seed not in order):
                continue
            data=run((task,seed,radius)) if radius else benchmark.trial((task,seed,'JEPA'))
            row={'task':task,'condition':'shifted' if radius else 'normal',**data}
            print(json.dumps(row,allow_nan=False,separators=(',',':')),file=stream,flush=True)
            prior[seed]=row
            if len(prior)%25==0 or seed in order or not row['passed']:
                print(len(prior),seed,task,radius,row['passed'],row.get('reason',''),row.get('seconds',''),
                      row==published[seed],round(time.monotonic()-start,1),flush=True)


if __name__=='__main__':
    main()
