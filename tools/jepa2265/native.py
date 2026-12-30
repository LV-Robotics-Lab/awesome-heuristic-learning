"""Optional local check with the original renderer, dynamics and scorer."""
import ast
import json
from pathlib import Path
import sys
import zlib
from pack import check, sha

def plaintext(file):
    # The pinned literal is parsed as inert bytes. No wrapper is imported.
    raw=file.read_bytes()
    if sha(raw)!='1b7a4cec222f6214609ee88d492c8381392ce94ec736ce7fc99941807ad28b8e':
        raise ValueError('Unexpected input')
    digits=ast.parse(raw).body[2].iter.args[1].value
    n=3
    for c in map(ord,digits):
        if c<128:
            n=139*n+c+13-int(c>13)
        else:
            n=19321*n+c
    inflater=zlib.decompressobj(-15)
    text=inflater.decompress(n.to_bytes(1902,'big'),4051)
    if not inflater.eof or inflater.unused_data or inflater.unconsumed_tail or len(text)!=4050:
        raise ValueError('Unexpected stream')
    return text

def run(src,rgb,indices):
    check(src)
    sys.path.insert(0,str(src.resolve()))
    from benchmark.scene import run
    from benchmark import scene
    manifest=(rgb/'results/match/cases.jsonl').read_bytes()
    if sha(manifest)!='b3363d43af3e09e15584cf8a21542de1d74d2206a8fdde59188d142fdbd1b8c6':
        raise ValueError('Manifest mismatch')
    rows=list(map(json.loads,manifest.splitlines()))
    programs={}
    for name,text,digest in (
        ('brian',plaintext(src/'main.py'),'6c548a9d82977cd0db75d7744a7082b9702e0a29871f1f303f99ea8c92a60cd5'),
        ('release',(rgb/'compact.py').read_bytes(),'dda25febf82a5268db50dfce63e8400ccc6c4543075b3d0483989eca0dba9c21')):
        if sha(text)!=digest:raise ValueError('Unreviewed source')
        namespace={'__name__':'program'}
        exec(compile(text,'program.py','exec'),namespace)
        programs[name]=namespace['policy']
    for i in indices:
        scene._MODEL_CACHE.clear()
        for name,policy in programs.items():
            stats=run(rows[i]['scene'],policy)
            print(json.dumps(dict(layout=i,revision=name,result=stats)),flush=True)

if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]),list(map(int,sys.argv[3:])) or [0])
