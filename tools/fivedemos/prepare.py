"""Export the author's MuJoCo worlds and noise inputs. Never record actions for playback."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import types
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import mujoco

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1]/'docs/lab/fivedemos'
VERSION = '443f7e3352bf3539ed4e2a0c7ee99a70fee92655'
DIGESTS = {'five_demos.py':'910381229530da12687d8701062df77186df6ffdc482f82a42569d71023aeacd',
           'history/first.py':'08dcc06117cf9ba00d8d5708ec909c25e2d168f3b082ff1f59fe77d8ab5b4112'}
SEEDS = {'pods':[376298603,4,42], 'marker':[4,42], 'cube':[4,42],
         'jepa':[4,42], 'disturb':[42,4]}


def author(root, rev, xml=False):
    name='history/first.py' if rev=='first' else 'five_demos.py'
    raw=(root/name).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=DIGESTS[name]:
        raise ValueError('Expected '+VERSION+' '+name)
    src=raw.decode()
    if rev=='slide':
        src=src.replace('n = 12 if task in ("cube", "pods") else 6','n = 6')
    elif rev=='sample':
        src=src[:src.index('            # If the palm could')]+src[src.index('            insert(k, p + rot(a, s)'):]
    elif rev not in ['first','revised']:
        raise ValueError(rev)
    if xml:
        src=src.replace('return mj.MjModel.from_xml_string(xml)','return xml')
    mod=types.ModuleType('reference')
    mod.__file__=str(root/name)
    exec(compile(src, str(root/name), 'exec'),mod.__dict__)
    return mod,src.split('# --- BEGIN POLICY ---\n')[1].split('# --- END POLICY ---')[0]


def export(root):
    OUT.mkdir(parents=True,exist_ok=True)
    mod,_=author(root,'revised',True)
    for key in ['first','revised']:
        _,raw=author(root,key)
        if key=='revised':
            assert raw==(root/'policy.py').read_text()
        (OUT/(key+'.txt')).write_text(raw)
    (OUT/'LICENSE.txt').write_text((root/'LICENSE').read_text())
    for task,seeds in SEEDS.items():
        for seed in seeds:
            seq = np.random.SeedSequence([seed,mod.TASKS.index(task)]).spawn(3)
            world,cam,force=map(np.random.default_rng,seq)
            # The only time-dependent input in this file is independent standard
            # normal noise. The JS sensor reads current body poses after each step.
            xml=mod.scene(task,world)
            scene={'xml':xml,'seed':seed,'task':task}
            if task=='disturb':
                scene['pushes']=[['J',force.uniform(.30,.50),-1,force.uniform(.95,1.10)],
                                 [str(force.choice(list('JEP'))),None,1,force.uniform(.95,1.10)]]
                scene['angles']=force.uniform(-.27,.27,2).tolist()
                scene['offsets']=force.uniform(-.004,.004,2).tolist()
            meta=json.dumps(scene,separators=(',',':')).encode()
            meta+=b' '*(-len(meta)%8)
            data=len(meta).to_bytes(8,'little')+meta+cam.normal(size=(1152,4)).astype('<f8').tobytes()
            (OUT/f'{task}-{seed}.bin').write_bytes(gzip.compress(data,mtime=0))


def compare(case):
    root,task,seed,rev=case
    mod,_=author(root,rev)
    sim=mod.Table(task,seed).play()
    result=mod.judge(sim)
    result.update(revision=rev,commands=sim.count)
    print(task,seed,rev,result['ok'],sim.count,result['metrics'].get('R_tip_mm',''),result['fail'],flush=True)
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--write-reference',action='store_true')
    args=parser.parse_args()
    assert mujoco.__version__=='4.2.0' and np.__version__=='2.3.5'
    export(args.root)
    cases=[(args.root,k,s,r) for k,seeds in SEEDS.items() for s in seeds
           for r in (['first','sample','slide','revised'] if k=='pods' else ['first','revised'])]
    with ProcessPoolExecutor(max_workers=3) as pool:
        rows=list(pool.map(compare,cases))
    table=HERE/'reference.json'
    if args.write_reference:
        table.write_text(json.dumps(rows,indent=2)+'\n')
    else:
        assert rows==json.loads(table.read_text())
