"""Read only reviewed files from the frozen release. Never run the archive installer or wrapper."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
from argparse import ArgumentParser
import csv,json,io,ast,base64,lzma,re

HERE=Path(__file__).resolve().parent
DOCS=HERE.parents[1]/'docs/lab/inkpanda'
REPO='zysilm/heuristic-learning-lab'
REV='5933bddd1261942bdd7af36b4813228f6747e1be'
ARCHIVE='sessions/panda_allegro_handwriting/20270101-165415-517bb5.zip'
ARCHIVE_HASH='ad9400820527fa8ff11634ff37e0eb881ebf13cd081bf68b128dbcc360895dbd'
POLICY_HASH='b214df86c186e7ce4b2a1f5bf2702037b917d177fcfebe7169e8bf962df361d1'
FIRST_HASH='7f4ff23afb4f10438d7cc4526673fba9a3b9fe4e1c1bbf189f4546a89c65bf42'
PROGRAMS=['arena.py','quality.py','metrics.py','dexcraft/scene.py','dexcraft/gen_pen.py']
FROZEN='freeze/nominal/policy.py'
GROUPS={'target':'',**{k:'examples/' for k in ['kai','han','latin']},
        **{k:'round1/heldout/' for k in ['mountain','shine','word','phrase']},
        **{k:'heldout/' for k in ['forest','river','solo','line']}}
def digest(b):
    return sha256(b).hexdigest()

def unpack(path,work,out):
    body=path.read_bytes()
    if digest(body)!=ARCHIVE_HASH: raise ValueError('Different source archive')
    z=ZipFile(io.BytesIO(body))
    data=dict(repo=REPO,rev=REV,path=ARCHIVE,sha=ARCHIVE_HASH,size=len(body),entries={},targets={})
    def take(name,store=True):
        item=z.getinfo('work/'+name)
        assert item.compress_type in [ZIP_DEFLATED,ZIP_STORED]
        b=z.read(item)
        target=work/name
        target.parent.mkdir(exist_ok=True,parents=True)
        target.write_bytes(b)
        if store:
            data['entries'][name]=dict(at=item.header_offset,n=item.file_size,
                packed=item.compress_size,method=item.compress_type,sha=digest(b))
        return b
    out.mkdir(exist_ok=True,parents=True)
    for name in PROGRAMS: take(name)
    for prefix,n,source,expected in ((FROZEN,7559,'plain.py',POLICY_HASH),
            ('round1/packed.py',7328,'round1/plain.py',FIRST_HASH)):
        frozen=take(prefix)
        payload=next(n.value for n in ast.walk(ast.parse(frozen)) if isinstance(n,ast.Constant) and isinstance(n.value,bytes))
        decoder=lzma.LZMADecompressor(memlimit=2**27)
        code=decoder.decompress(base64.b85decode(payload),max_length=14000)
        plaintext=take(source)
        if not decoder.eof or digest(code)!=expected or code!=plaintext or len(frozen)!=n:
            raise ValueError('Archive mismatch for '+prefix)
    for name in ('round1/new.log','retest.log'):
        take(name,False)
    for row in z.infolist():
        if re.fullmatch('work/robot/assets/(panda|allegro)/[A-Za-z0-9_.-]+[.](?:stl|obj)',row.filename):
            take(row.filename[5:],False)
    take('robot/panda_allegro_pbds.xml',False)
    for name in ['NOTICE.md','SafePBDS.txt','PandaAllegro.txt','DexWriting.txt','Arphic.txt']:
        (out/name).write_bytes(take('licenses/'+name,False))
    trials=list(csv.DictReader(io.StringIO(take('evidence/trials.csv',False).decode())))
    assert len(set(int(x['seed']) for x in trials))==len(trials)==140
    for name,folder in GROUPS.items():
        f=folder+name+'.png'
        take(f)
        cells=json.loads(take(folder+'cells.json',False))[name] if folder else [('新',0,133),('年',133,267),('好',267,400)]
        starts=[int(x['seed']) for x in trials if x['name']==name]
        data['targets'][name]=dict(file=f,cells=cells,seeds=starts)
    (out/'archive.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    (work/'targets.json').write_text(json.dumps(data['targets']))
    print('ZIP and source verified.',len(data['entries']),'reviewed members.',len(trials),'starts.')
if __name__=='__main__':
    p=ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('temp',type=Path)
    p.add_argument('--out',type=Path,default=DOCS)
    a=p.parse_args()
    unpack(a.archive,a.temp,a.out)
