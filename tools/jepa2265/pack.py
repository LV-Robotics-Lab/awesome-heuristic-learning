"""Build the paired starts with the original scene generator. No controller is imported."""
import argparse
import json
from pathlib import Path
import sys

import mujoco as mj
from scene_files import Visuals, encode, observe_xml, reduce, sha, write_model

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/lab/jepa2265'
CASES={'jepa':[84,13], 'cube_turn':[0,2], 'marker_insertion':[10,21],
       'airpods_insertion':[7,4,5,642,832,1439,1481], 'jepa_perturbation':[6,8,15,75]}


def check(brian):
    pins={'main.py':'1b7a4cec222f6214609ee88d492c8381392ce94ec736ce7fc99941807ad28b8e',
          'benchmark/scene.py':'548f90f51d0bce6d348f6037364925e9a33c38d7e364f20a2a1ff202b52d49e8',
          'benchmark/rig.py':'9a62ae0d5e74e5e04ec754a7da7857f70ba127b426cc7a6a560b27dca4e7f62f',
          'benchmark/glyphs.py':'4bcd2e1e5205b002b80e5ac705fa48bc55a01d97c180fc99d0bcb212ece68e09'}
    for name,digest in pins.items():
        if sha((brian/name).read_bytes())!=digest:
            raise ValueError('Unexpected source '+name)


def build(brian, rgb, out, only):
    assert mj.__version__=='4.2.0'
    check(brian)
    assert sha((rgb/'compact.py').read_bytes())=='dda25febf82a5268db50dfce63e8400ccc6c4543075b3d0483989eca0dba9c21'
    manifest=rgb/'results/match/cases.jsonl'
    assert sha(manifest.read_bytes())=='b3363d43af3e09e15584cf8a21542de1d74d2206a8fdde59188d142fdbd1b8c6'
    records=list(map(json.loads,manifest.read_text().splitlines()))
    sys.path.insert(0,str(brian.resolve()))
    from benchmark import scene
    out.mkdir(parents=True,exist_ok=True)
    (out/'LICENSE-PiPER.txt').write_bytes((brian/'benchmark/assets/agilex_piper/LICENSE').read_bytes())
    (out/'LICENSE-JEPA-RGB.txt').write_bytes((rgb/'LICENSE').read_bytes())
    (out/'compact.py').write_bytes((rgb/'compact.py').read_bytes())
    files={}
    mesh=Visuals()
    for task,ids in CASES.items():
        if only and task!=only:
            continue
        scene._MODEL_CACHE.clear()
        for k,index in enumerate(ids):
            case=records[index]
            row=case['scene']
            assert row['task']==task, (index,row)
            if k==0:
                e,xml=observe_xml(lambda:scene.Scene(row))
                visuals=mesh.capture(e.m,e.d)
            else:
                e=scene.Scene(row)
            r=reduce(xml,e.m,e.d,True)
            args=dict(task=task,index=index,seed=str(row['seed']),condition=case['condition'],
                poses={name:[z.real,z.imag,a] for name,(z,a) in e.poses.items()},
                trigger=e.trigger,shift=e.shift,from_x=getattr(e,'initial_x',None),
                rng=e.rng.getstate() if e.shift else None,
                mate_side=scene.mate_side(row) if 'case' in e.poses else None)
            info=write_model(out,'trial-'+str(index)+'.bin',r,e.d,{**args,**visuals})
            files[str(index)]={**info,'task':task,'seed':args['seed'],'group':case['condition']}
            print(task,index,info['size'],len(visuals['shapes']),'visible geoms',flush=True)
    files['mesh']=mesh.dump(out)
    raw=encode(files)
    (out/'files.json').write_bytes(raw)
    print('files SHA',sha(raw),len(mesh.meshes),'visual meshes')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('brian',type=Path)
    parser.add_argument('rgb',type=Path)
    parser.add_argument('--out',type=Path,default=OUT)
    parser.add_argument('--task',choices=CASES)
    opt=parser.parse_args()
    build(opt.brian,opt.rgb,opt.out,opt.task)
