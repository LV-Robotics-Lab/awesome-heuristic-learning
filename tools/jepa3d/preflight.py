"""Check the source snapshot, browser engine inputs and policy bytes with stdlib."""
import argparse
import hashlib
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent
LAB=HERE.parents[1]/'docs/lab'
DIST=LAB/'jepa3d'

def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def verify(root,hashes):
    for name,digest in hashes.items():
        path=root/name
        if sha256(path)!=digest:
            raise ValueError(f'SHA-256 mismatch in {name}')

def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('source',type=Path,help='Pinned DrErwin/heuristic-jepa-3d checkout')
    a.add_argument('--runtime',action='store_true',help='Require the exact benchmark runtime')
    args=a.parse_args()
    src=json.loads((HERE/'sources.json').read_text())
    verify(args.source,src['sha256'])
    log=json.loads((args.source/'results/mj_color_3kb_results.json').read_bytes())
    if log['policy_sha256']!=src['sha256']['mj_demo/policy_color_3kb.py']:
        raise ValueError('Policy does not match the author report')
    files={'LICENSE-DrErwin.txt':src['sha256']['LICENSE']}
    for script in ('policy_color_3kb.py','env_color_jepa.py','env_mujoco.py','mjcf_builder.py','textures.py'):
        files[script]=src['sha256']['mj_demo/'+script]
    verify(DIST,files)
    manifest=(DIST/'digests.js').read_text()
    if src['commit'] not in manifest:raise ValueError('Different source revision')
    verify(DIST,json.loads(manifest.split('export const files=')[1].strip().rstrip(';')))
    if args.runtime:
        verify(LAB,json.loads((HERE/'runtime.json').read_text())['sha256'])
    print(f"Verified {src['repo']} at {src['commit']}")
    print(log['policy_path'],log['policy_bytes_utf8'],'B',log['policy_sha256'])

if __name__=='__main__':main()
