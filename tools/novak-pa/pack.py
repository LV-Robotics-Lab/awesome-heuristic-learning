"""Prepare constants and the original SO-101 programs for all twenty P+A layouts.

Each binary decodes to a complete MJB with the published textures and meshes.
It contains no sensor observations, task-space coordinates from a rollout, or commands.
"""
import argparse
from contextlib import chdir
import gzip
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

import cv2
import mujoco as mj
import numpy as np

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[1] / 'docs/lab/novakfoam/pa'
REV = '2f4e9131e28b3643a95fdcc06b37d0d239d1667c'
FOLDER = '03-heuristic-learning-experiments/exp4-pa-speed-compression'
sys.path.insert(0,str(HERE.parent/'novak101'))
from native import patch, spec

def digest(body):
    return hashlib.sha256(body).hexdigest()

sys.path.insert(0,str(HERE.parent/'novakfoam'))
from build import splice

def constants(root, out, base):
    assert mj.__version__ == '3.15.0'
    sys.path.insert(0,str(root))
    import sim_world, layouts
    cv2.setNumThreads(1)
    xml_name = 'model/so101_new_calib_camera.xml'
    assert (root/xml_name).read_bytes() == (DOCS.parents[1]/'novak101'/Path(xml_name).name).read_bytes()
    freeze = root/'freeze_pa_v9.sha256'
    files = {name:sha for sha,name in (line.split() for line in freeze.read_text().splitlines())}
    for f in ('policy.py','layouts.py','sim_world.py','sim_env.py','calib_sim.json',
              'foam_mat_tex.png','desk_tex.png',xml_name, 'model/LICENSE',
              *(str(x.relative_to(root)) for x in (root/'model/assets').glob('*.stl'))):
        assert digest((root/f).read_bytes()) == files[f], f
    plan = dict(revision=REV, folder=FOLDER, sources={}, starts={}, base=digest(base))
    dest = out/'src'
    dest.mkdir(exist_ok=True,parents=True)
    (dest/'.gitattributes').write_text('* -text -diff\n')
    for name in ('policy.py','layouts.py','sim_world.py','sim_env.py','calib_sim.json',
                 'freeze_pa_v9.sha256','LICENSE','model/LICENSE'):
        data = (root/name).read_bytes() if name!='LICENSE' or (root/name).is_file() else (root.parents[1]/'LICENSE').read_bytes()
        plan['sources'][name] = digest(data)
        (dest/(name.replace('/', '-')+'.txt')).write_bytes(data)
    plan['sources'][xml_name] = digest((root/xml_name).read_bytes())

    original_loader = mj.MjModel.from_xml_string
    def xml_hook(text):
        nonlocal xml
        xml = text.replace(str(root),'/novakpa')
        # Resolve assets inside the checkout. Absolute names would otherwise
        # enter the MJB, including the machine's private workspace paths.
        with chdir(root):
            return original_loader(text.replace(str(root)+'/', ''))
    mj.MjModel.from_xml_string=staticmethod(xml_hook)
    original=None
    calib=json.loads((root/'calib_sim.json').read_text())
    for seed in range(100,120):
        m=xml=None
        dr = layouts.perturbations(seed)
        m = sim_world.build(layouts.layout(seed)[1],dr,calib)
        assert xml and m is not None
        raw=np.empty(mj.mj_sizeModel(m),np.uint8)
        mj.mj_saveModel(m,None,raw)
        b=raw.tobytes()
        assert str(root).encode() not in b and b'/Users/' not in b and b'/home/' not in b
        meta=spec(m)
        board=next(g for g in meta['geoms'] if g['name']=='EPE')
        z=board['pos'][2]
        board['pos'][2]=None  # every camera layout has a different mat height
        meta['quads']=int(m.vis.quality.numquads)
        d = mj.MjData(m)
        # Byte deltas between two adjacent-typed fields of the same aligned MuJoCo buffer.
        # Verify the target fields against known values before accepting the model in Wasm.
        meta.update(forceOffset=d.actuator_force.ctypes.data-d.xmat.ctypes.data,
                    limitOffset=m.actuator_forcerange.ctypes.data-m.dof_frictionloss.ctypes.data,
                    limitsN=m.actuator_forcerange.tolist(),nq=m.nq,nv=m.nv)
        if original is None:
            original=b
            ops,extra=splice(base,b)
            print('splice',len(ops),'operations',len(extra),'extra bytes')
            (out/'foam.bin').write_bytes(gzip.compress(extra,mtime=0))
            tex=b.index(m.tex_data.tobytes())
            plan.update(size=len(b),ops=ops,extra=digest(extra),scene=meta,
                        textures=[[int(tex+a),int(w),int(h)] for a,w,h in zip(m.tex_adr,m.tex_width,m.tex_height)])
            assert all(m.tex_nchannel==3)
        assert plan['scene']==meta,[(g['name'],g['pos'],h['pos']) for g,h in zip(plan['scene']['geoms'],meta['geoms']) if g!=h][:2]
        blob=patch(original,b)
        if blob:
            (out/f'starts/{seed}.bin').write_bytes(gzip.compress(blob,mtime=0))
        plan['starts'][seed]=dict(model=digest(b),xml=digest(xml.encode()),delta=digest(blob) if blob else None,
                                  boardZ=z,stick=dr["stick"],camera=m.camera('top').pos.tolist(), ambient=float(m.light_ambient[0,0]),
                                  diffuse=float(m.light_diffuse[0,0]),numbers=re.findall(r'(?:density|ref)="(-?[\d.]+)"',xml))
        print(seed,len(blob),plan['starts'][seed]['xml'][:10],flush=True)
    mj.MjModel.from_xml_string=staticmethod(original_loader)
    data=(json.dumps(plan,indent=2,ensure_ascii=False)+'\n').encode()
    (out/'models.json').write_bytes(data)
    print('models.json',digest(data))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path,help='exp4-pa-speed-compression directory in the pinned checkout')
    p.add_argument('--base',type=Path,help='optional output of unpack.mjs')
    p.add_argument('--out',type=Path,default=DOCS)
    args=p.parse_args()
    (args.out/'starts').mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory() as temp:
        base_path=args.base or Path(temp)/'base.mjb'
        if not args.base:
            subprocess.run(['node',str(HERE.parent/'novakfoam/unpack.mjs'),str(base_path)],check=True)
        constants(args.root.resolve(),args.out,base_path.read_bytes())
