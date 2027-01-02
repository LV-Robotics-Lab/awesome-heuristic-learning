"""Build the licensed hand and cube physics assets and numerical test inputs."""
import ast
import gzip
import hashlib
import json
import pathlib
import shutil
import sys
import xml.etree.ElementTree as ET
import numpy as np
import mujoco

source=pathlib.Path(sys.argv[1]).resolve()
sys.path.insert(0,str(source))
import evaluate as e
from world import World, TILT
out=pathlib.Path(__file__).resolve().parents[2]/'docs/lab/acerola-cube'
assert mujoco.__version__=='4.1.0'
digest=lambda b: hashlib.sha256(b).hexdigest()
raw=(source/'810b.py').read_bytes()
assert len(raw)==810
keys=next(n.value for n in ast.walk(ast.parse(raw)) if isinstance(n,ast.Constant) and isinstance(n.value,bytes))
assert len(keys)==128
w=World()
m=w.m
spec=ET.parse(source/'scene/scene.xml')
asset=spec.find('asset')
for x in asset.findall('texture'):
    asset.remove(x)
for x in asset.findall('material'):
    x.attrib.pop('texture',None)
# No face artwork. The unused visual mesh is replaced by a blank placeholder.
blank=asset.find("mesh[@name='cubelet']")
blank.attrib.clear()
blank.attrib.update(name='cubelet',vertex=' '.join(str(x*.009) for pt in np.ndindex(2,2,2) for x in (np.array(pt)*2-1)))
parts={'scene.xml':ET.tostring(spec.getroot())}
for x in asset.findall('mesh'):
    fn=x.get('file')
    if fn:
        parts['assets/'+fn]=(source/'scene/assets'/fn).read_bytes()
bin_data=b''.join(parts.values())
(out/'hands.bin').write_bytes(gzip.compress(bin_data,6,mtime=0))
for name in ['wuji-description_MIT.txt','Apache-2.0.txt']:
    shutil.copyfile(source.parent/'licenses'/name,out/name)
starts={}
for seed in range(10200,10244):
    rng=np.random.default_rng(seed)
    v=rng.normal(size=6)
    for seg,scale in [(v[:3],1.5),(v[3:],2.5)]:
        seg*=scale/np.linalg.norm(seg)
    q=np.zeros(4)
    mujoco.mju_mat2Quat(q,TILT.ravel())
    mujoco.mju_quatIntegrate(q,np.radians(v[3:]),1.)
    toss=61
    moves=e.shuffle(seed,3)
    kicks=[]
    while toss < 1500+1200*len(e.quarters(moves)):
        f=rng.normal(size=3)
        f*=1/np.linalg.norm(f)
        kicks.append([toss,*f])
        toss+=int(rng.integers(100,200))
    starts[seed]=dict(moves=moves,turns=e.quarters(moves),pose=[*(v[:3]*.001),*q],kicks=kicks)
world=dict(core=w.core,pieces=w.pieces,homes=w.home,side=w.side,spin=w.spin,sense=w.sense,base=w.free,velocity=w.freev,
    wrist=[m.joint(f'{s}_{a}').id for s in ['left','right'] for a in ['yaw','pitch']],
    hard=[j for j in range(m.njnt) if m.joint(j).name.startswith(('left_','right_')) and m.jnt_limited[j]],
    touch=[g for g in range(m.ngeom) if w.side[g] in (1,2) and m.geom_contype[g]],
    q=w.qa,act=w.act)
info=dict(commit='67db7d272b929d6bcb2652b4460b838d6b64b88d',engine=digest(gzip.decompress((out.parent/'vendor/mj41/mujoco.bin').read_bytes())),
          digest=digest(bin_data),parts=[(k,len(v)) for k,v in parts.items()],world=world,bytes=list(keys),source=digest(raw))
write=lambda file,data:(out/file).write_text(json.dumps(data,separators=(',',':'),default=lambda a:a.tolist())+'\n')
write('model.json',info)
write('inputs.json',starts)
print('Physics pack',len(bin_data),'compressed',(out/'hands.bin').stat().st_size)
