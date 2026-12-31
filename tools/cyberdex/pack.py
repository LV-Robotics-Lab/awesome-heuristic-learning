"""Package unmodified CyberStudio code and lossless MuJoCo assets. No rollouts."""
import gzip,json,sys
from types import SimpleNamespace
from origin import digest,REF,WEB,NAMES,P,sources
ih,root=sources(sys.argv[1])
np=ih.np
import rig

WEB.mkdir(exist_ok=True,parents=True)
for src,name in [('CyberAgent/LICENSE','LICENSE'),('LICENSE-DATA','LICENSE-DATA'),('NOTICE','NOTICE')]:
    (WEB/(name+'.txt')).write_bytes((root/src).read_bytes())

def pack(name,raw):
    data=bytearray(gzip.compress(raw,compresslevel=9,mtime=0))
    data[9]=255
    (WEB/(name+'.bin')).write_bytes(data)
    print(name,'raw',len(raw),'packed',len(data))
    return {'compressed':digest(data),'plain':digest(raw)}

# Preserve every normal, triangle and floating-point bit emitted by the original
# hand_meshes(). The 24 binary STL files have zero normals, header and attributes.
# Replace repeated vertex triples with uint16 indices for transport only.
stl=rig.hand_meshes()
table={}
buf=bytearray()
for name,raw in stl.items():
    faces=int.from_bytes(raw[80:84],'little')
    records=np.frombuffer(raw,offset=84,dtype=np.uint8).reshape(faces,50)
    assert not any(raw[:80]) and not np.any(records[:,:12]) and not np.any(records[:,48:])
    triples=records[:,12:48].copy().view('V12').ravel()
    points,indices=np.unique(triples,return_inverse=True)
    assert len(points)<65536
    assert points[indices].tobytes()==triples.tobytes()
    table[name]=[len(buf),len(points),faces]
    buf.extend(points.tobytes())
    buf.extend(indices.astype('<u2').tobytes())
    while len(buf)%4:buf.append(0)
meshes=pack('hand',bytes(buf))

# rig.build() normally hands its final text directly to MuJoCo. Capture that
# exact input here. The browser compiles the corresponding models on demand.
rig.mj=SimpleNamespace(MjModel=SimpleNamespace(from_xml_string=lambda xml,assets:xml))
rig.hand_meshes=lambda:stl
def xml(move,mu=ih.MU,grow=0.0,gain=1.0):
    return rig.build(world=move.piece(mu,grow),hand_pos=ih.HAND_POS,hand_quat=move.hand_quat,kp_scale=gain)

specs={}
for name in NAMES:
    move=ih.MOVES[name]
    controllers=move.controller.read_bytes().decode()
    specs[name]=dict(controller=controllers,axis=move.axis,frame=move.frame,hand_quat=move.hand_quat,
                     either=move.either,lean=move.lean,cradle=move.cradle,camera=move.camera,
                     xml={'rest':xml(move),
                          **{'mu-'+str(v):xml(move,mu=v) for v in ih.FRICTIONS if v!=ih.MU},
                          **{'grow-'+str(int(mm)):xml(move,grow=mm/1000) for mm in ih.GROWTH_MM},
                          **{'gain-'+f'{n:g}':xml(move,gain=n) for n in ih.GAINS}})
tilts={}
for deg in ih.TILT_DEG:
    for direction,(x,y) in ih.TILTS.items():
        tx,ty=np.radians([deg*x,deg*y])
        gravity=9.81*np.array([np.sin(tx),np.sin(ty),-np.sqrt(max(0.0,1-np.sin(tx)**2-np.sin(ty)**2))])
        tilts[f"tilt-{int(deg)}-{direction.split()[0]}"]=gravity.tolist()
payload=dict(meshes=table,stl=digest(b''.join(stl.values())),hand_pos=ih.HAND_POS,moves=specs,
             starts=ih.starts(ih.ENTRY['starts']+1,1),tilts=tilts,
             limit=ih.OUT_OF_HAND,entry=ih.ENTRY,seconds=ih.SECONDS,min_turns=ih.MIN_TURNS,
             amplitude=ih.AMPLITUDE,schema=ih.SCHEMA,
             code={n:(root/P/n).read_bytes().decode() for n in ('inhand.py','rig.py','cyberdex/right.xml')})
program=pack('program',json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode())
(WEB/'pin.js').write_text('export default '+json.dumps(dict(ref=REF,hand=meshes,program=program),indent=2)+';\n')
