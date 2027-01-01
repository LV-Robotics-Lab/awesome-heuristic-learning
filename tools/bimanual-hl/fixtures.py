"""Generate simulation-only fixed inputs for dissecting the platform gap.

This never reads real-device traces. The native loop first runs to completion.
An independent policy then consumes the very same observations in order.
"""
import base64
import hashlib
import importlib
import json
import zlib


def key(value):
    from hl.contract import canonical_json
    return hashlib.sha256(canonical_json(value).encode()).hexdigest()


def run(policy,obs):
    try:
        action=policy.act(obs).to_dict()
    except KeyError as e:
        if e.args!=('T_world_plate',):
            raise
        action=dict(kind='KeyError',key=e.args[0])
    return dict(phase=policy.phase,kind=action['kind'],action=action,digest=key(action))


def fixture(index,version,src):
    from hl import arena
    from hl.contract import ObservationMode
    from settings import POLICIES,episodes
    spec=episodes()[index][1]
    cls=importlib.import_module(POLICIES[version]).HeuristicPolicy
    original=cls()
    frames={}
    class Tap:
        def reset(self,calibration,config=None):
            self.rows=[]
            self.calibration=calibration
            self.config=config
            original.reset(calibration,config)

        def act(self,obs):
            assert obs.privileged_geometry is None
            for c in obs.cameras:
                if c.rgb is not None and c.sha256 not in frames:
                    b=c.rgb.tobytes()
                    frames[c.sha256]=dict(shape=c.rgb.shape,sha=hashlib.sha256(b).hexdigest(),
                        body=base64.b64encode(zlib.compress(b,level=2)).decode('ascii'))
            row=dict(obs=obs.to_dict(include_image_path=False))
            row['expected']=run(original,obs)
            self.rows.append(row)
            if row['expected']['kind']=='KeyError':
                raise KeyError('T_world_plate')
            return self.current

    tap=Tap()
    # Pass the original action object straight back, without dictionary reconstruction.
    act=original.act
    def keep(obs):
        tap.current=act(obs)
        return tap.current
    original.act=keep
    try:
        arena.run_episode(tap,spec,mode=ObservationMode.FULL_CV)
    except KeyError as e:
        if version!='v1' or e.args!=('T_world_plate',):
            raise
    result=dict(index=index,seed=spec.seed,version=version,policy=POLICIES[version],
                calibration=tap.calibration,config=tap.config,rows=tap.rows,frames=frames)
    commands=[r['expected']['action'] for r in tap.rows if r['expected']['kind']!='KeyError']
    result['digest']=key(commands)
    return result


def check(content):
    import numpy as np
    from hl.contract import Observation
    f=json.loads(content)
    cls=importlib.import_module(f['policy']).HeuristicPolicy
    policy=cls()
    policy.reset(f['calibration'],f['config'])
    rgb={}
    for name,item in f['frames'].items():
        raw=zlib.decompress(base64.b64decode(item['body']))
        assert hashlib.sha256(raw).hexdigest()==item['sha']
        rgb[name]=np.frombuffer(raw,np.uint8).reshape(item['shape'])
    rows=[]
    by_key={}
    def compare(x,y,k=''):
        if isinstance(x,dict) and isinstance(y,dict):
            for name in set(x)|set(y):
                compare(x.get(name),y.get(name),k+'.'+name if k else name)
        elif isinstance(x,list) and isinstance(y,list) and len(x)==len(y):
            for a,b in zip(x,y):
                compare(a,b,k)
        elif x!=y:
            by_key[k]=max(by_key.get(k,0),abs(x-y)) if type(x) in (int,float) and type(y) in (int,float) else 'categorical'
    for i,row in enumerate(f['rows']):
        obs=Observation.from_dict(row['obs'],rgb_by_hash=rgb)
        assert obs.step_index==i and obs.privileged_geometry is None
        assert key(obs.to_dict(include_image_path=False))==key(row['obs'])
        actual=run(policy,obs)
        expected=row['expected']
        by_key.clear()
        compare(expected['action'],actual['action'])
        rows.append(dict(index=i,obs=key(row['obs']),kind_ref=expected['kind'],phase_ref=expected['phase'],expected=expected['digest'],actual=actual['digest'],kind=actual['kind'],
                         same_kind=expected['kind']==actual['kind'],same_phase=expected['phase']==actual['phase'],
                         fields=dict(by_key)))
        if actual['kind'] in ('KeyError','refuse','done'):
            break
    return dict(index=f['index'],seed=f['seed'],version=f['version'],frames=len(rgb),steps=len(f['rows']),
                digest=f['digest'],tested=len(rows),rows=rows)


if __name__=='__main__':
    import argparse
    from pathlib import Path
    from settings import prepare,POLICIES,HERE
    parser=argparse.ArgumentParser()
    parser.add_argument('src',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--indices',type=int,nargs='+',default=[31])
    p=parser.parse_args()
    prepare(p.src)
    p.out.mkdir(exist_ok=True,parents=True)
    original={(r['index'],r['version']):r for r in map(json.loads,(HERE/'native.jsonl').read_text().splitlines())}
    for i in p.indices:
        for version in POLICIES:
            record=fixture(i,version,p.src)
            assert record['digest']==original[i,version]['digest']
            content=json.dumps(record,allow_nan=False,separators=(',',':'))
            verdict=check(content)
            assert verdict['tested']==verdict['steps'] and all(r['actual']==r['expected'] for r in verdict['rows'])
            (p.out/f'{i}-{version}.json').write_text(content)
            print(i,version,verdict['tested'],verdict['frames'],flush=True)
