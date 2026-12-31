"""Recompute the author's standalone search on actual browser wrist images.

Only test-time measurements are read. No controller receives decisions from
this check. All candidates are compared on the same in-memory cloud.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import numpy as np

from pack import KERNEL,POLICY


def scan(source, folder, tag):
    from sim import one, one_kernel, one_readable
    from sim.scene import BIN, RIM

    row=json.loads((folder/(tag+'.json')).read_bytes())
    assert row['rule']==13
    raw=np.memmap(folder/(tag+'.raw'),dtype=np.uint8,mode='r')
    assert raw.size==row['bytes']
    trials=clouds=points=choices=0
    for item in row['packet']:
        if item['detail']:
            continue
        start,n=item['depth']
        frame=np.frombuffer(raw,dtype='<f8',count=n,offset=start).reshape(540,960)
        packet=(frame,None,row['focal'],np.asarray(item['pos']),np.asarray(item['rot']).reshape(3,3))
        port=SimpleNamespace(bin=np.r_[BIN,RIM],sense=lambda cam:packet)
        groups=one.X(port,'wrist',set())
        trials+=1
        for _,cloud in groups:
            match=list(one_kernel.G(cloud))
            count=len(match)
            assert count<=48
            for algorithm in (one.w,one_readable.candidates):
                for a,b in zip(algorithm(cloud),match,strict=True):
                    for x,y in zip(a,b,strict=True):
                        assert np.array_equal(x,y),(tag,trials,clouds,x,y)
            choices+=count
            clouds+=1
            points+=len(cloud)
    assert trials and clouds and choices
    return dict(scans=trials,groups=clouds,points=points,candidates=choices)


def main(source,out,keys):
    sys.path.insert(0,str(source.resolve()))
    for name,expected in [('one',POLICY),('one_kernel',KERNEL)]:
        assert sha256((source/f'sim/{name}.py').read_bytes()).hexdigest()==expected
    result={}
    for tag in keys:
        result[tag]=scan(source,out,tag)
        print(tag,result[tag],flush=True)
    (out/'kernel.json').write_text(json.dumps(result,indent=2)+'\n')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('measurements',type=Path)
    cli.add_argument('keys',nargs='+')
    a=cli.parse_args()
    main(a.source,a.measurements,a.keys)
