"""Rebuild Richardafcs's 6,000 + 100 input layouts, never actions or outcomes."""
from pathlib import Path
import argparse
import ast
import gzip
import hashlib
import importlib.util
import json
import sys
from unittest.mock import patch

import mujoco as mj
import numpy as np

BASE = Path(__file__).resolve().parents[3] / 'docs/lab/copula'
REVISION = '5365eab770d759e6e35c48e5cf7aaedc21372c2b'
HASHES = {
    'results/plan.json': '0c626c5c1a39f1d378e6cefb6dd61e0bbb6e811e3554d2d5dd0159a19c6b481a',
    'results/trials.jsonl': '73b8f7541d5b1210a44ad69d214f02819156a441fe7f059b73c93c9fc07df2dc',
    'results/development.jsonl': '3871b57bace6bea6943efd34d641a3ddb318937d80fa86459f5d1c60d145f59a',
    'pack.py': 'e811f3596aaa81039982810ff030d5c4319d2691408539018b0070cf2e11e40e',
    'policy_readable.py': '6ff2f75fc93f48103dd9901908f3085de4c268c5b69107b6b03c15259fe184b9',
}
ORIGINAL = 'd2decf8e18c39ab21b444bcec97fbffa058d0111e15ff7cd9e7d589793a0e754'
RELEASE = '59ac937bea045d0d7121b32507f07d98b74804cc40d268772168b457680e7812'
TASKS = dict(jepa='jepa_arrange', disturb='jepa_perturb', marker='marker_insert',
             pods='airpods_insert', cube='rubiks_turn')
SAMPLE = importlib.util.spec_from_file_location('scene_inputs', Path(__file__).resolve().parents[1]/'prepare.py')
shared = importlib.util.module_from_spec(SAMPLE)
SAMPLE.loader.exec_module(shared)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def check(root):
    assert (mj.__version__, np.__version__) == ('4.2.0', '2.5.5')
    for key, sha in HASHES.items():
        assert digest((root/key).read_bytes()) == sha, key
    plan = json.loads((root/'results/plan.json').read_text())
    for key, sha in plan['sha256'].items():
        assert digest((root/key).read_bytes()) == sha, key
    assert (plan['n'],plan['word'],plan['bytes']) == (1000,'JEPA',4897)
    assert len(set(sum(plan['group_seeds'].values(), []))) == 6000
    for group in plan['group_seeds'].values():
        assert len(group)==1000 and all(type(s) is str and 2**54<=int(s)<2**60 for s in group)
    assert (root/'baseline/copula.py').read_bytes() == (BASE/'center.txt').read_bytes()
    for key, n, sha in (('baseline/copula.py',5081,ORIGINAL),('sim/policy.py',4897,RELEASE)):
        b = (root/key).read_bytes()
        assert len(b) == n and digest(b) == sha
        assert b.isascii() and b.endswith(b'\n') and b'\r' not in b
        original=n==5081
        assert b.count(b'\n')==(150 if original else 171)
        assert sum(not row.strip() for row in b.splitlines())==(7 if original else 0)
        assert sum(len(row.lstrip()) for row in b.splitlines() if row.lstrip().startswith(b'#'))==(103 if original else 41)
    source = (root/'policy_readable.py').read_text()
    assert ast.dump(ast.parse(source)) == ast.dump(ast.parse((root/'sim/policy.py').read_text()))
    # Call the author's formatter in memory. Its main program would
    # overwrite the source file. Only the two published files are run.
    packspec=importlib.util.spec_from_file_location('richard_pack',root/'pack.py')
    pack=importlib.util.module_from_spec(packspec)
    packspec.loader.exec_module(pack)
    assert pack.compact(source)==(root/'sim/policy.py').read_bytes()
    formatted=pack.compact((root/'baseline/copula.py').read_text())
    assert len(formatted)==4032
    assert digest(formatted)=='5e2a558fbc26657ba1626f61546abb42fa05ca07f7a93c8663b3f6383c0a014f'
    sys.path.insert(0,str(root))
    return plan


