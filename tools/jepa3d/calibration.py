"""Compare renderers at identical development poses, separately from live trials."""
from pathlib import Path
import json
import subprocess
import numpy as np
import tempfile
from mj_demo.eval_color_3kb import build_scenarios
from mj_demo.env_color_jepa import build_color_mjcf
from mj_demo.policy_color_3kb import det
import native


def detections(data,i,start,end):
    if not i:return det(data[start:end].reshape(240,320,3))
    frame=data[start:end].reshape(64,64,3)
    return {c:v for c in 'JEPA' for _,v in det(frame,c).items()}


def compare(root):
    delta=[]
    xy=[]
    angle=[]
    native_only=wasm_only=0
    for src in sorted(root.glob('*.rgb')):
        a,b=[np.fromfile(src.with_suffix(s),'u1') for s in ('.rgb','.wasm')]
        assert a.size==b.size==254976
        delta.append([float(x.mean()) for x in np.split(abs(a.astype(np.int16)-b),[230400,242688])])
        for i,(start,end) in enumerate(((0,230400),(230400,242688),(242688,254976))):
            x,y=detections(a,i,start,end),detections(b,i,start,end)
            native_only+=len(x.keys()-y.keys())
            wasm_only+=len(y.keys()-x.keys())
            for k in x.keys()&y.keys():
                xy.append(abs(x[k][0]-y[k][0])/.001875)
                angle.append(abs((x[k][1]-y[k][1]+np.pi)%(np.pi*2)-np.pi)*180/np.pi)
    return dict(dev=[2000,2011],frames=len(delta),mae_rgb=np.mean(delta,0).round(5).tolist(),
        native_only=native_only,wasm_only=wasm_only,both=len(xy),
        center_error_pixels_mean=float(np.mean(xy)),center_error_pixels_p95=float(np.percentile(xy,95)),
        yaw_error_degrees_mean=float(np.mean(angle)),yaw_error_degrees_above_45=sum(int(x>45) for x in angle))


def main():
    with tempfile.TemporaryDirectory() as tmp:
        dest=Path(tmp)
        dev={s.seed:s for s in build_scenarios(dev=True)}
        def capture(env,v,cmd,m,t):
            if t%11 and t%19!=1:return
            p=dest/f'{env.scenario.seed}-{t}'
            p.with_suffix('.rgb').write_bytes(v.overhead.tobytes()+v.wrist_l.tobytes()+v.wrist_r.tobytes())
            d=env.data
            fields=['geom_xpos','geom_xmat','cam_xpos','cam_xmat']
            p.with_suffix('.json').write_text(json.dumps({k:getattr(d,k).ravel().tolist() for k in fields}))
        env=native.ColorJepaEnv()
        saved=native.scenario
        try:
            native.scenario=dev.__getitem__
            sc=dev[2000]
            blocks=env._sample_blocks(sc,np.random.default_rng(sc.seed))
            (dest/'scene.xml').write_text(build_color_mjcf(blocks,n_slots=4))
            for seed in [2000,2011]:native.run(env,seed,capture)
        finally:
            env.close()
            native.scenario=saved
        subprocess.run(['node',Path(__file__).with_name('calibration.mjs'),dest],check=True)
        print(json.dumps(compare(dest),indent=2))

if __name__=='__main__':main()
