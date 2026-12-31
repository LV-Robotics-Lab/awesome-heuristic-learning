"""Read MotionBenchMaker paired queries with the VAMP Baxter joint order."""
import json
from pathlib import Path
import numpy as np
import yaml
from scipy.spatial.transform import Rotation

ORDER = [side+'_'+name for side in ('left','right') for name in ('s0','s1','e0','e1','w0','w1','w2')]
STRATA = ('easy','medium','hard')

def encode(item):
    prim, = item['primitives']
    pose, = item['primitive_poses']
    center=pose['position']
    frame=Rotation.from_quat(pose['orientation'])
    if 'pose' in item:
        base=item['pose']
        outer=Rotation.from_quat(base['orientation'])
        center=outer.apply(center)+base['position']
        frame=outer*frame
    if prim['type']=='cylinder':
        length,radius=prim['dimensions']
        size=(radius,length*.5,0)
    elif prim['type']=='box':
        size=np.asarray(prim['dimensions'])*.5
    else:
        raise ValueError(prim['type'])
    return [*center,*frame.as_matrix().T.ravel(),*size]

def read(file):
    with file.open('rb') as f: return yaml.load(f,Loader=yaml.CSafeLoader)

def load(root):
    for group in STRATA:
        folder=root/('bookshelf_tall_both_arms_'+group+'_baxter')
        for i in range(1,601):
            frame=read(folder/f'scene{i:04}.yaml')
            req=read(folder/f'request{i:04}.yaml')
            raw=frame['world']['collision_objects']
            obstacles=np.array(list(map(encode,raw)),dtype='<f4')
            j=req['start_state']['joint_state']
            start=dict(zip(j['name'],j['position'],strict=True))
            goal={g['joint_name']:g['position'] for g in req['goal_constraints'][0]['joint_constraints']}
            yield [*[j[n] for j in (start,goal) for n in ORDER],*obstacles.ravel()]

def demo():
    data = json.loads(Path('evidence/shelf.json').read_text())
    poses = np.array(data['methods']['compact']['path'],dtype='<f4')
    boxes = np.array([[*b['center'],*np.eye(3).flatten(),*b['half_extents']] for b in data['boxes']],dtype='<f4')
    # Intermediate poses are only used for the offline comparison in compare.py.
    np.r_[poses[0],poses[-1],boxes.ravel()].tofile('case.bin')
    poses.tofile('author.bin')


if __name__=='__main__':
    demo()
    cases=np.array(list(load(Path('shelf/problems'))),dtype='<f4')
    assert cases.shape==(1800,253)
    cases.tofile('mb.f32')
