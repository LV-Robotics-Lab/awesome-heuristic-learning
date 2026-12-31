"""Capture independent calibration frames from v3's overhead render path."""
import argparse
from collections import Counter
from pathlib import Path
import sys

import mujoco as mj
import numpy as np
from cases import verify, NAMES


def main(root, output, seeds):
    verify(root)
    sys.path.insert(0,str(root))
    from v3.sim.env import start
    output.mkdir(parents=True,exist_ok=True)
    for name, key in NAMES.items():
        if key=='disturb':
            continue
        for seed in seeds:
            m,d,_=start(name,seed)
            option=mj.MjvOption()
            option.geomgroup[1]=0
            with mj.Renderer(m,height=240,width=400) as render:
                render.update_scene(d,camera='overview',scene_option=option)
                rgb=render.render()
            target=output/f'{key}-{seed}.rgb'
            target.write_bytes(rgb.tobytes())
            counts=Counter(bytes(row) for row in rgb.reshape((-1,3)))
            print(key,seed,len(counts),[(list(k),v) for k,v in counts.most_common(6)])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--seed',type=int,nargs='+',default=[70,73])
    a=p.parse_args()
    main(a.root.resolve(),a.output,a.seed)
