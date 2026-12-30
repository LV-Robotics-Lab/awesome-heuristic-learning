"""Compare independent 11M-ACT runs with the pinned BIGPINE6000 records."""
from __future__ import annotations
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
from pathlib import Path
import platform
import sys
from importlib.metadata import version

SOURCE='1eee18e784b768a96a762386da5f245502f4fa72'
SCENES='8533bf30343477ed0408229fa8af19685395bbd8'
def load(folder, suite):
    data = (folder / (suite+'.jsonl')).read_bytes()
    def index(r):
        return (r.get('task'), r.get('group'), r['index'])
    rows = [json.loads(line) for line in data.splitlines()]
    by_id = {index(r): r for r in rows}
    if len(rows) != len(by_id):
        raise ValueError('duplicate '+suite+' trial')
    return by_id, sha256(data).hexdigest()

def compare(source, results, suite, count):
    expected, ref_digest = load(source, suite)
    actual, digest = load(results, suite)
    if actual.keys()!=expected.keys() or len(actual)!=count:
        raise ValueError('Incomplete or mismatched inputs in '+suite)
    identical = 0
    diff = Counter()
    groups = defaultdict(Counter)
    flips=[]
    for key, row in actual.items():
        other = expected[key]
        if row.keys()!=other.keys():
            raise ValueError('Mismatched schema')
        identical += row==other
        diff.update(k for k in row if row[k]!=other[k])
        fields = ['clean','replay','feedback'] if suite=='replay' else ['success']
        group = 'paired' if suite=='replay' else '/'.join(key[:2])
        summary = groups[group]
        summary['starts'] += 1
        for field in fields:
            summary[field] += int(row[field])
            if row[field]!=other[field]:
                flips.append([*key,field])
    return {'reference_sha256':ref_digest,'observed_sha256':digest,'trials':count,
            'identical_records':identical,'different_fields':dict(diff),
            'changed_verdicts':flips,'outcomes':dict(groups)}

def run():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path,help='pinned heuristic-learning-experiments/five')
    p.add_argument('results',type=Path,help='directory of independently generated .jsonl files')
    args=p.parse_args()
    if args.source.resolve()==args.results.resolve():
        p.error('The published and recomputed files need separate directories.')
    report={'controller_commit':SOURCE,'sim_commit':SCENES,
        'controller_sha256':sha256((args.source/'controller.py').read_bytes()).hexdigest(),
        'platform':platform.system()+' '+platform.machine(),'python':platform.python_version(),
        'packages':{p:version(p) for p in ('numpy','scipy','mujoco')}}
    report['suites']={s:compare(args.source,args.results,s,n)
                      for s,n in [('episodes',1500),('external',960),('replay',24)]}
    json.dump(report,sys.stdout,indent=2,sort_keys=True)
    print()
    return int(any(s['changed_verdicts'] for s in report['suites'].values()))
if __name__=='__main__':
    sys.exit(run())
