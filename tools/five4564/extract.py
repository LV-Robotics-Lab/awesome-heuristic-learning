"""Extract only the files needed for the local checks, from the pinned ZIP."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile
from inputs import ARCHIVE, EVIDENCE, FILES, PIN, verify


def extract(archive, root):
    if archive.stat().st_size!=795347 or sha256(archive.read_bytes()).hexdigest()!=ARCHIVE:
        raise ValueError('Expected the published project ZIP at '+PIN)
    root.mkdir(parents=True,exist_ok=False)
    with ZipFile(archive) as z:
        def get(name,digest):
            data=z.read('heuristic-learning-five-tasks/'+name)
            if sha256(data).hexdigest()!=digest:
                raise ValueError('Changed input '+name)
            dest=(root/name).resolve()
            if not dest.is_relative_to(root):
                raise ValueError('Unexpected project path')
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
            return data
        manifest=EVIDENCE+'manifest.json'
        plan=json.loads(get(manifest,FILES[manifest]))
        for name,digest in {**plan['sha256'],**FILES}.items():
            if name!=manifest:
                get(name,digest)
    jobs,_=verify(root)
    print('Verified packed and decoded program, simulator, licenses and',len(jobs),'trials')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    parser.add_argument('new_directory',type=Path)
    args=parser.parse_args()
    extract(args.archive,args.new_directory.resolve())