class Separate:
    """Keep PCG64, with uniform's multiplication rounded before its addition."""
    def __init__(self, seed):
        self.rng = np.random.Generator(np.random.PCG64(seed))

    def __getattr__(self,name):
        return getattr(self.rng,name)

    def uniform(self,low,high):
        return low+(high-low)*float(self.rng.random())


def records(root):
    for name in ('trials','development'):
        for line in (root/('results/'+name+'.jsonl')).read_text().splitlines():
            item = json.loads(line)
            if name=='development':
                item['mode'] = 'double_reverse' if item['reverse'] else 'double'
                item['task'] = TASKS['disturb']
                item['seed'] = str(item['seed'])
            yield item


def prepare(root,out,write=False):
    plan = check(root)
    from sim import env
    seeds = {key:plan['group_seeds'][name] for key,name in TASKS.items()}
    seeds['double'] = plan['group_seeds']['double'] + [str(k) for k in range(20000,20100)]
    forces = {}
    inputs = {}
    with patch.object(np.random, 'default_rng', Separate):
        for group, starts in seeds.items():
            task = 'disturb' if group=='double' else group
            if group=='double':
                xml = env.scene(TASKS[task],int(starts[0]))[0]
                masses = mj.MjModel.from_xml_string(xml).body_mass[19:23].copy()
            template = json.loads(gzip.decompress((BASE/(task+'.bin')).read_bytes()))
            del template['rows']
            rows = []
            for encoded in starts:
                meta, row = shared.spec(TASKS[task], int(encoded))
                assert all(template[k] == v for k,v in meta.items())
                if group=='double':
                    _,_,target,_,x,y = row[2]
                    forces[encoded] = np.array([x,y])*masses[target]/.019*2
                    row[1] = []
                rows.append(row)
            inputs[group]=rows
            print(group, len(rows), flush=True)
    verified=0
    for r in records(root):
        if not r['mode'].startswith('double'):
            continue
        force = forces[r['seed']].copy()
        if r['mode']=='double_reverse':
            force[1]*=-1
        assert force.tolist()==r['force_N']
        verified += 1
    assert verified==4600
    payload=shared.gzip_bytes(shared.compact(inputs))
    # SHA covers the uncompressed JSON. gzip headers can vary across systems.
    manifest = dict(commit=REVISION,release=RELEASE,original=ORIGINAL,
                    digest=digest(gzip.decompress(payload)),seeds=seeds)
    export = b'// Decimal strings preserve every digit of the published seed plan.\nexport default '+shared.compact(manifest)+b';\n'
    if write:
        out.mkdir(parents=True,exist_ok=True)
        (out/'manifest.js').write_bytes(export)
        (out/'draws.bin').write_bytes(payload)
        (out/'release.py.txt').write_bytes((root/'sim/policy.py').read_bytes())
    else:
        existing=json.loads((out/'manifest.js').read_text().split('export default ')[1].strip().rstrip(';'))
        assert existing['seeds']==seeds
        assert digest((out/'release.py.txt').read_bytes())==RELEASE
        packaged=gzip.decompress((out/'draws.bin').read_bytes())
        assert existing['digest']==digest(packaged)
        # libm may round trigonometric offsets differently on other CPUs.
        ref=json.loads(packaged)
        for key,rows in inputs.items():
            assert len(rows)==len(ref[key])
            for row,other in zip(rows,ref[key]):
                assert len(row)==len(other)
                for a,b in zip(row,other):
                    np.testing.assert_allclose(a,b,rtol=0,atol=2e-14)
    print('All 4,600 logged force vectors matched. Inputs digest',manifest['digest'])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('checkout',type=Path,help='jepa-4plus1 directory at '+REVISION)
    p.add_argument('--out',type=Path,help='write to an independent output directory')
    args=p.parse_args()
    prepare(args.checkout.resolve(),args.out or BASE/'richard',args.out is not None)
