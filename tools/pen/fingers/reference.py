"""Build the Dex5-S hand comparison and run the pinned CPU evaluator serially."""
import argparse
import csv
import gzip
import hashlib
import importlib.util
import json
import time
from pathlib import Path

import mujoco as mj
import numpy as np

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[2] / 'docs/lab/pen/fingers'
PIN = '719dc26bd6745db11ee4ee2d72cabc9f905c57b9'
FIRST = 845230
SPLITS = 'TABCDE'
SIZE = 128
SCENES = ('base', 'thick-base', 'thick-adj')
HEADER = ('group','split','seed','hold','sequence','passed','turns','touch','floor','end','warning')


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def checked(root):
    if mj.__version__ != '3.15.0' or np.__version__ != '2.2.6':
        raise RuntimeError('Use mujoco==3.15.0 and numpy==2.2.6')
    hashes = json.loads((HERE / 'sha256.json').read_text())
    for name, sig in hashes.items():
        if digest((root/name).read_bytes()) != sig:
            raise ValueError(name)
    spec = importlib.util.spec_from_file_location('fingers_sim', root/'runtime/simulate.py')
    env = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(env)
    return env, hashes


def cases(root, hashes):
    read = lambda name: json.loads((root / 'data' / (name+'.json')).read_bytes())
    official = read('robustness')
    fixed = read('summary')['policies']
    config = read('policies')
    other = read('generalized')['cells']
    methods = {k: read(k)['cells'] for k in ['meta-loop-official','meta-loop-generalize']}
    assert [d['id'] for d in config] == list(SCENES)
    factors = [[1.0]*22]
    names = []
    for i,h in enumerate(official['hands'],1):
        assert h['id'] == f'hand-{i}' and h['handSeed'] == 20261231+i
        assert [j['body'] for j in h['factors']] == list(range(2,24))
        names = [j['name'] for j in h['factors']]
        factors.append([j['factor'] for j in h['factors']])
    scripts, groups, expected = {}, {}, {}
    for i, cfg in enumerate(config):
        for hand in range(6):
            hid = f'hand-{hand}'
            cell = cfg['id']+':'+hid
            picked = cfg['handScripts'].get(hid)
            def add(mode, path):
                key = f'{i}{hand}{mode}'
                assert key not in groups and path.startswith('runtime/policies/')
                short = path.removeprefix('runtime/policies/')
                scripts[short] = {'hash':hashes[path], 'bytes':(root/path).stat().st_size}
                groups[key] = {'pen':i, 'hand':hand, 'mode':mode, 'script':short}
                return key
            key = add('s','runtime/policies/'+cfg['script'])
            if picked:
                key = add('t','runtime/policies/'+picked)
            data = official['hands'][hand-1]['results'][cfg['id']] if hand else fixed[i]
            if hand:
                assert data.get('script') == picked
            expected[key] = data['results']
            assert len(expected[key]) == SIZE
            if cell in other:
                hold=other[cell]
                # For six pairs the released coarse script already uses the
                # original duration. Isolate phase resolution on the other five.
                if hold['currentHold']!=hold['selectedHold']:
                    assert picked
                    add('a','runtime/policies/'+picked)
                add('g',hold['script'])
            for method, cells in methods.items():
                if cell in cells:
                    add('m',cells[cell]['script'])
    assert len(groups) == 49 and len(scripts) == 28 and len(expected) == 18
    return dict(commit=PIN,first=FIRST,splits=SPLITS,size=SIZE,groups=groups,scripts=scripts,
                factors=factors,names=names), expected


def prepare(root, env, dest, plan):
    dest.mkdir(parents=True, exist_ok=True)
    scene = root/'runtime/scene.npz'
    models = []
    with np.load(scene) as z:
        for wide,key in enumerate(('mjb','mjb_thick')):
            payload = z[key].tobytes()
            m,fr = env.load_scene(scene,wide)
            assert (m.nq,m.nu,m.ngeom,m.nbody) == (29,44,49,25)
            offsets = m.body_pos[2:24].tobytes()
            assert payload.count(offsets) == 1 and payload.index(offsets) == 3452
            assert digest(offsets) == 'ae5258361e8d74a5985000ffb154859121c151db0ebb78794581d5b134eadc83'
            variants = []
            for factors in plan['factors']:
                test,_ = env.load_scene(scene,wide)
                env.apply_hand_factors(test,factors)
                patched = payload[:3452] + test.body_pos[2:24].tobytes() + payload[3980:]
                again = mj.MjModel.from_binary_path('check.mjb',{'check.mjb':patched})
                assert np.array_equal(again.body_pos,test.body_pos)
                variants.append(digest(patched))
            models.append(variants)
    plan['models'] = models
    d = mj.MjData(m)
    drops = np.empty((SIZE*len(SPLITS),13),dtype='<f8')
    for n,row in enumerate(drops):
        row[7:] = env.drop(m,d,FIRST+n)
        row[:7] = d.qpos[22:]
    raw = drops.tobytes()
    plan['releaseHash'] = digest(raw)
    (dest/'drops.bin').write_bytes(gzip.compress(raw,mtime=0))
    (dest/'plan.json').write_text(json.dumps(plan,indent=2)+'\n')
    return drops


