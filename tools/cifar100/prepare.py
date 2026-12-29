"""Build model parameters and a consecutive sample from CIFAR-100. Never package expected answers."""
from pathlib import Path
import csv, hashlib, argparse, json, gzip

SHA='e474aa969ba603e232554e2f2ac97b1f5824fb5d'
HERE=Path(__file__).resolve().parent
OUT=HERE.parents[1]/'docs/lab/cifar100'
MODELS={'py17':'python/triples.py','wasm42':'wasm/predict.c','py42':'python/patches.py','prefix1704':'native/prefix.s','py167':'python/patches.py','py812':'python/patches.py','cooccur':'python/cooccur.py'}
TEXTURE=['columns256','pairs256','columns1024','pairs1024']
MODELS.update({k:'native/pairs.s' for k in TEXTURE})


def digest(b):
    return hashlib.sha256(b).hexdigest()


def table(p):
    with p.open() as f:return [row for row in csv.DictReader(f,delimiter='\t') if row['split']=='test']


def prepare(bnn,cifar,offline):
    root=bnn/'cifar100/no-imports'
    images=(cifar/'test.bin').read_bytes()
    names=(cifar/'fine_label_names.txt').read_bytes()
    assert digest(images)=='d8b1e6b7b3bee4020055f0699b111f60b1af1e262aeb93a0b659061746f8224a'
    assert digest(names)=='4a53f81a8af29bb6aa646bfe2c455db1b061edfde82a39c0cfc313ef536c681b'
    assert images[2:3074]==(root/'results/example.rgb').read_bytes()
    OUT.mkdir(parents=True,exist_ok=True)
    def keep(b,name):
        if offline:
            dest=OUT.parents[1]/'media/sources'/name
            dest.parent.mkdir(exist_ok=True,parents=True)
            dest.write_bytes(b)
    contract=table(root/'results/payloads.tsv')
    acc=table(root/'results/scores.tsv')
    original=(root/'wasm/test.wasm').read_bytes()
    assert digest(original)=='cf105c9219a2c16ae4c8b15d7094b811a9a7a1c3d5a2e24cb696027629ad9193'
    keep(original,'cifar-test.wasm.bin')
    meta={'commit':SHA,'names':names.decode().split(),'wasm':digest(original),'models':{},
          'test':digest(images),'samples':36}
    # For the native programs the payload list gives ELF hashes. Pin each
    # source file separately so the reader can display both original files.
    classifier=(root/'native/pairs.c').read_bytes()
    meta['pairsC']=digest(classifier)
    assert meta['pairsC']=='a56470f4aa7bc5a6b164950ad8986f580a20c51dcbac813b4e0a992840315696'
    keep(classifier,'cifar-pairs.c.txt')
    meta['encoder']=digest((OUT/'texture.wasm').read_bytes())
    assert meta['encoder']=='b45526edbe698ac4efb69ecc9ada5eec074eb898235bfbc673d59bc37b4397f1'
    stream=bytearray()
    with gzip.open(root/'results/predictions.csv.gz','rt') as f:
        rows=[r for r in csv.DictReader(f) if r['split']=='test']
    assert len(rows)==10000
    assert all(int(r['source_row'])==i and int(r['label'])==images[i*3074+1] for i,r in enumerate(rows))
    for key,path in MODELS.items():
        source=(root/path).read_bytes()
        weights=(root/'weights'/('py42' if key=='wasm42' else key)).read_bytes()
        record=next(r for r in acc if r['model']==key)
        pred=bytes(int(r[key]) for r in rows)
        assert digest(pred)==record['prediction_sha256']
        n=sum(p==images[i*3074+1] for i,p in enumerate(pred))
        assert n==int(record['correct'])
        if key=='prefix1704':
            # payloads.tsv lists the complete ELF file for this model.
            assert digest(weights)=='c97961983997385baf6ec85608a27a922a318d61eb6fbb0ebcd5eccbb8d474fe'
            assert digest(source)=='0e1e804f29392e900324b4744bbaec9868985eaa253c80e3f62372af9618a021'
            assert len(weights)==1020 and int(record['deployed_bytes'])==684+len(weights)
        else:
            assert any(r['model']==('py42' if key=='wasm42' else key) and digest(weights) in r.values() for r in contract)
            if key in TEXTURE:
                assert digest(source)=='8e3020f26ba07cec6df90b5ef84d7612f59b3b2d9252b55aac8f9393f1e18dbf'
                assert len(weights)==(16200 if key.endswith('256') else 64200)
                assert int(record['deployed_bytes'])==len(weights)+(4992 if key.endswith('256') else 5040)
            elif key!='wasm42':
                assert any(r['model']==key and digest(source) in r.values() for r in contract)
        keep(source,'cifar-'+path.split('/')[-1]+'.txt')
        offset=meta['models']['wasm42']['offset'] if key=='py42' else len(stream)
        meta['models'][key]={'path':path,'sha':digest(source),'offset':offset,'size':len(weights),
                             'total':int(record['deployed_bytes']),'correct':n,'prediction':digest(pred)}
        if key in TEXTURE:meta['models'][key]['texture']=True
        if key=='py42':
            assert weights==stream[offset:offset+len(weights)]
            assert digest(pred)==meta['models']['wasm42']['prediction']
        else:
            stream+=weights
    sample=images[:3074*meta['samples']]
    stream+=sample
    meta['digest']=digest(stream)
    (OUT/'inputs.bin').write_bytes(gzip.compress(stream,mtime=0))
    (OUT/'catalog.js').write_text('export const catalog='+json.dumps(meta,separators=(',',':'))+';\n')
    print('Models',len(MODELS),'sample images',meta['samples'],'verified official labels',len(rows))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('bnn',type=Path)
    p.add_argument('cifar',type=Path)
    p.add_argument('--offline',action='store_true')
    args=p.parse_args()
    prepare(args.bnn,args.cifar,args.offline)
