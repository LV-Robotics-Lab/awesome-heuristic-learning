"""Check the pinned source tree, the packaged code and the unbundled log manifest."""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import subprocess
import sys

from settings import PIN, LAB, HERE


def meta(name):
    return json.loads((LAB/name).read_text().split('=',1)[1].rstrip(';\n '))


def blobs(src,tree):
    if tree:
        report=json.loads(tree.read_bytes())
        assert report['sha']==PIN and not report['truncated']
        return {x['path']:x['sha'] for x in report['tree'] if x['type']=='blob'}
    raw=subprocess.check_output(['git','-C',src,'ls-tree','-r','-z',PIN])
    out={}
    for line in raw.decode().split('\0'):
        if line:
            meta,path=line.split('\t')
            mode,kind,digest=meta.split()
            if kind=='blob':
                out[path]=digest
    return out


def main(src,tree,output):
    files=blobs(src,tree)
    for path,digest in files.items():
        f=(src/path).resolve()
        assert f.is_relative_to(src)
        data=f.read_bytes()
        assert hashlib.sha1(b'blob %d\0'%len(data)+data).hexdigest()==digest,path
    m=meta('sources.js')
    assert m['rev']==PIN
    data=gzip.decompress((LAB/'sources.bin').read_bytes())
    assert m['digest']==hashlib.sha256(data).hexdigest()
    package=json.loads(data)
    assert len(package)==m['count']
    for path,txt in package.items():
        assert path in files and txt.encode()==(src/path).read_bytes(),path
        assert 'hardware_adapter' not in path and not path.startswith('data/'),path
    images={**m['files'],**meta('ledger.js')}
    assert len(images)==254
    for path,values in images.items():
        raw=(src/m['trial']/path).read_bytes()
        assert len(raw)==values['bytes'] and hashlib.sha256(raw).hexdigest()==values['sha'],path
    sys.path.insert(0,str(src))
    from hl.scripts.verify_provenance import compute_dir_sha256
    dirs={'r13':'hl/policy','r12':'releases/release_r12','v1':'releases/release_sim_v1'}
    programs={}
    for version,path in dirs.items():
        modules=[name for name in files if name.startswith(path+'/')]
        assert set(modules)<=package.keys()
        params=json.loads(package[path+'/parameters.json'])
        programs[version]=dict(path=path,sha256=compute_dir_sha256(src/path),files=len(modules),
                               scalar_keys=sum(type(v) in (int,float) for v in params.values()),
                               vector_lengths={k:len(v) for k,v in params.items() if isinstance(v,list)})
    summary=dict(commit=PIN,blobs_checked=len(files),unmodified_sources=len(package),
                 default_trial_inputs=len(m['files']),local_folder_inputs=len(images),programs=programs)
    output.write_text(json.dumps(summary,indent=2)+'\n')
    print(json.dumps(summary,indent=2))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('src',type=Path)
    p.add_argument('--tree',type=Path,help='Optional recursive Git tree API response for a source archive')
    p.add_argument('--output',type=Path,default=HERE/'manifest.json')
    args=p.parse_args()
    main(args.src.resolve(),args.tree,args.output)
