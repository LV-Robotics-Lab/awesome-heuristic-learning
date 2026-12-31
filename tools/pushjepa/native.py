"""Measure a single-process slice of the public wrist-depth experiment."""
from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path
import platform
import sys
import time
from sources import MANIFEST, UI, obtain

DEFAULT = ["42:main", "10000:main", "10037:main", "10037:direct", "20000:main",
           "20000:stress", "30000:raw", "30000:level"]

def one(seed, mode, folder, save_frames):
    import cv2
    import numpy as np
    import mujoco as mj
    import scipy
    import shapely
    import evaluate as ev
    from experiments.depth import Sensor
    from letters import sample
    from vision import DEPTH, WIDTH, HEIGHT
    stem=f"{seed}-{mode}"
    initial=sample(seed)
    stress=mode.startswith("stress")
    depth=mode.split("-")[-1]
    started=time.monotonic()
    masks=[]
    controls=[]
    estimate=ev.estimate
    execute=ev.Sim.run
    def observed(frame):
        # Measure the input; pass through exactly the same array, including failures.
        raw=frame.tobytes()
        mask=np.abs(frame*1000-DEPTH)<.8
        bits=np.packbits(mask)
        if save_frames and not masks:
            (folder/(stem+".f32")).write_bytes(raw)
        masks.append(dict(depth=hashlib.sha256(raw).hexdigest(),
          mask=hashlib.sha256(bits.tobytes()).hexdigest(),on=int(mask.sum())))
        return estimate(frame)
    def controls_observer(self, ctrl, xyz, hold=False):
        controls.append(dict(n=len(ctrl), digest=hashlib.sha256(ctrl.tobytes()).hexdigest(),
                             first=ctrl[0].tolist(),mid=ctrl[len(ctrl)//2].tolist(),last=ctrl[-1].tolist()))
        return execute(self,ctrl,xyz,hold)
    try:
        ev.estimate=observed
        ev.Sim.run=controls_observer
        if depth in ("level","raw"):
            # Same arguments as the two modes in experiments/depth.py, paired().
            env=ev.Sim(initial,seed,stress=stress,scan=True)
            with mj.Renderer(env.m,HEIGHT,WIDTH) as camera:
                camera.enable_depth_rendering()
                sensor=Sensor(camera, seed, depth=="level")
                result=ev.loop(env,seed,initial,stress,None,sensor,ev.Policy())
                result.update(bias_mm=sensor.bias.tolist())
        else:
            result=ev.trial(seed,initial,stress,None,True,mode=="direct")
    finally:
        ev.Sim.run=execute
        ev.estimate=estimate
    result.update(mode=mode,masks=masks,controls=controls,commit=MANIFEST["commit"],
       runtime=dict(python=platform.python_version(),machine=platform.machine(),os=platform.system(),
           mujoco=mj.__version__,opencv=cv2.__version__,scipy=scipy.__version__,
           numpy=np.__version__,shapely=shapely.__version__))
    dest=folder/(stem+".json")
    tmp=dest.with_suffix(".tmp")
    tmp.write_text(json.dumps(result,allow_nan=False,separators=(",",":"))+"\n")
    tmp.replace(dest)
    print(stem,result["reason"],len(masks),result["pushes"],result["seconds"],
          round(time.monotonic()-started,2),flush=True)

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("folder",type=Path)
    parser.add_argument("--save-frames",action="store_true",help="Save the first estimator input for cross-runtime checks")
    parser.add_argument("--resume",action="store_true")
    parser.add_argument("--cases",nargs="+",default=DEFAULT)
    args=parser.parse_args()
    sys.path.insert(0,str(obtain(args.source)))
    import cv2
    import primitives
    import mujoco
    cv2.setNumThreads(1)
    assert mujoco.__version__=="3.15.0"
    for row in json.loads((UI/"scene.json").read_text())["library"]:
        file=primitives.CACHE/(row["glyph"]+".npy")
        if hashlib.sha256(file.read_bytes()).hexdigest()!=row["sha256"]:
            raise RuntimeError("Primitive table mismatch: "+str(file))
    args.folder.mkdir(exist_ok=True,parents=True)
    for case in args.cases:
        s,mode=case.split(":")
        if mode not in ("main","direct","raw","level","stress","stress-raw","stress-level"):
            parser.error("Unknown mode")
        seed=int(s)
        stem=f"{seed}-{mode}"
        if args.resume and (args.folder/(stem+".json")).exists() and (
            not args.save_frames or (args.folder/(stem+".f32")).exists()):
            continue
        one(seed,mode,args.folder,args.save_frames)

if __name__=="__main__":
    main()
