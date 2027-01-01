"""Create the 96 numerical conditions and outcome comparisons. No trajectories."""
import argparse
import hashlib
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[2]/'docs/lab/envpool/mass'
METHODS = ('adaptive','raw','threshold','fixed')


def write(reference,native):
    serial = lambda x: json.dumps(x, separators=(',',':'),allow_nan=False)
    load = lambda p: [json.loads(s) for s in p.read_text().splitlines()]
    assert hashlib.sha256(reference.read_bytes()).hexdigest() == '4ba7b5707a90b8400457f877142c24c5041d6140af6a46efafb6d4eafcbc9d55'
    published, local = load(reference),load(native)
    assert len(published)==len(local)==96
    assert all(a['setting']==b['setting'] for a,b in zip(published,local))
    settings = [x['setting'] for x in published]
    assert len({v['seed'] for v in settings})==96
    (OUT/'cases.js').write_text('// Numerical conditions from the 96 paired mass switches.\nexport const cases = [\n'+
        ',\n'.join('  '+serial([x['seed'],x['onset'],x['mass'],x['sigma']]) for x in settings)+
        '\n].map(([seed,onset,mass,sigma],i)=>({seed,onset,mass,sigma,id:i+1}));\n')
    def scores(row):
        return {k:[row[k]['steps'],row[k]['score']] for k in METHODS}
    def paired(row):
        return [scores(row),row['adaptive']['estimates']]
    rows = {str(p['setting']['seed']):[paired(p['rows']),paired(n['rows'])] for p,n in zip(published,local)}
    (OUT/'results.json').write_text(serial(rows)+'\n')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('published',type=Path)
    parser.add_argument('local',type=Path)
    args = parser.parse_args()
    write(args.published,args.local)
