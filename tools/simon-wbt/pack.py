"""From the pinned SIMON checkout write two compiled plants and the formula reference."""
import os,sys,hashlib,json,ctypes,struct
from pathlib import Path
import numpy as np,mujoco as mj
T=Path(__file__).resolve().parent
SRC=Path(os.environ['SRC']).resolve()
OBJ=Path(os.environ['OBJ']).resolve()
OBJ.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(SRC))
os.environ['CBWBT_TRIAL']='-DNOCLOCK'
from examples import minimal_loop as loop
from gtrack.trace import find

assert mj.__version__=='3.11.0'
m=loop.plant.build()
ref=loop.clips.load(find('example'),m)
assert m.nu==29 and m.nbody==31 and len(ref)==501
controller,_=loop.make('program:'+str(SRC/'controller'))
controller.reset(None,ref.window(0,51))
assert list(controller.driven)==list(range(29))
assert loop.plant.IMUS[0]==m.site(0).name
assert [m.body(n).id for n in loop.LINKS]==[1,23,30]
assert len(bytes(controller.robot))==1504
for k in range(500):
    fields=[np.ascontiguousarray(x[k:k+51]) for x in (ref.qpos,ref.qvel,ref.pos,ref.quat,ref.lin)]
    clean=controller.settle(fields)
    assert clean is fields
def mjb(model):
    buf=np.empty(mj.mj_sizeModel(model),dtype=np.uint8)
    mj.mj_saveModel(model,None,buf)
    return buf.tobytes()
def pad(x):
    return x+bytes((-len(x))%8)
a=mjb(m);b=mjb(controller.planner.m)
arrays=[v.astype('<f8').tobytes() for v in (ref.qpos,ref.qvel,ref.pos,ref.quat,ref.lin)]
(OBJ/'inputs').write_bytes(struct.pack('<II',len(a),len(b))+pad(a)+pad(b)+bytes(controller.robot)+b''.join(arrays))
keys='examples/minimal_loop.py controller/controller.py controller/plan.c controller/estimator.c controller/robot.h gtrack/contract.py gtrack/clips.py cbwbt/plant.py robots/unitree_g1/robot.json LICENSE'.split()
(OBJ/'program').write_text(json.dumps({k:(SRC/k).read_text() for k in keys}))
act=controller.act;out=[]
def capture(obs,preview):
    a=act(obs,preview)
    out.append(a.copy())
    return a
controller.act=capture
loop.make=lambda p:(controller,None)
metrics=loop.main()
native=dict(source='28bf4b7198ba553fd94bdabe6a3511553e70a251',platform=sys.platform,mujoco=mj.__version__,numpy=np.__version__,trial='-DNOCLOCK',
  frames=len(out),cm=metrics,first=out[0].tolist(),targets_sha256=hashlib.sha256(np.asarray(out).tobytes()).hexdigest(),
  assets={k:hashlib.sha256((SRC/k).read_bytes()).hexdigest() for k in keys+['examples/example_g1.npz','robots/unitree_g1/model.xml']})
(T/'native.json').write_text(json.dumps(native,indent=2)+'\n')
print(metrics)
