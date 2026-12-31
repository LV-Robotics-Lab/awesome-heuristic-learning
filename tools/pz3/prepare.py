"""Package unmodified MIT programs, XML templates, draws and pulse inputs only."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

from cases import HERE, PIN, jobs
sys.path.insert(0, str(HERE.parent))
from copula.prepare import BODY, compact, gzip_bytes, kick_draws

OUT = HERE.parents[1] / 'docs/lab/pz3'


def prepare(root, out):
    catalogue = list(jobs(root))
    sys.path.insert(0, str(root))
    from v3.sim import env, letters
    out.mkdir(parents=True, exist_ok=True)
    pins = {}
    def write(name, data, compress=False):
        pins[name] = sha256(data).hexdigest()
        (out/name).write_bytes(gzip_bytes(data) if compress else data)
    for name, path in [('policy.py','v3/sim/policy.py'),('policy_aoi.py','v3/sim/policy_aoi.py'),
                       ('aoi.py','aoi/__init__.py'),('init.py','v3/sim/__init__.py'),
                       ('probes.py','aoi/disturbance.py')]:
        write(name+'.txt',(root/path).read_bytes())
    for name in ('LICENSE','THIRD_PARTY_NOTICES.md'):
        (out/name).write_bytes((root/name).read_bytes())
    static = {}
    menu = []
    for row,_ in catalogue:
        task, seed, word = row['task'], row['seed'], row['word']
        xml, bases, goals = env.scene(row['name'], seed, word, wide=row['wide'])
        spawn=[]
        def substitute(m):
            opening, name, x, y, z, euler, a, closing=m.groups()
            i=len(spawn)
            assert name == ('case' if i==len(goals) else f'item{i}')
            spawn.append([float(x),float(y),float(a)])
            return f'{opening}@{i}x @{i}y {z}{euler}@{i}a{closing}'
        template=BODY.sub(substitute,xml)
        assert len(spawn)==len(goals)+(task=='pods')
        if task=='pods':
            assert goals == [[*spawn[-1][:2],.035,spawn[-1][2]]]
            goals = [[0,0,.035,0]]
        values=[spawn,[[0,0] for _ in spawn]]
        if task=='disturb':
            values.append(kick_draws(seed,len(goals)))
        signature=task+'-'+word
        spec=dict(xml=template,bases=bases,goals=goals,task=row['name'])
        if task in ('jepa','disturb'):
            spec['letters']=[dict(color=letters.COLORS[i],segments=list(letters.segments(c)))
                             for i,c in enumerate(word)]
        saved=static.setdefault(signature,dict(**spec,rows=[]))
        assert all(spec[k]==saved[k] for k in spec), row['key']
        menu.append([row['key'],len(saved['rows'])])
        saved['rows'].append(values)
    assert len(menu)==851
    for k,spec in static.items():
        write(k+'.bin',compact(spec),True)
    # The script is reviewed independently of the upstream pin.
    if (out/'bridge.py').exists():
        pins['bridge.py']=sha256((out/'bridge.py').read_bytes()).hexdigest()
    manifest={'sha':PIN['sha'],'files':pins,'runs':menu}
    (out/'manifest.js').write_bytes(b'// Built by tools/pz3/prepare.py\nexport default '+compact(manifest)+b';\n')
    print(len(static),'workcells,',len(menu),'conditions,',len(pins),'verified files')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('--out',type=Path,default=OUT)
    a=p.parse_args()
    prepare(a.root.resolve(),a.out.resolve())
