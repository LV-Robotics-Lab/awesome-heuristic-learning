"""Diagnostic only. Retest a rejected browser proposal with the unchanged
original play function on precisely the same RGB bytes and two coordinates."""
import json
import argparse
import gzip
import hashlib
import os
from pathlib import Path

for key in ("OPENBLAS_NUM_THREADS","VECLIB_MAXIMUM_THREADS","OMP_NUM_THREADS","MKL_NUM_THREADS"):
    os.environ[key]="1"


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("results",type=Path)
    folder=parser.parse_args().results
    gallery=Path(__file__).resolve().parents[2]/"docs/lab/push-golf"
    data=json.loads((folder/"summary.json").read_text())
    release=json.loads((gallery/"release.json").read_text())
    assert release["pin"]==data["pin"]
    program=(gallery/"pusht-pixels.py.txt").read_bytes()
    assert hashlib.sha256(program).hexdigest()==release['files']['tasks/pusht-pixels.py'][1]
    import numpy as np
    actors={}
    exec(compile(program,'pusht-pixels.py','exec'),actors)
    checks=[]
    for group,g in data["groups"].items():
        for failure in g["invalid"]:
            seed=failure["seed"]
            raw=gzip.decompress((folder/f"failure-{group}-{seed}.gz").read_bytes())
            assert group.startswith("360-") and hashlib.sha256(raw).hexdigest()==failure["rgb"]
            p=np.frombuffer(raw,np.uint8).reshape(96,96,3).copy()
            obs=dict(pixels=p,agent_pos=np.asarray(failure["input"],np.float64))
            mask=np.argwhere(p.max(2)<185)
            assert (mask[:,0]*96+mask[:,1]).tolist()==failure["pixels"]
            with np.errstate(all='ignore'):
                original=actors["play"](obs)
                clipped=np.clip(np.asarray(original,np.float32),0,512)
            valid=np.isfinite(clipped).all()
            checks.append(dict(group=group,seed=seed,attempted=failure["attempted"],
                frameDigest=failure['rgb'],xy=failure['input'],maskYX=mask.tolist(),
                pixelValues=p[mask[:,0],mask[:,1]].tolist(),target=failure['target'],
                nativeRaw=[str(v) for v in original],nativeClipped=[str(v) for v in clipped],
                nativeValid=bool(valid)))
    (folder/'invalid.json').write_text(json.dumps(checks,indent=2)+'\n')
    print('Native replay of rejected observations',json.dumps(checks))

if __name__=='__main__':
    main()
