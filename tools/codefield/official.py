"""Run one original Blender field. Pin CPU threads and measure geometry in flight."""
import argparse, hashlib, json, runpy, sys, time, types
from pathlib import Path
import numpy as np
from PIL import Image
from pin import DST, BUDGETS
p=argparse.ArgumentParser()
p.add_argument('source',type=Path)
p.add_argument('budget',choices=BUDGETS)
p.add_argument('--val',type=Path)
p.add_argument('--no-render',action='store_true')
p.add_argument('--arrays',action='store_true')
a=p.parse_args()
S=a.source.resolve()
dest=Path('array-qa' if a.arrays else 'render-qa')
dest.mkdir(exist_ok=True)
t0=time.time()
for file,d in json.loads((DST/'manifest.json').read_bytes())['files'].items():
    assert hashlib.sha256((S/d['path']).read_bytes()).hexdigest()==d['sha256']
sys.path.insert(0,str(S/'fields'/a.budget))
import world
if a.no_render: sys.modules['bpy']=types.ModuleType('bpy')
r=types.ModuleType('renderer')
sys.modules['renderer']=r
renderer=(S/'renderer.py').read_text()
assert renderer.count('r=s.render;')==1
exec(compile(renderer.replace('r=s.render;',"r=s.render;r.threads_mode='FIXED';r.threads=1;"),str(S/'renderer.py'),'exec'),r.__dict__)
result=dict(budget=a.budget,numpy=np.__version__)
if not a.no_render: result.update(bpy=r.bpy.app.version_string)
original=r.unpack_scene
def wrapped():
    v,f,c,d=original()
    if a.arrays:
        np.asarray(c,dtype='<f4').tofile(dest/f'{a.budget}-c.f32')
        np.asarray(d,dtype='<f4').tofile(dest/f'{a.budget}-d.f32')
    result.update(vertices=len(v),triangles=len(f),unpackSeconds=round(time.time()-t0,3))
    def digest(x,dtype):return hashlib.sha256(np.ascontiguousarray(x,dtype).tobytes()).hexdigest()
    result.update(xyzF32=digest(v,'<f4'),faceU32=digest(f,'<u4'),cF32=digest(c,'<f4'),dF32=digest(d,'<f4'))
    if hasattr(world,'b'):
        result.update(coeffInt8=digest(world.b,'i1'),nonzero=[round(np.count_nonzero(i)/i.size,4) for i in (world.x,world.y,world.z)])
    ids=np.linspace(0,len(v)-1,65,dtype=int)
    result.update(samples=[[int(i),*map(float,v[i]),*map(float,c[i]),*map(float,d[i] if a.budget!='500B' else [])] for i in ids])
    points=[(0.,0.,.2,.6,.2),(-.656,-1.168,-.58,.8,.7),(.656,1.184,1.04,.3,1.4),(.75,1.,.05,.45,2.)]+[(*map(float,v[i]),i%31/5,i%23/8) for i in ids]
    result.update(queries=[[*pt,*map(float,world.P(*pt))] for pt in points])
    assert len(f)>0 and np.isfinite(v).all() and np.isfinite(c).all() and np.isfinite(d).all()
    (dest/f'{a.budget}.json').write_text(json.dumps(result,indent=1)+'\n')
    print('unpack',a.budget,len(v),len(f),result['unpackSeconds'],flush=True)
    return v,f,c,d
r.unpack_scene=wrapped
if a.no_render: wrapped()
else:
    sys.argv=[str(S/'render.py'),a.budget]+(['--val',str(a.val)] if a.val else [])
    runpy.run_path(sys.argv[0],run_name='__main__')
    rgb=np.asarray(Image.open(f'out/{a.budget}/13.png').convert('RGB'))
    result.update(totalSeconds=round(time.time()-t0,3),previewRGB=hashlib.sha256(rgb.tobytes()).hexdigest())
    ref=S/'previews'/f'{a.budget}.png'
    if ref.exists():
        delta=np.abs(np.asarray(Image.open(ref).convert('RGB'),dtype=np.int16)-rgb)
        result.update(vsPreviewMax=int(delta.max()),vsPreviewMAD=float(delta.mean()),vsPreviewChanged=int(np.any(delta,axis=2).sum()))
    (dest/f'{a.budget}.json').write_text(json.dumps(result,indent=1)+'\n')
    print({k:v for k,v in result.items() if k not in ('samples','queries')})
