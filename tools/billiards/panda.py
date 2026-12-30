"""Build the Apache-licensed dynamics subset. All collision files stay byte-exact."""
from pathlib import Path
from xml.etree import ElementTree as ET
import shutil
import sys

HERE = Path(__file__).resolve().parents[2] / 'docs/lab/billiards/panda'


def prepare(source, target=HERE):
    folder=source/'env'/'panda'
    root=ET.parse(folder/'panda.xml').getroot()
    assets=root.find("asset")
    keep={e.get("mesh") for e in root.iter('geom') if e.get('class')=='collision'}
    for mesh in list(assets.findall('mesh')):
        if (mesh.get('name') or Path(mesh.get('file')).stem) not in keep:
            assets.remove(mesh)
    # Keep the geom order, body inertias and collision mesh IDs unchanged.
    # The Three.js layer reads the external visual meshes from panda.bin.
    n=0
    for g in root.iter('geom'):
        if g.get('class')=='visual':
            del g.attrib['mesh']
            g.attrib.update(type='sphere',size='.00001',mass='0')
            n+=1
    assert n>50 and len(keep)==12
    target.mkdir(parents=True,exist_ok=True)
    xml = ('<!-- Derived from Google DeepMind MuJoCo Menagerie (Apache-2.0). '
           'Display-only meshes replaced by inert placeholders. See NOTICE.txt. -->\n'
           + ET.tostring(root,encoding='unicode')+'\n')
    (target/'panda.xml').write_text('\n'.join(line.rstrip() for line in xml.split('\n')))
    shutil.copyfile(folder/'LICENSE',target/'LICENSE')
    files={}
    bundle=bytearray()
    for mesh in assets.findall('mesh'):
        name=mesh.get('file')
        raw=(folder/'assets'/name).read_bytes()
        files[name]=[len(bundle),len(raw)]
        bundle.extend(raw)
    (target/'collision.bin').write_bytes(bundle)
    return files


if __name__=='__main__':
    import json
    print(json.dumps(prepare(Path(sys.argv[1]).resolve()),indent=2))
