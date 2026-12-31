"""Validate all seven comparisons. Optional native archives verify pack parity."""
import argparse
import hashlib
import json
from pathlib import Path


HERE=Path(__file__).resolve().parent


def read(path):
    return json.loads(Path(path).read_bytes())


def verify(native,web,folders=None):
    sources=read(HERE/'sources.json')
    assert native['commit']==web['commit']==sources['REV']
    assert native['menagerie']==web['menagerie']==sources['MEN']
    assert native['mujoco']==web['mujoco']=='4.2.0'
    inputs={(r,f) for r in sources['robots'] for f in (0,.5)}
    runs={(x['robot'],x['shove']):x for x in native['runs']}
    checked={(x['robot'],x['shove']):x for x in web['runs']}
    assert runs.keys()==checked.keys()==inputs
    assert len(runs)==len(web['runs'])==len(native['runs'])==14
    if folders:
        raw,packed=folders
        assert read(raw/'native.json')==native
        assert read(packed/'native.json')==dict(native,packed=True)
    parity=[]
    for (key,f),row in runs.items():
        w=checked[(key,f)]
        n=native['models'][key]
        d=w['detail']
        assert w['seconds']==row['duration']==20
        assert w['ticks']==row['ticks']==d['ticks']
        assert row['pushTicks']==w['pushTicks'] and d['pushDiff']==0
        assert w['match'] and row['fell']==w['fell']==(key=='go1' and f==.5)
        assert w['solves']==row['solves']==3*w['ticks']
        assert w['jac']==w['ticks']*len(n['points'])
        assert w['events']['advance']==w['events']['test']==w['ticks']
        assert w['events']['anchor']==1
        assert w['events']['solve']==w['solves']
        assert not w['pass']['rankDiff']
        assert max(web['models'][key]['initial'].values())<=1e-10
        assert w['pass']['maxInitialForce']<1e-10
        assert d['first10ms']['torqueNm']<1e-8
        if key!='g1':
            assert d['maximum']['comM']<1e-8 and d['maximum']['torqueNm']<1e-6
            assert d['contactDiff']==0
        if folders:
            name=f'{key}-{f:g}.bin'
            a=(raw/name).read_bytes()
            assert len(a)==row['ticks']*3*n['nv']*8 and a==(packed/name).read_bytes()
            parity.append(dict(robot=key,shove=f,steps=row['ticks'],size=len(a),
                               sha256=hashlib.sha256(a).hexdigest()))
        print(f"{key:8} {f:4.1f}    {row['center'][0]:8.4f}    {w['center'][0]:8.4f}    {row['ticks']:5}  {d['maximum']['comM']:.4g}")
    if folders:
        return dict(mujoco=native['mujoco'],commit=native['commit'],menagerie=native['menagerie'],
                    identical=parity,fields=['qpos','qvel','ctrl','COM[1]','contact count','force Y'])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--archives',type=Path,nargs=2)
    parser.add_argument('--web',type=Path,default=HERE/'browser.json')
    parser.add_argument('--save-parity',type=Path)
    args=parser.parse_args()
    if not __debug__:
        raise ValueError('Assertions are required')
    data=read(args.archives[0]/'native.json' if args.archives else HERE/'native.json')
    parity=verify(data,read(args.web),args.archives)
    if args.save_parity:
        assert parity
        with args.save_parity.open('x') as fp:
            fp.write(json.dumps(parity,indent=2)+'\n')
    elif parity:
        assert parity==read(HERE/'packed.json')
    print(sum(x['ticks'] for x in data['runs']),'steps verified')
