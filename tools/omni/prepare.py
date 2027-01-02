"""Prepare the two original training views and held-out test pixels from run01."""
from pathlib import Path
import sys
import hashlib
from zipfile import ZipFile
import cv2
import numpy as np

cv2.setNumThreads(1)
root = Path(sys.argv[1])
data = root / 'episodes.zip'
assert hashlib.sha256(data.read_bytes()).hexdigest() == '437c1eeab0af8484112e1b4cc0f3d541ec727f7c47b9b202da738af9dfd6c325'
rng = np.random.default_rng(0)
params = rng.random((20,4))
with ZipFile(data) as z, (root/'support.bin').open('wb') as s, (root/'queries.bin').open('wb') as q:
    def load(key):
        a = cv2.imdecode(np.frombuffer(z.read('run01/'+key+'.png'),'u1'),cv2.IMREAD_COLOR)
        assert a.shape == (105,105,3) and np.array_equal(a[:,:,0],a[:,:,2])
        return a

    def resize(im):
        return cv2.resize(im,(384,384),interpolation=cv2.INTER_LINEAR)

    for i, (crop, _, contrast, tilt) in enumerate(params,1):
        im = load(f'training/class{i:02d}')
        rim = int(105*(1-(.885+.11*crop))*.5)
        gamma = .68+.44*contrast
        lut = np.rint((np.arange(256)/255.)**gamma*255).astype('u1')
        view = cv2.LUT(resize(im[rim:105-rim,rim:105-rim]),lut)
        matrix = cv2.getRotationMatrix2D((191.5,191.5),14*tilt-7,1.)
        variant = cv2.warpAffine(view,matrix,(384,384),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101)
        s.write(resize(im)[:,:,0].tobytes())
        s.write(variant[:,:,0].tobytes())
        q.write(load(f'test/item{i:02d}')[:,:,0].tobytes())
    labels = []
    for e in range(1,21):
        pairs = z.read(f'run{e:02d}/class_labels.txt').decode().splitlines()
        assert len(pairs) == 20
        for i, pair in enumerate(pairs,1):
            test, target = pair.split()
            assert test == f'run{e:02d}/test/item{i:02d}.png'
            labels.append(int(target[-6:-4])-1)
    (root/'labels.bin').write_bytes(bytes(labels))
