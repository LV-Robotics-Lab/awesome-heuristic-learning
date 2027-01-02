"""Build the checkpoint and manifest files from a private native run."""
from pathlib import Path
import gzip, json, hashlib, sys, xml.etree.ElementTree as ET
import numpy as np

revision='05cd97ac77634673080d6328b039ccd1db4db752'
upstream='pyromind-dynamics/Zero_NN_CasP_Humanoid_Precision_Assembly'
root,run,out=map(Path,sys.argv[1:])
out.mkdir(exist_ok=True,parents=True)
base='tabletop_transfer/fitted_station/'
py=['plant','pilot_seat','center_seat','pilot_feedback','pilot_geometry','pilot_profile','assess','friction_world']
raw='scene_flat60/station.xml'

def digest(b):
    return hashlib.sha256(b).hexdigest()

def index(name):
    data=(root/name).read_bytes()
    return [len(data),digest(data)]

def write(name, data):
    payload=gzip.compress(data,compresslevel=7,mtime=0)
    (out/name).write_bytes(payload)
    return [len(payload),digest(payload)]

original=ET.parse(root/raw)
case=ET.parse(run/'case.xml')
# Only the workcell choices vary. Keep upstream meshes and all robot definitions
# at their original host and let MuJoCo compile them at the point of use.
paths=[raw]+['scene_flat60/'+x.get('file') for x in original.iter() if x.get('file')]
assert len(paths)==332 and len(set(Path(p).name for p in paths))==len(paths)
assert len(list(case.iter()))==len(list(original.iter()))+2
edits={}
weld=case.find('./equality/weld')
assert weld is not None and weld.get('name')=='stiction_weld'
case.find('./equality').remove(weld)
for x,y in zip(original.iter(),case.iter()):
    assert x.tag==y.tag
    if x.get('file'):
        assert Path(y.get('file')).name==Path(x.get('file')).name
        continue
    diff={k:v for k,v in y.attrib.items() if x.get(k)!=v}
    if diff:
        name=x.get('name','')
        assert name=='turntable' or name.startswith('spindle_')
        edits[name]=diff
manifest=dict(repo=upstream,revision=revision,base=base,scene=raw,edits=edits,weld=weld.attrib,
              files={name:index(name) for name in [*paths,*[base+n+'.py' for n in py]]})
z=json.loads((run/'capture.json').read_text())
audit=np.load(run/'000/trace.npz',allow_pickle=False)
s=np.load(run/'capture.npz',allow_pickle=False)
samples=s['samples']
result=json.loads((run/'000/result.json').read_text())
assert result['full'] and result['full_without_station_contact'] and result['last_stage']=='finished'
assert z['native'] and z['nstate']==636 and samples.shape==(2128,739)
assert np.max(np.abs(samples[:,0]+samples[:,1]-audit['time'][10:]))<2e-7
np.testing.assert_array_equal(s['native'][:,20:55].astype('f4'),audit['qpos'][10:])
assert len(z['feeds'])==1 and len(z['moves'])==3 and z['proofs'][0]['result']
for k in ('flim','range','native','table','fixture'):
    z.pop(k)
z['proof_input']={k:z['proof_input'][k] for k in ('T','reaction')}
z['proofs']=[{'t':z['proofs'][0]['t']}]
for move in z['moves']:
    move.pop('target')
    move.pop('axis')
    for key in list(move['tr']):
        if key not in ('commanded_travel_mm','measured_travel_mm','motion_stopped','stopped','reaction','margin_mm','depth_mm'):
            del move['tr'][key]
for f in z['feeds']:
    del f['heights']
del z['seat_input']['why']
del z['score_input']['desk']
z['audit']=dict(time=audit['time'].tolist(),pos=audit['part'][:,:3,3].tolist(),
                final=audit['part'][-1].tolist(),stage=audit['stage'].tolist(),
                held=audit['held'].astype(bool).tolist())
pack=write('inputs.bin',json.dumps(z,separators=(',',':'),allow_nan=False).encode())
frames=write('states.bin',samples.astype('<f8').tobytes())
manifest.update(inputs=pack,states=frames,count=len(samples),stride=samples.shape[1])
(out/'assets.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
print(f'{len(samples)} samples, {pack[0]+frames[0]} compressed bytes. Source SHA-256 manifest: {len(manifest["files"])} files.')
