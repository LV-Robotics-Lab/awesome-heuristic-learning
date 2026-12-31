"""Package the public RUHL policy and the four source files defining our selected tests."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

REF = 'ec38d04bb5511ff43bd4b3a071b4c8588ea43e71'
PREFIX = 'XPolicyLab/policy/RUHL/'
TESTS = {'test_engine.py', 'test_r14_dynmem.py', 'test_r36_conveyor.py', 'test_w5_dynmem.py'}
ROOT = Path(__file__).resolve().parents[2] / 'docs' / 'lab' / 'ruhl'
DIGEST = lambda data: sha256(data).hexdigest()


def read(project):
    def git(*args):
        return subprocess.check_output(['git','-C',str(project),*args])
    names = git('ls-tree','-r','--name-only',REF,PREFIX).decode().splitlines()
    files = {}
    for path in sorted(names):
        name = path[len(PREFIX):]
        if name.endswith('.py') and '/' not in name and (not name.startswith('test_') or name in TESTS):
            files[name] = git('show',REF+':'+path)
    return files, git('show',REF+':LICENSE')


def save(files, license_text):
    assert len(files)==37 and set(files).issuperset(TESTS)
    assert DIGEST(files['deploy.py'])=='a2021a3b5859674c9dcafcdb116c8e7984eb327909f4b8e6e9be35c4be258f10'
    assert b'Copyright (c) 2026 Xingwu Zhang' in license_text
    programs = {k:files[k].decode('utf8') for k in sorted(files)}
    data = json.dumps(programs,ensure_ascii=False,separators=(',',':')).encode()
    payload = bytearray(gzip.compress(data,compresslevel=9,mtime=0))
    payload[9] = 255
    (ROOT/'ruhl.json.gz').write_bytes(payload)
    (ROOT/'LICENSE.txt').write_bytes(license_text)
    hashes = {
        'repo':'xwzhang221/RUHL','sha':REF,'prefix':PREFIX,
        'source':DIGEST(payload),'json':DIGEST(data),'license':DIGEST(license_text),
        'adapter':DIGEST((ROOT/'observe.py').read_bytes()),
        'files':{k:{'bytes':len(files[k]),'sha256':DIGEST(files[k])} for k in sorted(files)}
    }
    meta = (json.dumps(hashes,indent=2)+'\n').encode()
    (ROOT/'pins.json').write_bytes(meta)
    (ROOT/'pin.js').write_text(f"export const sha='{REF}', pinsHash='{DIGEST(meta)}';\n")
    print('Verified original modules',len(files),'bytes',sum(map(len,files.values())),'compressed',len(payload))

if __name__=='__main__':
    save(*read(Path(sys.argv[1])))
