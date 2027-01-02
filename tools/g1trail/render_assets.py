"""Export only the visible parts. MuJoCo uses its full collision scene."""
from pathlib import Path
import xml.etree.ElementTree as ET
import gzip, hashlib, json, struct
import numpy as np
import mujoco as mj
from prepare import SITE, inputs, model

def export():
    _,course,_,_,_=next(inputs())
    m=model(course)
    directory=Path("assets/g1")
    visual=ET.parse(directory/"g1.xml")
    files={g.get("name",Path(g.attrib["file"]).stem):g.attrib["file"] for g in visual.findall("./asset/mesh")}
    raw=bytearray()
    parts=[]
    for body in visual.iter("body"):
        idx=m.body(body.attrib["name"]).id
        for geom in body.findall('./geom[@class="visual"]'):
            name=geom.attrib["mesh"]
            stl=(directory/"display"/files[name]).read_bytes()
            assert geom.get("quat","1 0 0 0")=="1 0 0 0"
            n=struct.unpack_from("<I",stl,80)[0]
            assert len(stl)==84+n*50
            tris=np.ndarray(shape=(n,3,3),dtype="<f4",buffer=stl,offset=96,strides=(50,12,4))
            pts,keys=np.unique(tris.reshape((-1,3)),axis=0,return_inverse=True)
            assert len(pts)<65536
            if len(raw)%4:raw.extend(b"\0\0")
            parts.append([idx,name,geom.get("material","metal"),list(map(float,geom.get("pos","0 0 0").split())),len(raw),len(pts),n])
            raw.extend(pts.astype("<f4").tobytes())
            raw.extend(keys.astype("<u2").tobytes())
    bike=[]
    for j,b in enumerate(m.geom_bodyid):
        if b<31 or not m.geom(j).name:continue
        bike.append([int(b),m.geom(j).name,int(m.geom_type[j]),m.geom_size[j].tolist(),m.geom_pos[j].tolist(),m.geom_quat[j].tolist()])
    data=gzip.compress(raw,mtime=0)
    (SITE/"rider.bin").write_bytes(data)
    (SITE/"rider.json").write_text(json.dumps(dict(parts=parts,bike=bike,joints=[m.joint(i+1).name for i in range(29)],sha256=hashlib.sha256(raw).hexdigest()),indent=1)+"\n")
    (SITE/"UNITREE-LICENSE.txt").write_bytes((directory/"LICENSE").read_bytes())
    print(len(parts),len(data))

if __name__=="__main__":
    export()