def simulate(root, env, plan, author, releases, out, splits, only, count=SIZE):
    out.mkdir(exist_ok=True,parents=True)
    def steps(s):
        return '' if s is None else round(200*s)
    original = env.load_policy
    progress = 0
    started = time.monotonic()
    for code in splits:
        start = SIZE*SPLITS.index(code)
        for key,g in sorted(plan['groups'].items(), key=lambda kv: (kv[0] not in author,kv[0])):
            if only and key not in only:
                continue
            dest = out / (key+'-'+code+'.csv')
            if dest.is_file():
                with dest.open() as f:
                    assert sum(1 for _ in f) == count+1
                continue
            path = root/'runtime/policies'/g['script']
            m,fr = env.load_scene(root/'runtime/scene.npz',g['pen']>0)
            env.apply_hand_factors(m,plan['factors'][g['hand']])
            d = mj.MjData(m)
            tmp = dest.with_suffix('.tmp')
            successes = 0
            with tmp.open('w', newline='') as stream:
                writer = csv.writer(stream,lineterminator='\n')
                writer.writerow(HEADER)
                for n in range(start,start+count):
                    seed = FIRST+n
                    record = {}
                    # Observe the actual play call without touching the returned commands.
                    def traced(file):
                        fn = original(file)
                        if g['mode']=='a':
                            fine = fn.__globals__['_FINE_PHASE']
                            assert fine
                            fine.clear()
                        def call(e):
                            assert np.array_equal(e,releases[n,7:]) and np.array_equal(d.qpos[22:],releases[n,:7])
                            intro,loop = fn(e)
                            rows = np.asarray(loop,dtype='<f8')
                            assert not intro and rows.shape[1] == 22 and len(rows)%8 == 0
                            record['hold'] = len(rows)//8
                            record['sequence'] = digest(rows.tobytes())
                            return intro,loop
                        return call
                    env.load_policy = traced
                    try:
                        a = env.run_drop(m,d,fr,path,seed,record=False,stop_on_hit=True)
                    finally:
                        env.load_policy = original
                    if code == 'T' and key in author:
                        row = author[key][n]
                        for f in ['seed','passed','turns','touched','touchTime','hitTime','warning','startPose']:
                            if a[f] != row[f]:
                                print('DIFFERENCE', key,seed,f,a[f],row[f],flush=True)
                    writer.writerow([key,code,seed,record['hold'],record['sequence'],int(a['passed']),
                                     f"{a['turns']:.4f}",steps(a['touchTime']),steps(a['hitTime']),
                                     steps(a['endTime']),int(a['warning'])])
                    successes += a['passed']
                    progress += 1
                    while (out/'pause').exists():
                        time.sleep(1)
            tmp.replace(dest)
            print(code,key,successes,'/',count,progress,'trials',round(time.monotonic()-started,1),'s',flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--assets',type=Path,default=SITE)
    ap.add_argument('--splits',default='TADEBC')
    ap.add_argument('--mini',action='store_true',help='Only the first T release in each combination')
    ap.add_argument('--groups',nargs='*',default=[])
    args = ap.parse_args()
    source = args.source.resolve()
    env,hashes = checked(source)
    plan,archive = cases(source,hashes)
    invalid = set(args.groups)-plan['groups'].keys()
    if invalid:
        ap.error('Unknown group(s) '+', '.join(sorted(invalid)))
    if not args.splits or len(args.splits)!=len(set(args.splits)) or set(args.splits)-set(SPLITS):
        ap.error('Provide a nonempty subsequence of TADEBC without duplicates')
    releases = prepare(source,env,args.assets,plan)
    simulate(source,env,plan,archive,releases,args.out,'T' if args.mini else args.splits,
             args.groups,1 if args.mini else SIZE)
