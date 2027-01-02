"""Check shared sources and hash the exact site files used by the engine."""
import hashlib,json,sys
from pathlib import Path
import robosuite

src,ccd,mj=[Path(a).resolve() for a in sys.argv[1:4]]
root=Path(__file__).resolve().parents[2]/'docs/lab/kilobyte-libero'
repo='619lyz/kilobyte-libero'
pin='3174d98521c9d61bc97204ae9ce9a33129ebab68'
files={}
for name,original in [('shift.py','shift/policy.py'),('bookfix.py','bookfix/policy.py'),
                      ('sensors.py','sensor/sensors.py'),('trial.py','shift/trial.py'),
                      ('physical.py','bookfix/physical.py'),('LICENSE','LICENSE'),('LICENSE-LIBERO','LICENSE-LIBERO')]:
    out='src/'+name+('.txt' if name!='LICENSE' else '')
    data=(src/original).read_bytes()
    (root/out).write_bytes(data)
    files[name]=[out,hashlib.sha256(data).hexdigest(),f'https://github.com/{repo}/blob/{pin}/{original}']
o=Path(robosuite.__file__).parent/'utils/observables.py'
(root/'src/observables.py.txt').write_bytes(o.read_bytes())
files['robosuite/utils/observables.py']=['src/observables.py.txt',hashlib.sha256(o.read_bytes()).hexdigest(),'https://github.com/ARISE-Initiative/robosuite/blob/v1.4.0/robosuite/utils/observables.py']
lib=src/'local/LIBERO'
for name in ('controllers/base_controller.py','controllers/osc.py','controllers/config/osc_pose.json','utils/transform_utils.py','utils/control_utils.py','site_object.py'):
    libero=name=='site_object.py'
    if libero:
        dst='libero/'+name
        orig=lib/'libero/libero/envs/objects/site_object.py'
        link='https://github.com/Lifelong-Robot-Learning/LIBERO/blob/8f1084e3132a39270c3a13ebe37270a43ece2a01/libero/libero/envs/objects/site_object.py'
    else:
        dst='robosuite/'+name
        orig=Path(robosuite.__file__).parent/name
        link='https://github.com/ARISE-Initiative/robosuite/blob/v1.4.0/'+dst
    path='../libero67/src/'+dst+('.txt' if name.endswith('.py') else '')
    raw=(root/path).read_bytes()
    assert raw==orig.read_bytes(),dst
    files[dst]=[path,hashlib.sha256(raw).hexdigest(),link]
for file,name in [(ccd/'BSD-LICENSE','LICENSE-CCD'),(mj/'LICENSE','LICENSE-MuJoCo')]:
    (root/'src'/(name+'.txt')).write_bytes(file.read_bytes())
data={name:hashlib.sha256((root/name).read_bytes()).hexdigest() for name in ['physics.bin','scene.bin','paired.bin','matched.bin','fresh.bin','../rs-golf/arm.bin']}
(root/'files.js').write_text('export const revision='+json.dumps(pin)+', repo='+json.dumps(repo)+';\nexport const files='+json.dumps(files,indent=2)+';\nexport const data='+json.dumps(data,indent=2)+';\n')
