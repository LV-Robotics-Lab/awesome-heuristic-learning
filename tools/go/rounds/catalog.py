"""Build the browser manifest and independently recount both development series."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

from instrument import observe
from rounds_data import (WEB, REV, SIDES, SEED, RIVALS, key, lineage, digest, checked,
                         records, opening, weights)


def development(go,v):
    total=Counter()
    wins=Counter()
    for row in records(go,v+'/development.csv.gz'):
        k=int(row['round']),row['opponent']
        total[k]+=1
        wins[k]+=int(row['wins'])
    if len(total)!=301*len(RIVALS) or set(total.values())!={32}:
        raise ValueError(v)
    return wins


def manifest(go,cache,output=WEB,partial=False):
    rows=lineage(go)
    data={'revision':REV,'seed':SEED,'opening':opening(go),'series':{}}
    for v in SIDES:
        tables={}
        modules={}
        rounds=[]
        wins=development(go,v)
        for i in range(301):
            name=key(v,i)
            r=rows[name]
            s=r['series']+'/'+r['source']
            code=checked(go,s,r['source_sha256'])
            if r['module']==name:
                wasm=output/'wasm'/(name+'.bin')
                size=0
                sha=''
                if wasm.exists() or not partial:
                    binary=gzip.decompress(wasm.read_bytes())
                    size=len(binary)
                    sha=digest(binary)
                src=code.decode()
                _,lines=observe(src,v)
                source=src.splitlines()
                modules[i]=dict(bytes=len(code),sha=r['source_sha256'],wasm=sha,
                                length=size,lines=lines,
                                snippets={n:source[n-1].strip() for n in set(lines.values())})
            if r['table']==i:
                path=v+'/'+r['weights']
                file=go/path
                length=weights(go,cache,r).stat().st_size
                raw=file.read_bytes()
                if raw.startswith(b'version https://git-lfs'):
                    token=raw.decode().split()
                    n=int(token[-1])
                    sha=token[3].split(':')[-1]
                else:
                    n=len(raw)
                    sha=digest(raw)
                tables[i]=dict(path=r['weights'],bytes=length,sha=r['weights_sha256'],
                               download=n,archive=sha)
            score=[int(r[p]) for p in RIVALS]
            if score!=[wins[i,p] for p in RIVALS]:
                raise ValueError(name)
            rounds.append(dict(first=r['first'],source=int(r['module'].split('-')[1]),
                               weights=r['table'],wins=score))
        data['series'][v]=dict(rounds=rounds,modules=modules,tables=tables)
    return data


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('go',type=Path)
    ap.add_argument('cache',type=Path)
    ap.add_argument('--output',type=Path,default=WEB)
    ap.add_argument('--partial',action='store_true')
    args=ap.parse_args()
    catalog=manifest(args.go,args.cache,args.output,args.partial)
    dest=args.output/'catalog.json'
    content=json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+'\n'
    dest.write_text(content)
    for v,g in catalog['series'].items():
        print(v,len(g['rounds']),len(g['modules']),len(g['tables']))
    print(len(content),digest(content.encode()))
