"""Refresh the licensed source snapshot, then hash the browser components."""
import hashlib
import json
import shutil
from pathlib import Path
from native import ROOT,HERE,SOURCE,check

DIST=HERE.parents[1]/'docs/lab/hl3550'

def package():
    check()
    for name,dest in [('LICENSE','LICENSE-cooleryu.txt'),('env/arena.py','arena.py'),('policy.py','policy.py')]:
        shutil.copyfile(ROOT/name,DIST/dest)
    index={k:hashlib.sha256((DIST/k).read_bytes()).hexdigest() for k in
           ('arena.py','policy.py','bridge.py','sensor.bin')}
    text=f"export const revision='{SOURCE['commit']}';\nexport const files="+json.dumps(index,indent=2)+";\n"
    (DIST/'digests.js').write_text(text)

if __name__=='__main__':package()
