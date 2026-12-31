"""Verify input snapshots, then check a finished paired report without any integration."""
from __future__ import annotations

import argparse
from collections import Counter
from decimal import Decimal
import json
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import phase_check as pc

require = pc.require


def check(repo, output=None, data_only=False):
    pins = json.loads((HERE/'pins.json').read_text())
    files=pins['sha256']
    if data_only:
        files={k:v for k,v in files.items() if k.endswith('.csv') or
               k in ('docs/lab/pen/inputs.js','docs/lab/pen/dex5s.bin','docs/lab/pen/releases.bin')}
        print('Data-only check. The implementation and engine files are outside this check.')
    for name,expected in files.items():
        require(pc.digest((repo/name).read_bytes())==expected, name)
    print('Verified',len(files),'site inputs against',pins['site_commit'])
    tables,info = pc.audit(repo)
    print('Exact start selection for 128 + 1024 releases, center e2 =',pc.CENTER_E2)
    require(info['missing_distinct_integrations_per_backend']['centered_2x2']==2599,'worklist')
    if output is None:
        return
    meta = json.loads((output/'summary.json').read_text())
    new = pc.index(pc.table(output/'additional.csv'),'seed','tick')
    require(len(new)==2599,'expected 2599 new pairs')
    groups = ('center_blind','height','direction_center','original')
    require(meta['center_xyz_m']==list(pc.CENTER) and meta['noiseless_center_e2']==pc.CENTER_E2,'midpoint')
    require(meta['native']['plan']==meta['wasm']['plan'] and
            meta['native']['mujoco']==meta['wasm']['mujoco']=='3.15.0','plan and engines')
    def gap(a):
        return abs(Decimal(format(float(a['native_turns']),'.2f'))-Decimal(a['wasm_turns']))
    def disagrees(a):
        return (a['wasm_outcome']=='Pass')!=bool(int(a['native_pass']))
    summary=meta['new']
    require(summary['distinct_runs_per_engine']==len(new) and
            summary['native_steps']==12000*len(new) and summary['native_commands']==3000*len(new),
            'integration count')
    for backend,field in [('wasm_steps','wasm_steps'),('wasm_commands','wasm_control_writes')]:
        require(summary[backend]==sum(int(r[field]) for r in new.values()),backend)
    require(sum(gap(a)==0 for a in new.values())==summary['same_turns_2dp'],'turn agreement')
    require(float(max(map(gap,new.values())))==summary['max_turns_gap_2dp'],'largest turn difference')
    require({k for k,a in new.items() if disagrees(a)}==
            {(a['seed'],a['tick']) for a in summary['disagreements']},'new verdicts')
    seen=set()
    smoke=pc.table(output/'smoke.csv')
    require(len(smoke)==8,'control count')
    lookup,_=pc.grid(repo)
    for row in smoke:
        s,k,mode=int(row['seed']),int(row['tick']),row['mode']
        require(mode in groups and s in pc.RELEASES['validation'],'control type')
        require(k==tables['validation'][s-pc.RELEASES['validation'].start][mode+'_tick'],s)
        prev=tuple(row['previous_'+key] for key in ['wasm_seconds','wasm_turns','wasm_outcome',
                                                  'native_turns','native_pass'])
        actual=(row['wasm_seconds'],row['wasm_turns'],row['wasm_outcome'],
                format(float(row['native_turns']),'.2f'),row['native_pass'])
        require(actual==prev==lookup[s,k],('control',s,k))
        seen.add((mode,int(row['native_pass'])))
    require(seen=={(m,flag) for m in groups for flag in [0,1]},'control coverage')
    used = Counter()
    for group,n in [('selection',128),('validation',1024)]:
        f = output/f'factors-{n}.csv'
        saved = pc.table(f)
        modes = [*groups,'fixed13']
        if n==128:
            modes.extend(['blind','direction_zero','fixed36'])
        require(len(saved)==n, f.name)
        for expected,row in zip(tables[group],saved,strict=True):
            s = int(row['seed'])
            require(s==expected['seed'],s)
            require(all(float(row[key])==expected[key] for key in ('z_world_m','e2','e3','e4')),s)
            for m in modes:
                k = int(row[m+'_tick'])
                require(k==expected[m+'_tick'],(s,m))
                fields = ('seconds','turns','outcome','native_turns','native_pass')
                actual = [row[m+'_'+name] for name in fields]
                if expected[m+'_outcome']:
                    want = [expected[m+'_'+name] for name in fields]
                    tag = 'grid' if n==128 else ('observed' if k==expected['original_tick'] else 'fixed13')
                else:
                    tag = 'new'
                    a = new[s,k]
                    require(m in a['modes'].split('+'),(s,k,m))
                    used[s,k]+=1
                    want = [a['wasm_seconds'],a['wasm_turns'],a['wasm_outcome'],
                            format(float(a['native_turns']),'.2f'),a['native_pass']]
                    require(int(a['wasm_steps'])==round(float(a['wasm_seconds'])*200),s)
                    require(int(a['wasm_control_writes'])==math.ceil(int(a['wasm_steps'])/4),s)
                require(actual==want and row[m+'_source']==tag,(s,m,actual,want))
                require((int(float(actual[0])==60) or actual[2]=='Dropped') and
                        (actual[2]!='Pass' or float(actual[1])>=10),s)
        for m in modes:
            ref=meta[group]['modes'][m]
            def count(fn):
                return sum(fn(r) for r in saved)
            require(count(lambda r:r[m+'_outcome']=='Pass')==ref['wasm_pass'],m)
            require(count(lambda r:r[m+'_native_pass']=='1')==ref['native_pass'],m)
            require(count(lambda r:r[m+'_outcome']=='Dropped')==ref['dropped'],m)
            require(count(lambda r:r[m+'_outcome']=='Fail')==ref['other_fail'],m)
            require(count(lambda r:r[m+'_outcome']=='Dropped' and
                          float(r[m+'_seconds'])<1)==ref['dropped_before_1s'],m)
            require(Counter(r[m+'_tick'] for r in saved)==ref['tick_counts'],m)
            require(Counter(r[m+'_source'] for r in saved)==ref['source'],m)
            require(count(lambda r:(r[m+'_outcome']=='Pass')==(r[m+'_native_pass']=='1'))==ref['same_flag'],m)
            require(count(lambda r:Decimal(r[m+'_turns'])==Decimal(r[m+'_native_turns']))==ref['same_turns_2dp'],m)
        for backend in ('native','wasm'):
            for key,cell in meta[group][backend+'_pairs'].items():
                if key=='interaction':
                    continue
                left,right=key.split('_to_')
                def flag(r,m):
                    return int(r[m+'_native_pass']) if backend=='native' else int(r[m+'_outcome']=='Pass')
                results=Counter((flag(r,left),flag(r,right)) for r in saved)
                require([cell[k] for k in ('both','rescued','lost','neither')]==
                        [results[k] for k in ((1,1),(0,1),(1,0),(0,0))],key)
                require(round(100*(cell['rescued']-cell['lost'])/n,6)==cell['delta_pp'],key)
        print('Checked',n,'rows across',len(modes),'conditions')
    require(set(used)==set(new) and sum(used.values())==summary['mode_assignments']==2824,'coverage')
    print('Every missing centered condition has a measured native and WASM result')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo',type=Path,default=Path.cwd())
    parser.add_argument('--report',type=Path)
    parser.add_argument('--data-only',action='store_true',
                        help='Check release data, scene and CSVs only. Skip implementation hashes.')
    args=parser.parse_args()
    check(args.repo,args.report,args.data_only)
