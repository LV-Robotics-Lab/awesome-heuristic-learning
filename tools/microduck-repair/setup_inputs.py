"""Fetch and verify the local inputs for this one Microduck release. No imported project modules."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
import tarfile
import tempfile
import time
from urllib.request import urlopen
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
MANIFEST = json.loads((HERE/'inputs.json').read_text())
PINS = json.loads((HERE/'pins.json').read_text())
URL = 'https://github.com/joeldushouyu/microduck-heuristic-repair-test/releases/download/v0.1/runs.tar.gz'
RELEASE = [392083843,'a7e83233df652444e132ccb06447d2884a8cf2df2af45682d3af1dfe911dc861']


def verified(blob, size, digest):
    return len(blob) == size and sha256(blob).hexdigest() == digest


def destination(root, name):
    out = root/name
    if out.is_symlink() or not out.resolve().is_relative_to(root):
        raise ValueError('Unsafe destination '+name)
    out.parent.mkdir(parents=True,exist_ok=True)
    return out


def download(root, name, urls, size, digest, offline):
    out = destination(root,name)
    if out.exists():
        with out.open('rb') as f:
            h=sha256()
            while block:=f.read(1024*1024):
                h.update(block)
        if out.stat().st_size!=size or h.hexdigest()!=digest:
            raise ValueError('Existing file has a different digest '+name)
        return out
    if offline:
        raise FileNotFoundError(name)
    print('Download',name,flush=True)
    for attempt in range(3):
        for url in urls:
            try:
                with tempfile.TemporaryDirectory(dir=out.parent) as stage:
                    tmp=Path(stage)/'asset'
                    h=sha256()
                    with urlopen(url,timeout=120) as response,tmp.open('xb') as f:
                        while block:=response.read(512*1024):
                            if f.tell()+len(block)>size:
                                raise ValueError('Unexpected size')
                            h.update(block)
                            f.write(block)
                    if h.hexdigest()!=digest or tmp.stat().st_size!=size:
                        raise ValueError('Unexpected digest')
                    tmp.replace(out)
                    return out
            except (OSError,ValueError) as exc:
                last=exc
        time.sleep(attempt+1)
    raise RuntimeError('Failed to get verified '+name) from last


def materialize(root, offline):
    for top,entry in MANIFEST.items():
        repo,ref=entry['repo'],entry['commit']
        for path,pin in entry['files'].items():
            urls = [f'https://raw.githubusercontent.com/{repo}/{ref}/{quote(path)}',
                    f'https://cdn.jsdelivr.net/gh/{repo}@{ref}/{quote(path)}']
            download(root,top+'/'+path,urls,*pin,offline)
    archive=download(root,'runs.tar.gz',[URL],*RELEASE,offline)
    wanted={}
    for key,pin in PINS.items():
        env,job,version=key.split('/')
        group='opus' if version=='repair' else 'frozen_phase1'
        wanted[f'runs_v2/{env}/{job}/{group}/0/result.json']=pin['shaResult']
        if version=='repair':
            wanted[pin['source'].removeprefix('release/')]=pin['sha']
    # Never let archive paths, permissions or links determine what gets written.
    with tarfile.open(archive,'r|gz') as tar:
        for item in tar:
            if item.name not in wanted:
                continue
            if not item.isfile() or item.size>250_000:
                raise ValueError(item.name)
            data=tar.extractfile(item).read()
            if not verified(data,item.size,wanted.pop(item.name)):
                raise ValueError(item.name)
            out=destination(root,'release/'+item.name)
            if out.exists():
                if out.read_bytes()!=data:
                    raise ValueError('Existing file differs '+item.name)
            else:
                out.write_bytes(data)
            if not wanted:
                break
    if wanted:
        raise ValueError('Missing pinned files '+str(list(wanted)))
    print('Verified all inputs in',root)


if __name__=='__main__':
    cli=ArgumentParser(description=__doc__)
    cli.add_argument('folder',type=Path)
    cli.add_argument('--offline',action='store_true')
    cfg=cli.parse_args()
    materialize(cfg.folder.resolve(),cfg.offline)
