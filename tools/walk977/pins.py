"""Check the on-demand source pins and local bridge hashes."""
import argparse
import hashlib
import json
from pathlib import Path

HERE=Path(__file__).resolve().parent
SITE=HERE.parents[1]/'docs/lab/walk977'
SOURCES=json.loads((HERE/'sources.json').read_bytes())


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    spec=dict(repo=SOURCES['FORK'],sha=SOURCES['REV'],menagerie=SOURCES['MEN'],files=SOURCES['files'],
              local={k:hashlib.sha256((SITE/k).read_bytes()).hexdigest()
                     for k in ['bridge.py','observe.py','models.json']})
    text='export const pinned='+json.dumps(spec,indent=2)+';\n'
    dst=SITE/'pin.js'
    if args.write:
        dst.write_text(text)
    if dst.read_text()!=text:
        raise ValueError('Mismatched walk977 bridge or pin manifest')


if __name__=='__main__':
    main()
