
"""Losslessly index and gzip only the robot STL vertices. No apartment asset export."""
import argparse, gzip, hashlib, io, json, struct, subprocess
from pathlib import Path
from xml.etree import ElementTree as ET
import numpy as np

REV = "5ab57a37461845c04f8f3c87f26457f51fcfa64a"
HERE = Path(__file__).resolve().parent
REMOTE = ("headphones", "desk", "chair", "lower-shelves", "shelf-worktop",
          "upper-shelves-sides", "upper-shelves")

def hashbytes(b):
    return hashlib.sha256(b).hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("out", type=Path, help="Destination already containing plans.json")
    args=parser.parse_args()
    root=args.root.resolve(); out=args.out.resolve()
    if out.is_relative_to(root): raise ValueError("Do not write to the checkout")
    git=lambda *a:subprocess.check_output(["git","-C",str(root),*a])
    if git("rev-parse","HEAD").decode().strip()!=REV: raise ValueError("Unexpected upstream commit")
    if git("diff","--no-ext-diff","--name-only","HEAD","--","home/robot.xml","home/mujoco/"):
        raise ValueError("Use an unmodified checkout")
    source=json.loads((HERE/"hashes.json").read_text())
    for name,digest in source.items():
        if hashbytes((root/name).read_bytes())!=digest:raise ValueError(name)
    xml=ET.parse(root/"home/robot.xml")
    out.mkdir(exist_ok=True,parents=True)
    body=io.BytesIO()
    groups=[]
    stl=np.dtype([("normal","<f4",3),("xyz","<f4",(3,3)),("flags","<u2")])
    robot=xml.find('.//body[@name="robot"]')
    for b in robot.iter("body"):
        for g in b.findall('geom[@class="seen"]'):
            name=g.get("mesh")
            assert name.startswith("robot-") and not g.get("pos") and not g.get("quat")
            path=root/"home/mujoco"/(name+".stl")
            if not path.is_file():raise ValueError(name)
            raw=path.read_bytes()
            n,=struct.unpack_from("<I",raw,80)
            a=np.frombuffer(raw,dtype=stl,count=n,offset=84)
            assert len(raw)==84+n*50
            points,idx=np.unique(a["xyz"].reshape(-1,3),return_inverse=True,axis=0)
            idx=idx.ravel()
            assert len(points)<65536 and np.array_equal(points[idx],a["xyz"].reshape(-1,3))
            groups.append(dict(body=b.get("name"),name=name,offset=body.tell(),vertices=len(points),
                               indices=idx.size,rgb=list(map(float,g.get('rgba').split()[:3]))))
            body.write(points.astype("<f4").tobytes())
            body.write(idx.astype("<u2").tobytes())
            while body.tell()%4:body.write(b"\0")
    j=json.dumps(groups,separators=(",",":")).encode()
    j+=b" "*(-len(j)%4)
    package=struct.pack("<I",len(j))+j+body.getvalue()
    (out/"robot.bin").write_bytes(gzip.compress(package,mtime=0))
    (out/"LICENSE").write_bytes((root/"LICENSE").read_bytes())
    assets={k:v for k,v in source.items() if k!="LICENSE"}
    assets["plans.json"]=hashbytes((out/"plans.json").read_bytes())
    assets["robot.raw"]=hashbytes(package)
    for name in REMOTE:
        for g in xml.find('.//body[@name="'+name+'"]').findall('geom[@class="seen"]'):
            mesh=g.get("mesh")
            assert mesh.startswith(name+".") and not g.get("pos") and not g.get("quat")
            remote="home/mujoco/"+mesh+".msh"
            assets[remote]=hashbytes((root/remote).read_bytes())
    (out/"assets.js").write_text("export const assets="+json.dumps(assets,indent=2)+";\n")
    print(len(groups),"robot meshes,",sum(x["indices"]//3 for x in groups),"triangles,",
          (out/"robot.bin").stat().st_size,"bytes compressed")

if __name__=="__main__":main()
