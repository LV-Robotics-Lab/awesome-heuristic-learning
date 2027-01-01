"""Build the decoder used only for the optional recorded-input check.

Download libjpeg-turbo 3.1.3 from the release tag and verify the archive.
CMake uses its static libjpeg API only. No CPU-specific paths are enabled.
"""
from pathlib import Path
import argparse
import hashlib
import gzip
import json
import shutil
import subprocess
import tarfile
import tempfile

from settings import HERE,LAB


URL='https://codeload.github.com/libjpeg-turbo/libjpeg-turbo/tar.gz/refs/tags/3.1.3'
SHA='3a13a5ba767dc8264bc40b185e41368a80d5d5f945944d1dbaa4b2fb0099f4e5'


def package(src,out):
    b=out.read_bytes()
    data=gzip.compress(b,mtime=0)
    (LAB/'jpeg.bin').write_bytes(data)
    shutil.copyfile(src/'LICENSE.md',LAB/'libjpeg-turbo-LICENSE.md')
    shutil.copyfile(src/'README.ijg',LAB/'README.ijg.txt')
    meta=dict(size=len(b),sha=hashlib.sha256(b).hexdigest())
    (LAB/'jpeg-meta.js').write_text('// libjpeg-turbo 3.1.3 · see tools/bimanual-hl/jpeg.py\nexport const codec='+json.dumps(meta)+';\n')
    print(meta,len(data))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('archive',type=Path,help=URL)
    p.add_argument('sdk',type=Path)
    args=p.parse_args()
    assert hashlib.sha256(args.archive.read_bytes()).hexdigest()==SHA
    with tempfile.TemporaryDirectory() as work:
        work=Path(work)
        with tarfile.open(args.archive) as archive:
            archive.extractall(path=work,filter='data')
        src=work/'libjpeg-turbo-3.1.3'
        out=work/'jpeg.wasm'
        subprocess.run(['sh',HERE/'jpeg.sh',src,args.sdk.resolve(),out],check=True)
        package(src,out)
