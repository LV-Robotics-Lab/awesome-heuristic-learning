"""Build a photo index without bundling any photos, labels in the engine or PyTorch files."""
import argparse
import ast
import csv
import gzip
from hashlib import sha256
import json
from pathlib import Path

WEB=Path(__file__).resolve().parents[2]/'docs/lab/imagenet'
META='7eaa5e401b1ff441186e602943c4342cac8cf7f505c238ab7882399b00dbc096'


def labels(metadata,classes):
    assert sha256(metadata.read_bytes()).hexdigest()==META
    names=next(ast.literal_eval(n.value) for n in ast.parse(metadata.read_text()).body
               if isinstance(n,ast.Assign) and n.targets[0].id=='_IMAGENET_CATEGORIES')
    with classes.open() as f:
        synsets={int(r['class_id']):r['wnid'] for r in csv.DictReader(f)}
    assert len(names)==len(synsets)==1000
    return [[x,synsets[i]] for i,x in enumerate(names)]


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path,help='Upstream imagenet directory with both evaluation folders')
    p.add_argument('metadata',type=Path,help='TorchVision v0.24.0 torchvision/models/_meta.py')
    p.add_argument('predictions',type=Path)
    p.add_argument('--output',type=Path,default=WEB/'examples.json')
    args=p.parse_args()
    classes=args.directory/'6.3/evaluation/classes.csv'
    assert classes.read_bytes()==(args.directory/'6.2/evaluation/classes.csv').read_bytes()
    data={'classes':labels(args.metadata,classes),'photos':[]}
    with gzip.open(args.directory/'6.2/evaluation/v2.csv.gz','rt') as f:
        earlier={r['filename']:r for r in csv.DictReader(f)}
    with args.predictions.open() as f:
        for r in csv.DictReader(f):
            old=earlier[r['filename']]
            assert r['sha256']==old['sha256'] and r['true_class']==old['true_class']
            data['photos'].append({
                'begin':int(r['offset']),'size':int(r['length']),'hash':r['sha256'],
                'rgb':r['rgb_sha256'],'crop':r['crop_sha256'],'label':int(r['true_class']),
                'v62':[int(old['pred'+str(j)]) for j in range(1,6)],
                'v63':list(map(int,r['published'].split()))})
    assert len(data['photos'])==90 and len({x['hash'] for x in data['photos']})==90
    args.output.write_text(json.dumps(data,separators=(',',':'))+'\n')


if __name__=='__main__':
    main()
