"""Build the two 500-image fits and fresh NumPy/SciPy reference arrays."""
import argparse
import hashlib
import importlib.util
from pathlib import Path
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("root", type=Path, help="hl-regularization checkout")
parser.add_argument("raw", type=Path, help="Fashion-MNIST data/fashion folder")
parser.add_argument("out", type=Path)
args = parser.parse_args()
out = args.out
out.mkdir(parents=True, exist_ok=True)

def check(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(path)
    return path

def load(name, path, digest):
    spec = importlib.util.spec_from_file_location(name, check(args.root / path, digest))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

data = load('data', 'download_fmnist.py', '17356d9b4f453db4a97c377a8f026820af5218598906723e4ba9345ad709c099')
for name, sha in {
    't10k-images-idx3-ubyte.gz': '346e55b948d973a97e58d2351dde16a484bd415d4595297633bb08f03db6a073',
    't10k-labels-idx1-ubyte.gz': '67da17c76eaffca5446c3361aaab5c3cd6d1c2608764d35dfb1850b086bf8dd5',
    'train-images-idx3-ubyte.gz': '3aede38d61863908ad78613f6a32ed271626dd12800ba2636569512369268a84',
    'train-labels-idx1-ubyte.gz': 'a04f17134ac03560a47e3764e11b92fc97de4d1bfaf8ba1a3aa29af54cc90845',
}.items():
    check(args.raw / name, sha)
data.ROOT = str(out)
data.RAW_DIR = str(args.raw)
(out / "locked_test").mkdir(exist_ok=True)
data.build_splits(seed=42)
train = np.load(out / "data/fmnist_visible.npz")
test = np.load(out / "locked_test/fmnist_locked_test.npz")
X, y = test["X_test"], test["y_test"]
X.tofile(out / 'images.bin')
y.tofile(out / 'labels.bin')
for r, sha in [(4, '021edda6ef6400dd14029e4b4de7ece059030996503e251bbd1090427f98db8d'),
               (5, 'dced70bfde8d65aa1eb626d8d7a1b8a26dfa2106e73687df9839c8de5555ffe7')]:
    mod = load('classifier', f'runs/fmnist_hl_reg/history/round_0{r}.py', sha)
    model = mod.fit(train['X_train'], train['y_train'])
    print(r, model['Wq'].shape, flush=True)
    with (out / f'r{r}.bin').open('wb') as f:
        for name in ['sc','b','Wq']:
            model[name].tofile(f)
    for name, images in [('batch', X), ('shift', test['X_test_pert'])]:
        pred = mod.predict(model, images)
        print(name, float(np.mean(pred == y)), flush=True)
        pred.astype('u1').tofile(out / f'{r}-{name}.u8')
        if name == 'shift':
            images.tofile(out / 'shift.bin')
    for name, images in [('batch', X), ('alone', np.repeat(X, 3, axis=0))]:
        # Three copies give the center exactly the Sobel boundary of a singleton.
        # The only filter crossing the batch axis has radius one.
        stride = 3 if name == 'alone' else 1
        pieces = []
        for i in range(0,len(images),stride*500):
            lo,hi = max(0,i-1),i+stride*500
            batch = images[lo:hi+1].astype('f4') * np.float32(1/255)
            center = slice(i-lo+stride//2,hi-lo,stride)
            feats = mod._extract(batch)
            if name=='batch' and i==0:
                feats[:24].tofile(out / f'{r}-features.f32')
            x = .5*feats
            for d in (-1,1):
                x += .125*(mod._extract(mod._shift(batch,d,0)) + mod._extract(mod._shift(batch,0,d)))
            pieces.append((x @ (model['Wq']*model['sc']) + model['b'])[center])
        scores = np.concatenate(pieces)
        scores.tofile(out / f'{r}-{name}.f32')
        labels = scores.argmax(1)
        if name=='batch':
            assert np.array_equal(labels,np.fromfile(out/f'{r}-batch.u8','u1'))
        else:
            for i in range(len(X)):
                assert labels[i]==mod.predict(model,X[i:i+1])[0]
            print('changed', (labels!=np.fromfile(out/f'{r}-batch.u8','u1')).sum(),flush=True)
