"""Offline integrity check. No simulator, screenshots or external network required."""
from pathlib import Path
from csv import writer
import argparse
import gzip
import json
import hashlib

here=Path(__file__).resolve().parent
lab=here.parents[1]/'docs/lab/libero67'
sha=lambda raw:hashlib.sha256(raw).hexdigest()
modes=['both','both-frozen','item','item-frozen','basket','basket-frozen','none','none-frozen']


def one(name):
    return json.loads((here/name).read_text())


def dataset(name):
    arr=[json.loads(line) for line in (here/name).read_text().splitlines()]
    assert len(arr)==160
    rows={(r['j'],r['mode']):r for r in arr}
    assert set(rows)=={(j,m) for j in range(30,50) for m in modes}
    return rows


def verify_assets(args):
    manifest=json.loads((lab/'files.js').read_text().split('export const files=')[1].rstrip(';\n'))
    for p,digest in manifest['src'].items():
        b=(lab/'src'/p).read_bytes()
        assert sha(b)==digest,p
        if args.policy and not p.startswith(('libero/','robosuite/')):
            assert b==(args.policy/p.replace('.py.txt','.py')).read_bytes()
    for k,entry in manifest['remote'].items():
        folder=args.policy if entry['upstream']=='policy' else args.libero
        if folder:
            b=(folder/entry['path']).read_bytes()
            assert len(b)==entry['bytes'] and sha(b)==entry['digest'], k
    size=sum((lab/'src/policy'/n).stat().st_size for n in ['agent.py.txt','priors.json'])
    assert size+manifest['remote']['bank']['bytes']==67430
    scene=gzip.decompress((lab/'scene.bin').read_bytes())
    assert sha(scene)==manifest['scene']['sha']
    info=json.loads(scene)
    assert not any(x in info['spec']['xml'] for x in ['/Users/','/home/'])
    assert sha(gzip.decompress((lab/'normal.bin').read_bytes()))==info['visual']['normal']['sha']
    print('Verified',len(manifest['src']),'sources and site packs')


def verify_data(make):
    ref=dataset('native.jsonl')
    web=dataset('chrome.jsonl')
    checks=one('checks.json')
    table=[['j','condition','native','chrome','native_steps','chrome_steps','same_phases','same_requests',
        'same_force_events','native_item_cm','chrome_item_cm','native_basket_cm','chrome_basket_cm',
        'native_hit','chrome_hit','native_valid','chrome_valid']]
    for (j,mode),a in sorted(ref.items()):
        b=web[j,mode]
        for r in [a,b]:
            assert r['seed']==141196+j
            assert len(r['actions_sha256'])==64
            assert set(r['requests'])<={'0','1','3'}
            assert r['phases'][0]==[0,'look']
            if mode.startswith('none'):
                assert r['success']==r['hit']
            else:
                assert r['push_seed']==38626075+j
                assert r['success']==all(r[k] for k in ['valid_push','released','hit','withdrew','lifted'])
        table.append([j,mode,int(a['success']),int(b['success']),a['steps'],b['steps'],
                      *(int(a[k]==b[k]) for k in ['phases','requests','events']),
                      *(r.get(k,'') for k in ['item_cm','basket_cm'] for r in [a,b]),
                      *(r.get(k,'') for k in ['hit','valid_push'] for r in [a,b])])
    for mode,data in checks['pairs'].items():
        keys=[k for k in ref if mode=='all' or k[1]==mode]
        assert len(keys)==data['count']
        assert sum(ref[k]['success'] for k in keys)==data['native']
        assert sum(web[k]['success'] for k in keys)==data['chrome']
        for field,(n,total) in data['equal'].items():
            active=[k for k in keys if field in ref[k]]
            assert len(active)==total and sum(ref[k][field]==web[k][field] for k in active)==n
        print(mode, data['native'],data['chrome'],data['equal']['success'][0])
    assert all(x['same'] for x in checks['traced'].values())
    assert checks['demo']['result']['steps']==217
    steps=sum(25*(10+a['steps']+20) for a in ref.values())
    label,count,peak=(here/'shadow.txt').read_text().strip().split(' ',2)
    assert label=='Shadow' and int(count)==steps
    assert json.loads(peak)=={'qpos':0.,'qvel':0.,'xpos':0.,'site_xpos':0.}
    print('Native substeps',steps)
    if make:
        with (here/'pairs.csv').open('w',newline='') as f:
            writer(f,lineterminator='\n').writerows(table)
    else:
        from csv import reader
        assert list(reader((here/'pairs.csv').open()))==[[str(x) for x in row] for row in table]
    samples=one('samples.json')
    arr=samples['starts']
    assert [s['j'] for s in arr]==list(range(30,50))
    rec=samples['recording']
    assert rec['values']['count']==217*7
    assert rec['native']==rec['chrome']==checks['demo']['result']['sha256']
    assert rec['values']['exact']==217*7 and rec['phases']==218
    for s in arr:
        assert abs(s['exposure']-.498)<1e-12
        assert s['numeric']['ctrl']['count']==9*250
        assert s['front']['count']==s['wrist']['count']==256*256*3
    ui=one('ui.json')
    assert ui['first']==one('picker.json')['first']==one('public.json')['first']==arr[18]['front']['chrome']
    assert one('public.json')['sourcesLoaded']==18
    assert all(not s['overflow'] and not s['intersect'] for s in ui['sizes'].values())
    assert {r['label'] for r in ui['cases']} >= {'retry','basket','basket-frozen','zh-verification'}
    for key in ['qpos','qvel','ctrl','warmStart']:
        print(key,'max',max(x['numeric'][key]['max'] for x in arr))
    for k in ['front','wrist']:
        print(k,'MAE',sum(x[k]['mae'] for x in arr)/len(arr),'P95 max',max(x[k]['p95'] for x in arr))
        assert checks['traced']['both']['first'][k]==arr[18][k]['chrome']


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--policy',type=Path)
    parser.add_argument('--libero',type=Path)
    parser.add_argument('--csv',action='store_true')
    parser.add_argument('--only-assets',action='store_true')
    args=parser.parse_args()
    verify_assets(args)
    if not args.only_assets:
        verify_data(args.csv)
