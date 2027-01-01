"""Recheck browser and native decisions, preserving one row per measured position."""
import argparse
import csv
import gzip
import json
import struct
from pathlib import Path
from native import vertex
from rounds_data import SIDES, PRESETS, WEB, SEED, REV, key, digest


def read(path):
    return json.loads(path.read_text())


def report(work, web):
    db = read(web / 'catalog.json')
    if (db['revision'],db['seed']) != (REV,SEED):
        raise ValueError('Wrong source or seed')
    for v in SIDES:
        group=db['series'][v]
        unique={}
        for n,r in enumerate(group['rounds']):
            unique.setdefault(r['first'],[]).append(n)
        for first,rounds in unique.items():
            r=group['rounds'][first]
            if first != rounds[0] or any((r['source'],r['weights']) !=
                (group['rounds'][n]['source'],group['rounds'][n]['weights']) for n in rounds):
                raise ValueError((v,rounds))
            mod=key(v,r['source'])
            who=key(v,first)
            js=read(work/'browser'/(who+'.json'))
            native=read(work/'native'/(who+'.json'))
            wasm=digest(gzip.decompress((web/'wasm'/(mod+'.bin')).read_bytes()))
            plain=digest(gzip.decompress((work/'plain'/(mod+'.bin')).read_bytes()))
            if not (js['plain']==plain and js['wasm']==wasm==group['modules'][str(r['source'])]['wasm']):
                raise ValueError((who,'module mismatch'))
            if len(native)!=len(PRESETS) or len(js['scores'])!=len(PRESETS):
                raise ValueError((who,'incomplete'))
            for ply,c,j in zip(PRESETS,native,js['scores']):
                root=c['counts']
                top=max([361,*range(361)],key=root.__getitem__)
                sha=digest(struct.pack('<362i',*root))
                if not (c['ply']==j['ply']==ply and sha==j['nativeRoot']
                        and c['sims']==j['nativeSim'] and vertex(top)==c['choice']==j['native']
                        and (sha==j['root'])==(j['diff']==0)):
                    raise ValueError((who,ply))
                yield dict(series=v,source_round=r['source'],weights_round=r['weights'],
                    first=first,occurrences=len(rounds),ply=ply,seed=SEED,
                    native=c['choice'],browser=j['browser'],top_weight=j['score'],
                    native_sims=c['sims'],browser_sims=j['browserSim'],trace_rows=j['events'],
                    differing_points=j['diff'],native_sha256=sha,browser_sha256=j['root'],
                    chromium=js['version'])


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('work',type=Path)
    ap.add_argument('--web',type=Path,default=WEB)
    ap.add_argument('--csv',type=Path,default=Path(__file__).with_name('decisions.csv'))
    args=ap.parse_args()
    rows=list(report(args.work,args.web))
    with args.csv.open('w',newline='') as file:
        writer=csv.DictWriter(file,list(rows[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    n=len(rows)
    ok=sum(not r['differing_points'] and r['native']==r['browser']
           and r['native_sims']==r['browser_sims'] for r in rows)
    if sum(r['occurrences'] for r in rows)!=602*len(PRESETS):
        raise ValueError('incomplete coverage')
    print(n,'measurements,',ok,'exact,',sum(r['native_sims'] for r in rows),
          'new simulations,',sum(r['trace_rows'] for r in rows),'events')
    if ok!=n:
        raise SystemExit('See differing counts or moves in the output CSV')


if __name__=='__main__':
    main()
