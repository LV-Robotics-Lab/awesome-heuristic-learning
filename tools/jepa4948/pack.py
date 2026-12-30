"""Build source-defined starts for the 4,948-byte PiPER controller."""
import argparse
from pathlib import Path
import json
import sys
import mujoco as mj
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/jepa2265'))
from scene_files import Visuals, encode, observe_xml, reduce, sha, write_model

OUT=ROOT/'docs/lab/jepa4948'
CASES={'plain':[0,1], 'push':[0,1,145], 'late':[0,1], 'cube':[0,7,12,2,4,1],
       'marker':[0,1], 'buds':[0,1]}
PINS={
    'scene.py':'e4a1e0b7a4cfdbf27228cafa80d900b96d292f301a39808f720be96b105b2fc7',
    'assets/robot.xml':'ed7a3274a79410e39fcdbcbce33a4ca41a779750afa822835bc88d096c667a65',
    'targets/brain.py':'b1471c48495ec8e7713f3069a40b27ac40f43f73e9f735045ea621f54e7d51fc',
    'targets/eye.py':'200dcbb8570934de62e11dcb86b2bda81929154f175dfb9166455f87189ad408',
    'targets/certify.py':'8b96846d94df60aa76992ff6a036a2957bd91c051bc70562538c06dc1dc83de9',
    'targets/world.py':'1b8ff35e6cb46a6ab783ba20bd128b27654aa21250f53ce84948afb6a8373064',
    'targets/trial.py':'dea0c4b5ae194bde8a21baa3ee82b6857541fe94460bbfa156441000e56ab3e8',
    'targets/letters.py':'0199b87868c678dd937bab04e8e77cc413635c88398fee7981d944fe4debd723'
}

def build(src, out, only):
    assert mj.__version__=='4.2.0'
    for file,digest in PINS.items():
        assert sha((src/file).read_bytes())==digest,file
    sys.path[:0]=[str(src/'targets'),str(src)]
    import certify, trial, letters, brain
    out.mkdir(parents=True,exist_ok=True)
    (out/'LICENSE-PiPER.txt').write_bytes((src/'assets/LICENSE').read_bytes())
    files={}
    layouts={}
    mesh=Visuals()
    for task,indices in CASES.items():
        if only and only!=task:
            continue
        cases=list(map(json.loads,(src/f'targets/results/holdout/{task}.jsonl').read_text().splitlines()))
        assert len(cases)==1000
        m,xml=observe_xml(lambda:certify.make(task))
        layouts[task]=[]
        for index in indices:
            seed=int(cases[index]['seed'])
            assert 0<seed<2**53
            c=brain.Policy()
            args=dict(task=task,index=index,seed=str(seed))
            if task in ('plain','push','late'):
                poses=letters.generate(seed)
                d=letters.setup(m,poses,c)
                shift=letters.schedule(seed,poses) if task=='push' else letters.later(seed,poses) if task=='late' else None
                args.update(shift=shift,goals=letters.GOALS,letters=letters.NAMES)
            else:
                d=trial.start(m,task,seed,c)
                if task=='cube':
                    x,y,a,face=trial.initial(seed)
                    args.update(face=face,yaw=np.degrees(a))
                    assert face==cases[index]['face']
                args.update(goals=d.mocap_pos[:,:2].tolist())
            r=reduce(xml,m,d,False)
            visuals=mesh.capture(m,d)
            info=write_model(out,'trial-'+str(seed)+'.bin',r,d,{**args,**visuals})
            files[str(seed)]={**info,'task':task,'seed':str(seed)}
            layouts[task].append([index,seed])
            print(task,index,seed,info['size'],len(visuals['shapes']),'visible geoms',flush=True)
    files['mesh']=mesh.dump(out)
    raw=encode(files)
    (out/'files.json').write_bytes(raw)
    print('files SHA',sha(raw),len(mesh.meshes),'visual meshes')
    print('layouts',encode(layouts).decode())

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('--out',type=Path,default=OUT)
    parser.add_argument('--task',choices=CASES)
    opt=parser.parse_args()
    build(opt.source.resolve(),opt.out,opt.task)
