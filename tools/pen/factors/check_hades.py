"""Compare published HL-try per-drop outcomes to the site's 16/17.6 mm records.

Only the pinned upstream 365-byte programs and eval.drop are executed. The
published observations and episodes are checked as data. No new integration.
"""
from __future__ import annotations

import argparse
from collections import Counter
from decimal import Decimal
from hashlib import sha1
import json
from pathlib import Path
import runpy
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_native import environment, UPSTREAM, action_hash
import phase_check as pc

CONFIG = dict(UPSTREAM, **{'365b-thick.py':'856e02999b8ace66e52a9cb970f21fcc03d5f7cbc7e811b0c8d4696e3ff6c19e'})
WENG = '0a8b3111993b4d71584fcee4a73641dab42c0d54'
require = pc.require


def transition(left,right):
    return {'both': [s for s in left if left[s] and right[s]],
            'left_only': [s for s in left if left[s] and not right[s]],
            'right_only': [s for s in left if right[s] and not left[s]],
            'neither': [s for s in left if not left[s] and not right[s]]}


def run(repo, unitree, hades, out):
    manifest = json.loads(Path(__file__).with_name('source.json').read_text())
    for path, expected in manifest['gitBlobs'].items():
        data = (hades/path).read_bytes()
        require(sha1(b'blob %d\0'%len(data)+data).hexdigest()==expected,path)
    require(pc.digest((unitree/'365b-thick.py').read_bytes())==CONFIG['365b-thick.py'],'365b-thick.py')
    model,state,friction,article,orig = environment(unitree)
    wide = runpy.run_path(str(unitree/'365b-thick.py'))['play']
    codes = []
    for file in ('365b.py','365b-thick.py'):
        key = 'targetCodes' if file=='365b.py' else 'wideCodes'
        js = repo/'docs/lab/pen'/('inputs.js' if file=='365b.py' else 'thick.js')
        literal = list(map(ord,(unitree/file).read_text().split("'")[1]))
        require(pc.parse_data(js.read_text(),key)==literal,file)
        codes.append([(v+26)%226 for v in literal])
    diffs = [abs(a-b) for a,b in zip(*codes,strict=True)]
    require(sum(x!=0 for x in diffs)==62 and max(diffs)==3,'grip differences')
    results = hades/'results/pen'
    data = {}
    for sub in ('reference','replay','practice','held-out'):
        cfg = json.loads((results/sub/'config.json').read_text())
        require(cfg['article']==WENG and cfg['sha256']==CONFIG and not cfg['dirty'],sub)
        require((cfg['python'],cfg['mujoco'],cfg['numpy'])==('3.12.16','3.15.0','2.2.6'),sub)
        for cond in cfg['conditions']:
            require((cond['height_cm'],cond['mass_g'],cond['gravity_scale'],cond['friction_scale'])
                    ==(0,35,1,1),cond)
        data[sub] = cfg['commit']
    p = repo/'tools/pen'
    a = pc.index(pc.table(p/'native.csv'),'seed')
    b = pc.index(pc.table(p/'results.csv'),'seed')
    c = {(x['grip'],int(x['seed'])):x for x in pc.table(p/'grips.csv')}
    require(len(a)==len(b)==128 and len(c)==256,'CSV sizes')
    drops = pc.releases(repo)
    analysis = dict(revision=manifest['revision'],run_revisions=data,article=WENG,
                    inputs=CONFIG,changed_targets=62,max_change_rad=0.042)
    def observation(s,mode):
        model.dof_frictionloss[:22] = friction[0]
        eye = tuple(map(float,article['drop'](model,state,s)))
        name = mode if mode in pc.REFS else 'original'
        e = pc.masked(eye)[name]
        k = pc.tick(pc.phase(e))
        if s in drops:
            require(max(abs(x-y) for x,y in zip(eye,pc.observe(drops[s])))<1e-12,s)
        j = int(mode=='adjusted')
        target = bytes(codes[j][8*joint+((k+t)%48)//6] for t in range(48) for joint in range(22))
        require(pc.digest(target)==action_hash((orig,wide)[j](e)),(s,mode))
        return k,eye
    def lines(sub,label):
        return [json.loads(x) for x in (results/sub/(label+'.jsonl')).read_text().splitlines()]
    def write(name,rows):
        with (out/name).open('w',newline='') as f:
            pc.write_csv(f,rows)
    def check_record(row, s, mode, mm):
        require((row['seed'],row['policy'],row['diameter_mm'])==(s,mode,mm),row)
        require(abs(state.qpos[24]*100-row['release_cm'])<=.00005001,s)
        require(row['passed']==(row['reason']=='pass')==
                (row['contact_s'] is not None and row['floor_s'] is None and row['turns']>=10),row)
        for name in ('contact_s','floor_s'):
            if row[name] is not None:
                require(abs(row[name]*200-round(row[name]*200))<1e-9,s)
    runs = []
    outcomes = {}
    for site,policy,mm in [('standard','original',16),('wide','original',17.6),('adjusted','adjusted',17.6)]:
        label = f'{policy}-{mm}mm'
        logs = (results/'reference'/(label+'.txt')).read_text().splitlines()
        replay = lines('replay',label)
        flags, delta, early = {}, [], 0
        for s,txt,record in zip(pc.RELEASES['selection'],logs[:-1],replay,strict=True):
            k,_ = observation(s,policy)
            check_record(record,s,policy,mm)
            n,turn,u,v,flag = txt.split()
            require(int(n)==s and (u,v)==('effective','turns') and flag in ('PASS','FAIL'),txt)
            require(record['match'] and record['passed']==(flag=='PASS'),txt)
            require(abs(Decimal(turn)-Decimal(str(record['turns'])))<=Decimal('0.005001'),txt)
            if site=='standard':
                native = a[(s,)]['observed_turns'], a[(s,)]['observed_pass']
                node = b[(s,)]['effective_turns'], int(b[(s,)]['outcome']=='Pass'), b[(s,)]['seconds']
            else:
                x = c[site,s]
                require(k==int(x['tick']),s)
                native = x['native_turns'], x['native_pass']
                node = x['turns'],int(x['pass']),x['seconds']
                if s==845268:
                    trial = json.loads((hades/'docs/media'/policy/'trial.json').read_text())
                    require(trial=={key:v for key,v in record.items() if key!='match'},label)
            require(record['passed']==bool(int(native[1]))==bool(node[1]),s)
            require(native[0]==turn,(txt,native))
            require(Decimal(node[2])==Decimal(str(record['floor_s'] or 60)),s)
            flags[s] = record['passed']
            early += int(record['floor_s'] is not None and record['floor_s']<1)
            difference = Decimal(node[0])-Decimal(turn)
            if difference:
                delta.append([s,turn,node[0],float(difference)])
            runs.append(dict(seed=s,grip=site,mm=mm,tick=k,release_cm=record['release_cm'],
                             contact_s=record['contact_s'],floor_s=record['floor_s'],
                             reference_turns=turn,replay_turns=record['turns'],
                             native_turns=native[0],wasm_turns=node[0],
                             wasm_minus_reference=difference,wasm_seconds=node[2],
                             reference_pass=int(flags[s]),native_pass=native[1],wasm_pass=node[1]))
        outcomes[site] = flags
        require(logs[-1].startswith(f'Passed {sum(flags.values())}/128 '),logs[-1])
        analysis[site] = dict(n=len(flags), passed=sum(flags.values()), before1s=early,
                              wasm_turns_differences=delta,matched_native=128,
                              same_site_wasm_outcome_and_end_time=128)
    write('grip_comparison.csv',runs)
    for a_name,b_name in (('standard','wide'),('wide','adjusted')):
        changes=transition(outcomes[a_name],outcomes[b_name])
        analysis[a_name+'_vs_'+b_name]={k:(v if k.endswith('_only') else len(v)) for k,v in changes.items()}
    lessons=[]
    for sub,seeds in [('practice',range(16)),('held-out',range(1000,1032))]:
        record,flags={},{}
        for mode in pc.REFS:
            counts, ticks = Counter(),Counter()
            flags[mode]={}
            for seed,r in zip(seeds,lines(sub,mode+'-16mm'),strict=True):
                k,eye = observation(seed,mode)
                check_record(r,seed,mode,16)
                counts[r['reason']]+=1
                ticks[k]+=1
                flags[mode][seed]=r['passed']
                lessons.append(dict(group=sub,seed=seed,mode=mode,height_encoded=eye[2],dir_x=eye[3],dir_y=eye[4],
                                    derived_tick=k,release_cm=r['release_cm'],contact_s=r['contact_s'],
                                    floor_s=r['floor_s'],reported_turns=r['turns'],reported_pass=int(r['passed']),
                                    reason=r['reason']))
            record[mode]=dict(n=len(seeds),counts=counts,ticks=dict(sorted(ticks.items())))
        for left,right in [('blind','height'),('height','original')]:
            record[left+'_vs_'+right]=transition(flags[left],flags[right])
        analysis[sub]=record
    write('camera_lesson.csv',lessons)
    (out/'hades_summary.json').write_text(json.dumps(analysis,indent=2)+'\n')
    print('Checked',len(runs),'reference+replay rows and',len(lessons),'lesson rows')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('unitree',type=Path)
    parser.add_argument('hades',type=Path)
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--repo',type=Path,default=Path.cwd())
    args = parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    run(args.repo,args.unitree,args.hades,args.out)
