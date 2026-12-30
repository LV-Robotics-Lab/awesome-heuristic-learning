"""Check the source snapshot, browser engine inputs and policy bytes with stdlib."""
import argparse
import hashlib
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent
LAB=HERE.parents[1]/'docs/lab'
DIST=LAB/'hl3550'

def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify(root,hashes):
    for name,digest in hashes.items():
        path=root/name
        if sha256(path)!=digest:
            raise ValueError(f'SHA-256 mismatch in {name}')

def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('source',type=Path,help='Pinned cooleryu/hl-jepa checkout')
    a.add_argument('--runtime',action='store_true',help='Require the exact benchmark runtime')
    args=a.parse_args()
    src=json.loads((HERE/'sources.json').read_text())
    verify(args.source,src['sha256'])
    files={key:src['sha256'][source] for key,source in [
        ('LICENSE-cooleryu.txt','LICENSE'), ('policy.py','policy.py'), ('arena.py','env/arena.py')]}
    if (DIST/'policy.py').stat().st_size!=3550:raise ValueError('Policy size')
    verify(DIST,files)
    manifest=(DIST/'digests.js').read_text()
    if src['commit'] not in manifest:raise ValueError('Different source revision')
    verify(DIST,json.loads(manifest.split('export const files=')[1].strip().rstrip(';')))
    if args.runtime:
        verify(LAB,json.loads((HERE/'runtime.json').read_text())['sha256'])
    print(f"Verified {src['repo']} at {src['commit']}")
    print('policy.py',3550,'B',src['sha256']['policy.py'])

if __name__=='__main__':main()
