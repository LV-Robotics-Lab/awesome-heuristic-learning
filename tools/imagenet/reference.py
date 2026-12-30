"""Run the pinned 6.3 recognizer on a bounded, unfiltered ImageNetV2 sample."""
import argparse
import csv
import gzip
import hashlib
import importlib.util
import io
from pathlib import Path
import tarfile
import time
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageFile
import torch

ARCHIVE='bf7781ccf2a9086a18d4d7153ab7e3e645e28f54fee8fe875e37a9289e2eedcd'
SOURCE='975d91b0dd980d7c88977646cca1c3472d02c4d3d7b74466a359ad1ecd4c5f80'
WEIGHTS='a4464d7572c30c4390dc0676ef354e207d60446f52ada644ebe590c4a21ff001'
RECORDS='ddd34d9bd55f7ae5514308e4029f2618d9486a3b57407cd1152ea2cbb935db57'
KEYS=['pred'+str(i) for i in range(1,6)]


def check(path,wanted):
    actual=hashlib.sha256(path.read_bytes()).hexdigest()
    if actual!=wanted:
        raise ValueError(f'{path} has SHA-256 {actual}, expected {wanted}')


def sample(archive,records):
    check(archive,ARCHIVE)
    check(records,RECORDS)
    with gzip.open(records,'rt') as csvfile:
        labels={r['filename']:r for r in csv.DictReader(csvfile)}
    assert len(labels)==10000
    # The official .tar.gz archive is an uncompressed tar. Stop at the last
    # complete JPEG within the first 12 MiB. The next entry is incomplete.
    with tarfile.open(archive,'r:') as tar:
        count=0
        for f in tar:
            if f.offset_data+f.size>archive.stat().st_size:
                break
            if not f.isfile() or not f.name.endswith('.jpeg') or '/.' in f.name:
                continue
            name='/'.join(f.name.split('/')[-2:])
            row=labels[name]
            data=tar.extractfile(f).read()
            assert hashlib.sha256(data).hexdigest()==row['sha256']
            yield (name,row,f.offset_data,data)
            count+=1
    assert count==90


def model(source):
    check(source,SOURCE)
    spec=importlib.util.spec_from_file_location('recognizer',source)
    impl=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(impl)
    return impl


def mixed(a,b,*,out_dtype):
    # CUDA has FP16 input / FP32 output mm and bmm. CPU PyTorch lacks
    # this overload. Cast the two half inputs exactly before multiplication.
    assert out_dtype==torch.float32 and a.dtype==b.dtype==torch.float16
    return a.float() @ b.float()


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path,help='Upstream imagenet/6.3 directory')
    p.add_argument('archive',type=Path,help='First 12 MiB of the original V2 archive')
    p.add_argument('output',type=Path)
    p.add_argument('--input-dir',type=Path,help='Optional private folder for browser input checks')
    p.add_argument('--cuda',action='store_true',help='Run the unmodified CUDA implementation')
    args=p.parse_args()
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    ImageFile.LOAD_TRUNCATED_IMAGES=True
    base=args.directory/'model'
    check(base/'data.pt',WEIGHTS)
    impl=model(base/'model.py')
    if args.cuda:
        recognizer=impl.load(base)
    else:
        state=torch.load(base/'data.pt',weights_only=True,map_location='cpu')
        recognizer=impl.Recognizer(state)
    if args.input_dir:
        args.input_dir.mkdir(parents=True,exist_ok=True)
    n1=n5=0
    t0=time.monotonic()
    with args.output.open('w',newline='') as stream:
        w=csv.writer(stream,lineterminator='\n')
        w.writerow(['filename','offset','length','sha256','true_class','width','height','rgb_sha256',
                    'crop_sha256','published','local','top1_agrees','five_agree_in_order'])
        for i,(name,r,start,data) in enumerate(sample(args.archive,args.directory/'evaluation/v2.csv.gz'),1):
            with Image.open(io.BytesIO(data)) as decoded:
                x=np.array(decoded.convert('RGB'))
            h,width,_=x.shape
            crop=impl.rectangle(Image.fromarray(x),recognizer.cfg['sizes'][0])
            if args.input_dir:
                (args.input_dir/f'{i:03}.jpeg').write_bytes(data)
                x.tofile(args.input_dir/f'{i:03}.rgb')
                crop.tofile(args.input_dir/f'{i:03}.crop')
            if args.cuda:
                actual=recognizer(x)
            else:
                with patch.object(impl.t,'mm',mixed),patch.object(impl.t,'bmm',mixed):
                    actual=recognizer(x)
            published=[int(r[k]) for k in KEYS]
            n1+=int(actual[0]==published[0])
            n5+=int(actual==published)
            w.writerow([name,start,len(data),r['sha256'],r['true_class'],width,h,
                        hashlib.sha256(x.tobytes()).hexdigest(),hashlib.sha256(crop.tobytes()).hexdigest(),
                        ' '.join(map(str,published)),' '.join(map(str,actual)),int(actual[0]==published[0]),
                        int(actual==published)])
            stream.flush()
            print(i,'top one',n1,'ordered five',n5,'elapsed',round(time.monotonic()-t0,1),flush=True)


if __name__=='__main__':
    main()
