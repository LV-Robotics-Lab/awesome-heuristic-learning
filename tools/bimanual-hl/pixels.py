"""Measure same-camera pixel discrepancies, never feed reference photos to simulation."""
from pathlib import Path
from PIL import Image
import hashlib
import json
import sys
import numpy as np


def load(path):
    with Image.open(path) as im:
        if im.mode=='RGBA':
            assert im.getextrema()[3]==(255,255)
            im=im.convert('RGB')
        assert im.mode=='RGB'
        return np.asarray(im,dtype=np.int16)


def compare(a,b):
    assert a.shape==b.shape
    d=np.abs(a-b)
    sha=lambda x:hashlib.sha256(x.astype(np.uint8).tobytes()).hexdigest()
    return dict(width=a.shape[1],height=a.shape[0],native_rgb=sha(a),browser_rgb=sha(b),
                mean_abs=d.mean().item(),rmse=np.sqrt(np.mean(d.astype(float)**2)).item(),
                p50=np.percentile(d,50).item(),p95=np.percentile(d,95).item(),
                p99=np.percentile(d,99).item(),max=d.max().item(),
                same=(d==0).mean().item(),within2=(d<=2).mean().item())


if __name__=='__main__':
    ref,web=map(Path,sys.argv[1:3])
    out={}
    for image in sorted(web.glob('*.png')):
        name=image.name
        out[image.stem]=compare(load(ref/name),load(web/name))
    print(json.dumps(out,indent=2))
