"""Extract only the licensed programs and measurements from the pinned commit."""
import argparse, hashlib, json
from pathlib import Path
REV='634381d0dc3d430b50be6ea196e5d86e6b270e22'
BUDGETS='500B 5kB 6kB 7kB 8kB 9kB 10kB 20kB 30kB'.split()
DST=Path(__file__).resolve().parents[2]/'docs/lab/codefield/original'
def pin(source,tree):
  manifest=json.loads(tree.read_bytes())
  assert manifest['sha']==REV
  refs={r['path']:r['sha'] for r in manifest['tree']}
  DST.mkdir(parents=True,exist_ok=True)
  hashes={}
  for path in ['LICENSE','psnr.csv','renderer.py','render.py','README.md',*[f'fields/{level}/world.py' for level in BUDGETS],*[f'previews/{level}.png' for level in ['500B','10kB','30kB']]]:
    data=(source/path).read_bytes()
    assert hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()==refs[path],path
    if path.startswith(('previews/','README')): continue
    dst=path.split('/')[1]+'.py' if path.startswith('fields/') else path
    (DST/dst).write_bytes(data)
    hashes[dst]=dict(bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),path=path)
  (DST/'manifest.json').write_text(json.dumps(dict(revision=REV,files=hashes),indent=2)+'\n')
if __name__=='__main__':
  p=argparse.ArgumentParser()
  p.add_argument('source',type=Path)
  p.add_argument('tree',type=Path)
  a=p.parse_args()
  pin(a.source,a.tree)
