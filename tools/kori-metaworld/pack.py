"""Pack the canonical scene tree, removing only texture references."""
import gzip,struct,posixpath,json
import xml.etree.ElementTree as ET
from native import pkg,lab
files={}
def add(key):
    assert '..' not in key.split('/')
    if key in files:return
    content=(pkg/'assets'/key).read_bytes()
    if key.endswith('.xml'):
        tree=ET.fromstring(content)
        for node in tree.iter():
            for child in list(node):
                if child.tag=='texture':
                    node.remove(child)
            node.attrib.pop('texture',None)
            path=node.get('file')
            if path and node.tag!='texture':
                add(posixpath.normpath(posixpath.join('sawyer_xyz',path)))
        content=ET.tostring(tree)
    files[key]=content
for scene in ('stick_obj','assembly_peg','peg_insertion_side','shelf_placing','pick_place_wall_v3','box'):
    add('sawyer_xyz/sawyer_'+scene+'.xml')
manifest=json.dumps([[k,len(v)] for k,v in files.items()]).encode()
with (lab/'assets.bin').open('wb') as out:
    with gzip.GzipFile(fileobj=out,mode='wb',mtime=0) as stream:
        stream.write(struct.pack('<I',len(manifest)))
        stream.write(manifest)
        for data in files.values():stream.write(data)
print(len(files),out.tell() if not out.closed else (lab/'assets.bin').stat().st_size)
