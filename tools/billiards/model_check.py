"""Compare the distributed Panda dynamics subset with both original models."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile

from native import BUNDLE, Camera, np, cv2

parser=argparse.ArgumentParser()
parser.add_argument('source',type=Path)
args=parser.parse_args()
src=args.source.resolve()
manifest=(BUNDLE/'manifest.js').read_text()


def section(name):
    return json.loads(manifest.split('export const '+name+'=')[1].split(';')[0])


def same(a,b):
    return np.array_equal(np.asarray(a),np.asarray(b))


for folder,key in [(src,'upstream'),(BUNDLE,'local')]:
    for name,sha in section(key).items():
        if hashlib.sha256((folder/name).read_bytes()).hexdigest()!=sha:
            raise RuntimeError(f'Digest failed for {name}')
sys.path[:0]=[str(src/'env'),str(src)]
import run
import robot
import solution

camera=Camera(BUNDLE)
cv2.setNumThreads(1)
with tempfile.TemporaryDirectory() as scratch:
    folder=Path(scratch)/'panda'
    mesh=folder/'assets'
    mesh.mkdir(parents=True)
    shutil.copyfile(BUNDLE/'panda/panda.xml',folder/'panda.xml')
    stream=(BUNDLE/'panda/collision.bin').read_bytes()
    for name,(offset,length) in section('meshes').items():
        if Path(name).name!=name:
            raise ValueError('Non-local mesh filename')
        raw=stream[offset:offset+length]
        assert raw==(src/'env/panda/assets'/name).read_bytes()
        (mesh/name).write_bytes(raw)
    for group in ('full','dense'):
        seed=918240612
        balls=run.layout(group,seed)
        official=robot.model(len(balls))
        old=robot.ROOT
        try:
            robot.ROOT=Path(scratch)
            compact=robot.model(len(balls))
        finally:
            robot.ROOT=old
        for k in ('body_mass','body_inertia','body_ipos','body_iquat','dof_damping',
                  'geom_bodyid','geom_contype','geom_conaffinity','actuator_ctrlrange',
                  'jnt_range','pair_geom1','pair_geom2','qpos0'):
            assert same(getattr(official,k),getattr(compact,k)),k
        observed,v=solution.play(camera.frame(group,seed))
        results=[]
        for model in (official,compact):
            motion=run.stroke(model,observed,v)
            results.append(robot.execute(model,balls,motion))
        a,b=results
        assert a['contacts']==b['contacts'] and a['ok']==b['ok']
        assert same(a['qpos'],b['qpos'])
        print(group,seed,'ngeom',compact.ngeom,'qpos',a['qpos'].shape,'exactly equal')
