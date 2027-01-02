"""Run the published controller on each released noisy observation. Hash commands only."""
import argparse
from pathlib import Path
import json
import sys
from zipfile import ZipFile
import numpy as np
from prepare import inputs,sha,sources
parser=argparse.ArgumentParser(description=__doc__)
for key in ('archive','scene','project'):parser.add_argument(key,type=Path)
a=parser.parse_args()
seeds,data,files,refs=inputs(a.archive,a.scene,a.project.resolve())
rows=[]
with ZipFile(a.archive) as z:
    for index,src in enumerate(sources):
        policy={}
        exec(compile(z.read(src),src,'exec'),policy)
        for seed,ref in zip(seeds,refs[index]):
            intro,loop=policy['play'](data[seed][-6:])
            action=np.vstack([intro,np.tile(loop,(1+3000//len(loop),1))])[:3000].astype('<f4')
            assert action.shape==(3000,22) and np.isfinite(action).all()
            rows.append(dict(seed=seed,base=bool(index),sha=sha(action.tobytes()),intro=len(intro),loop=len(loop),
                passed=bool(int(ref['passed'])),horizontal=bool(int(ref['horizontal'] or 0)),
                seconds=float(ref['seconds']),effective=float(ref['effective'])))
print(json.dumps(rows,separators=(',',':')))
