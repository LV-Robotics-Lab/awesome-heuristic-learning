"""Check pinned program outputs against the expanded classifier and prepare inputs."""
import ast
import gzip
import hashlib
import json
from pathlib import Path
import sys
import numpy as np

here = Path(__file__).resolve().parent
lab = here.parents[1] / 'docs/lab/pure-hl-mnist'
sys.path.insert(0, str(lab))
from engine import classify

repo, data = map(Path, sys.argv[1:3])
def read(path, expected):
    text = path.read_bytes()
    assert hashlib.sha256(text).hexdigest() == expected, path
    return text
images = gzip.decompress(read(data / 't10k-images-idx3-ubyte.gz', '8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6'))
labels = gzip.decompress(read(data / 't10k-labels-idx1-ubyte.gz', 'f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6'))[8:]
x = np.frombuffer(images, dtype='u1', offset=16).reshape(-1,28,28).astype('f') / 255
bench = read(repo / 'bench.py', '62b9921439543392d23b46a16f215d11733b0d06b2c255c9b54d9352dc7d0862')
ns = {'__file__':str(repo/'bench.py')}
exec(compile(bench, 'bench.py', 'exec'), ns)
suite = ns['build_jitter_suite'](x, 202)
subset = np.stack([a[:20] for a in suite.values()]).astype('<f4')
subset.tofile(lab / 'pixels.bin')
(lab / 'labels.json').write_text(json.dumps(list(labels[:20]))+'\n')
rows={}
for size, name, expected in [
        (577,'weng_compact_580b_snippet.py','82a51955b5138a226cc60425a446dc8fecc264eca1e2342231e73649c965fac3'),
        (999,'weng_full_fogfixed_snippet.py','67ed087d1ffd5b48e445b09c21695b859b2dca303a98b5711d851fecc08656e5'),
        (300,'weng_ultracompact_300b_snippet.py','81a033096a98ec27934db11f6299c13a19dc76dfd10b35960db37b6ff2e8d0d0')]:
    source=read(repo/name,expected)
    packed,=[v.value for v in ast.walk(ast.parse(source)) if isinstance(v,ast.Constant) and isinstance(v.value,bytes)]
    (lab / f'weights{size}.bin').write_bytes(packed)
    orig=compile(source,name,'exec')
    rows[size]={}
    for case,frames in suite.items():
        predicted=bytearray()
        for i,img in enumerate(frames):
            d={'X':img.copy()}
            exec(orig, d)
            p=int(d['p'])
            *_, (_, (vote, _)) = classify(img,size,packed)
            assert p==vote, (size,case,i,p,vote)
            predicted.append(p)
        row={'correct':sum(a==b for a,b in zip(predicted,labels)),
             'sha256':hashlib.sha256(predicted).hexdigest(), 'first20':list(predicted[:20])}
        rows[size][case]=row
        print(size,case,row,flush=True)
(here / 'results.json').write_text(json.dumps({'numpy':np.__version__,'runs':rows},indent=2)+'\n')
