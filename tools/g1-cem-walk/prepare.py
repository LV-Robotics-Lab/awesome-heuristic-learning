"""Verify a fixed G1 release and prepare only redistributable runtime assets."""
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile
from urllib.request import urlopen
import argparse

HERE = Path(__file__).resolve().parent
PINS = json.loads((HERE/'inputs.json').read_text())
DEMO = 'demos/g1_heuristic_walk/'
ROBOT = 'unitree_robots/g1/'
digest = lambda data:hashlib.sha256(data).hexdigest()
compact = lambda x:json.dumps(x,separators=(',',':'))


def verified(folder, offline=False):
    for prefix,d,owner,rev in [
        (DEMO,{**PINS['files'],'artifacts/evaluation.json':[None,PINS['exam']]},PINS['repo'],PINS['commit']),
        (ROBOT,PINS['model'],PINS['modelRepo'],PINS['modelRef'])
    ]:
        for path,(size,h) in d.items():
            local=folder/prefix/path
            if local.exists():
                data=local.read_bytes()
            else:
                if offline: raise FileNotFoundError(local)
                with urlopen(f'https://raw.githubusercontent.com/{owner}/{rev}/{prefix}{path}',timeout=45) as req:
                    data=req.read((size or 500_000)+1)
            if digest(data)!=h:
                raise ValueError(path)
            if not local.exists():
                local.parent.mkdir(exist_ok=True,parents=True)
                local.write_bytes(data)


def pack(root,folder,site,out,offline=False):
    verified(folder,offline)
    out.mkdir(parents=True,exist_ok=True)
    existing=site/'lab/dyno'
    prior=json.loads((existing/'manifest.json').read_text())['scene']
    chunks=gzip.decompress((existing/prior['file']).read_bytes())
    if digest(chunks)!=prior['hash']:raise ValueError('Invalid shared G1 mesh bank')
    present={}
    at=0
    for _,n in prior['files']:
        present[digest(chunks[at:at+n])]=at
        at+=n
    units={}
    supplement=bytearray()
    for path,(n,d) in PINS['model'].items():
        if d in present:
            units[path]=[0,present[d],n]
        else:
            units[path]=[1,len(supplement),n]
            supplement.extend((folder/ROBOT/path).read_bytes())
    (out/'scene.bin').write_bytes(gzip.compress(supplement,compresslevel=9,mtime=0))
    archive=root/'npm.tgz'
    if not archive.exists():
        if offline:raise FileNotFoundError(archive)
        with urlopen(PINS['mujoco'],timeout=45) as req:data=req.read(10_000_000)
    else:
        data=archive.read_bytes()
    if 'sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode()!=PINS['integrity']:
        raise ValueError('Unexpected MuJoCo package')
    if not archive.exists():archive.write_bytes(data)
    with tarfile.open(mode='r:gz',fileobj=io.BytesIO(data)) as f:
        wasm=f.extractfile('package/mujoco.wasm').read()
        (out/'mujoco.js').write_bytes(f.extractfile('package/mujoco.js').read())
        (out/'wasm.bin').write_bytes(gzip.compress(wasm,compresslevel=9,mtime=0))
    import mujoco
    if mujoco.__version__ != '3.10.0':
        raise RuntimeError('Expected MuJoCo 3.10.0')
    m=mujoco.MjModel.from_xml_path(str(folder/ROBOT/'scene.xml'))
    metadata=dict(jointFlags=m.jnt_actfrclimited.astype(int).tolist(),repo=PINS['repo'],rev=PINS['commit'],folder=DEMO,files=PINS['files'],scene=units,
      units=[['../dyno/'+prior['file'],len(chunks),prior['hash']],['scene.bin',len(supplement),digest(supplement)]],
      wasm=['wasm.bin',len(wasm),digest(wasm)])
    (out/'manifest.js').write_text('export const meta='+compact(metadata)+';\n')
    print(len(units),'verified Unitree files,',sum(int(x[0]==0) for x in units.values()),'shared')
    print('Only the Unitree robot, official MuJoCo bindings and integrity metadata went to',out)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workspace',type=Path)
    parser.add_argument('--site',type=Path,default=HERE.parents[1]/'docs')
    parser.add_argument('--offline',action='store_true')
    opts=parser.parse_args()
    root=opts.workspace.resolve()
    pack(root,root/'src',opts.site,root/'build',opts.offline)
