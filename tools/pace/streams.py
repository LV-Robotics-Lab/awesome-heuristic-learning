#!/usr/bin/env python3
"""Fingerprint all exogenous Pose, Drift, Sensors, Rays and Shoves values in the longest run."""
from pathlib import Path
import hashlib
import json
import sys
import numpy as np
from fetch import ASSETS,verify

src=Path(sys.argv[1]).resolve()
verify((src/'example/tape.py').read_bytes(),ASSETS['files']['example/tape.py'])
sys.path.insert(0,str(src))
from example.tape import tape

out={}
for seed in (5,0,17,24):
    f=tape(seed,1235,'stress')
    out[seed]={k:hashlib.sha256(v.astype('<f8').tobytes()).hexdigest() for k,v in f._asdict().items()}
Path(sys.argv[2],'noise.json').write_text(json.dumps(out,indent=2)+'\n')
