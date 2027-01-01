"""Make a local numerical reference from the author's 7-line R05_02 program."""
from hashlib import sha256
from pathlib import Path
import json
import os
import sys
import runpy

base=Path(sys.argv[1]).resolve()
src=base/'ridge958.py'
if sha256(src.read_bytes()).hexdigest()!='05cdf14b1ec29c30cf934c041628a93cb5dd973ee3cddac4277a8df6bf9e627d':
    raise ValueError('Use commit 439c94b1b1b794add5d1607d347da0983bfa5d5f')
dest=Path(sys.argv[2]).resolve()
os.chdir(base)
ns=runpy.run_path(str(src))
m=ns['model']
v=dict(weights=m.coef_.tolist(),intercept=m.intercept_,penalty=m.alpha,
       estimates=m.predict(ns['z']).tolist(),labels=ns['pred'].tolist(),truth=ns['test']['y'].tolist())
dest.write_text(json.dumps(v))
