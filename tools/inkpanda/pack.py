"""Pack a static Panda robot from HL Lab, without trials, actions, images or Python code."""
from archive import HERE,DOCS,digest
from pathlib import Path
from argparse import ArgumentParser
from contextlib import chdir
import json,sys,inspect
import numpy as np
import mujoco as mj

sys.path.insert(0,str(HERE.parent/'mj315'))
from compact import pack

def compile_model(work,out):
    assert mj.__version__=='3.15.0'
    sys.path.insert(0,str(work))
    from dexcraft import scene
    with chdir(work):
        scene.HAND_XML=Path('robot/panda_allegro_pbds.xml')
        # Ask the frozen builder for the unscaled mass, so rescaling in Wasm
        # follows the same order of operations as the Python implementation.
        class InitialMass(float):
            def __truediv__(self,x):
                original.append(float(x))
                return 1.
        original=[]
        scene.build_model(mass=InitialMass(.025))
        assert len(original)==1
        m=scene.build_model(mass=original[0],hand_mu=1.125,table_mu=.625,paper_mu=.375)
        assert np.allclose(m.cam_fovy,65) and m.nu==23 and m.ncam==3
        b=np.empty(mj.mj_sizeModel(m),np.uint8)
        mj.mj_saveModel(m,None,b)
        raw=b.tobytes()
        assert b'/Users/' not in raw and b'/home/' not in raw and str(work).encode() not in raw
        metadata,blob=pack(m,raw)
        (out/'hand.bin').write_bytes(blob)
        meta=dict(archive=metadata,packed=digest(blob),jnt_qposadr=m.jnt_qposadr.tolist(),
            jnt_dofadr=m.jnt_dofadr.tolist(),body_jntadr=m.body_jntadr.tolist(),
            actuator_gainprm=m.actuator_gainprm.tolist(),actuator_forcerange=m.actuator_forcerange.tolist(),
            geom_contype=m.geom_contype.tolist(),geom_bodyid=m.geom_bodyid.tolist(),
            bodies=[m.body(i).name for i in range(m.nbody)],geoms=[m.geom(i).name for i in range(m.ngeom)],
            sites=[m.site(i).name for i in range(m.nsite)],cam_fovy=m.cam_fovy.tolist(),
            site_pos=m.site_pos.tolist(),jnt_range=m.jnt_range.tolist(),key_qpos=m.key_qpos.tolist(),
            model_mass=original[0],hand_geoms=int((m.geom_friction[:,0]==1.125).sum()))
        assert meta['hand_geoms']>0
        (out/'model.json').write_text(json.dumps(meta,separators=(',',':'),ensure_ascii=False)+'\n')
        print('Robot',len(raw),'bytes,',len(blob),'bytes packed',meta['model_mass'],meta['hand_geoms'])
if __name__=='__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('work',type=Path)
    p.add_argument('--out',type=Path,default=DOCS)
    a=p.parse_args()
    compile_model(a.work.resolve(),a.out.resolve())
