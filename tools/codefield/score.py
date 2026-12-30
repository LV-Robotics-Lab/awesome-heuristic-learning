"""Compare local white-composited RGB scores with every published row."""
import argparse, csv, json
from pathlib import Path
import numpy as np
from PIL import Image
from pin import BUDGETS,DST
scores=list(csv.DictReader((DST/'psnr.csv').read_text().splitlines()))
parser=argparse.ArgumentParser()
parser.add_argument('budgets',nargs='*')
parser.add_argument('--data',type=Path,default=Path('reference'))
args=parser.parse_args()
for budget in (args.budgets or BUDGETS):
    if budget not in BUDGETS:parser.error('Unknown field')
    rows=[]
    for i,r in enumerate(scores):
        out=Path(f'out/{budget}/{i}.png')
        if not out.is_file():continue
        assert int(r['val_view'])==i
        rgba=np.asarray(Image.open(args.data/f'val/r_{i}.png').convert('RGBA'))/255.
        pred=np.asarray(Image.open(out).convert('RGB'))/255.
        assert rgba.shape==(800,800,4) and pred.shape==(800,800,3)
        target=1+(rgba[...,:3]-1)*rgba[...,3:]
        error=((target-pred)**2).mean(axis=2)
        s,fg=-10*np.log10([error.mean(),error[rgba[...,3]>.5].mean()])
        rows.append([i,s,fg,s-float(r[budget])])
    if not rows:continue
    arr=np.array(rows)
    d={'budget':budget,'count':len(rows),'rgb':float(arr[:,1].mean()),'foreground':float(arr[:,2].mean()),
       'maxAbsDelta':float(np.abs(arr[:,3]).max()),'view13':next((r[1:] for r in rows if r[0]==13),None)}
    print(d)
    (Path('render-qa')/(budget+'-scores.json')).write_text(json.dumps({**d,'rows':rows})+'\n')
