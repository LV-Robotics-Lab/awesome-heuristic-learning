"""Create independent hull examples, optionally measuring the original policy's inputs."""
import argparse
from pathlib import Path
import json
import sys
import numpy as np
import cv2

cv2.setNumThreads(1)


def examples():
    rng=np.random.default_rng(2596)
    for i in range(4096):
        if i%4==0:
            center=tuple(map(float,rng.integers(20,960,size=2)))
            sizes=tuple(map(float,rng.integers(1,200,size=2)))
            degrees=float(rng.integers(-180,180)) if i%16 else 0.
            raw=cv2.boxPoints((center,sizes,degrees))
        else:
            n=1 if i==1 else 2 if i==2 else int(rng.integers(3,400))
            raw=rng.uniform((0,0),(960,540),size=(n,2))
        dtype=np.float32 if (i//4)%2 else np.int32
        yield raw.astype(dtype).reshape((-1,1,2))


def fixture(source,out):
    original=cv2.minAreaRect
    rows=[]
    def record(data):
        hull=cv2.convexHull(data,clockwise=False,returnPoints=True)
        box=original(data)
        rows.append([hull.astype(np.float32).reshape((-1,2)).tolist(),[*box[0],*box[1],box[2]]])
        return box
    for arr in examples():
        record(arr)
    count=len(rows)
    if source:
        sys.path.insert(0,str(source.resolve()))
        from hl.scripts import verify_provenance as vp
        cv2.minAreaRect=record
        try:
            check=vp.verify_trial_provenance(source/'data/provenance_samples/trial_14',policy_dir=source/'releases/release_r12')
            assert check.passed and check.exact_matches==65
        finally:
            cv2.minAreaRect=original
    out.write_text(json.dumps(dict(version=cv2.__version__,n=count,rows=rows),separators=(',',':')))
    print(count,len(rows)-count)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('--src',type=Path)
    args=p.parse_args()
    fixture(args.src,args.out)
