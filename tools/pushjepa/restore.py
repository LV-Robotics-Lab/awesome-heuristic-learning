"""Restore and verify the gallery's four NPY files for cross-platform checks."""
from argparse import ArgumentParser
import json
import sys
from pathlib import Path
import gzip
from sources import UI,MANIFEST,obtain,checked

def restore(root):
    sys.path.insert(0,str(obtain(root)))
    import primitives
    import numpy as np
    import mujoco
    meta=json.loads((UI/"scene.json").read_text())
    assert meta['commit']==MANIFEST['commit']
    assert mujoco.__version__==meta["versions"]["mujoco"]
    raw=gzip.decompress(checked((UI/"predict.bin").read_bytes(),meta["predictions"]))
    cursor=0
    dest=primitives.CACHE
    dest.mkdir(parents=True,exist_ok=True)
    for item in meta["library"]:
        n=item['bytes']
        f=dest/(item['glyph']+'.npy')
        block=np.frombuffer(raw[cursor:cursor+n],np.uint8).reshape(8,-1).T.tobytes()
        checked(block,item)
        if f.is_file():
            checked(f.read_bytes(),item)
        else:
            with f.open('xb') as out:
                out.write(block)
        table=np.load(f,allow_pickle=False)
        assert table.shape==(item["rows"],31)
        print(item['glyph'],item["rows"],item["sha256"])
        cursor+=n
    assert cursor==len(raw)
    print("Verified",dest)

if __name__=="__main__":
    cli=ArgumentParser(description=__doc__)
    cli.add_argument("root",type=Path,help="Fresh source bundle verified by sources.py")
    restore(cli.parse_args().root)
