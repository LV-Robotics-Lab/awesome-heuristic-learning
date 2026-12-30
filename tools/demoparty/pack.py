"""Prepare the licensed YAM meshes and immutable source manifest."""
from pathlib import Path
import hashlib
import gzip
import json
import sys

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/lab/demoparty'
PINS={
    'run.py':'a8fd12e1d1b6ccdaf2d856360c761088f460fb3ca1755b7c42a0105148657999',
    'judge.py':'caa6fd6966a1bbc54f18ab39eb5aa987f456c952738a6e3d7c9d1e74fac63478',
    'policy.py':'1b0d2f9209273ad28fa9397e7fd3b4d34c49d941692d737f2979f8709e91c05e',
    'scenes/airpods.xml':'556db6f77bfb4d719cfb3b34b8e302e3c837e752a32ea23b25fc9f0a1a3fe16a',
    'scenes/cube.xml':'b52e5ff29c1a8b9bf8cfb6856abcc05f5a5a6a7474944838483e8a5d00dc89fb',
    'scenes/jepa.xml':'f8205b1d8605455a6532b0f3b6745838ff71d37306f69b75520fa40c2f70a681',
    'scenes/marker.xml':'83b9296e24a2a4ada0f1da31c6678344d7410f097c0d781b944dd8141a9527ed',
    'scenes/yam.xml':'12c15e2f3db2c46713b5697f72e45235de7babc760702d0f14a136eb47cfc9cb'
}
def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify(src):
    files={}
    for file,digest in PINS.items():
        raw=(src/file).read_bytes()
        if sha(raw)!=digest:
            raise ValueError(file)
        files[file]=dict(size=len(raw),sha=digest)
    return files


def pack(src):
    files=verify(src)
    parts=[];body=bytearray()
    for mesh in sorted((src/'scenes/meshes').glob('*.stl')):
        raw=mesh.read_bytes()
        parts.append([mesh.name,len(raw)])
        body.extend(raw)
    if len(parts)!=11 or sha(body)!='3fd81475445fc4a7c73359a39f9e1f4f9514683b7e62d80f94037b8111742525':
        raise ValueError('Different YAM meshes')
    if sha((src/'scenes/LICENSE').read_bytes())!='7cd0a0224a287ebd6c45703eb6623d264c7810f8958d65de8f99e87ccd9f4891':
        raise ValueError('Different YAM license')
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'LICENSE-YAM.txt').write_bytes((src/'scenes/LICENSE').read_bytes())
    with (OUT/'yam.bin').open('wb') as f:
        with gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0) as z:
            z.write(body)
    files['mesh']=dict(size=len(body),sha=sha(body),parts=parts)
    content=json.dumps(files,separators=(',',':')).encode()
    (OUT/'files.json').write_bytes(content)
    print('files SHA',sha(content))


if __name__=='__main__':
    pack(Path(sys.argv[1]))
