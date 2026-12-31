
"""Run the two pristine, pinned programs independently from the browser adapter."""
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import platform
import re
import sys
from urllib.request import urlopen

import numpy as np
import PIL
from PIL import Image

HERE = Path(__file__).resolve().parent
manifest = (HERE.parents[1]/'docs/lab/table-grid/manifest.js').read_text()
repo, sha = re.search(r'repo="([^"]+)",sha="([a-f0-9]+)"', manifest).groups()
assets = json.loads(re.search(r'assets=(\{.*?\});', manifest, re.S)[1])
crops = json.loads(re.search(r'crops=(\{.*?\});', manifest, re.S)[1])
answers = json.loads((HERE/'expected.json').read_text())
if set(crops) != set(answers):
    raise ValueError('Missing annotation digests')
def read(name, digest):
    cache = os.environ.get('GRID_CACHE')
    if cache:
        data = (Path(cache) / name).read_bytes()
    else:
        url = f'https://raw.githubusercontent.com/{repo}/{sha}/{name}'
        try:
            with urlopen(url, timeout=30) as remote:
                data = remote.read(4_194_305)
        except OSError:
            with urlopen(f'https://cdn.jsdelivr.net/gh/{repo}@{sha}/{name}', timeout=30) as remote:
                data = remote.read(4_194_305)
    if sha256(data).hexdigest() != digest:
        raise ValueError('Unexpected source or input '+name)
    return data

def canonical(triple):
    r, c, spans = triple
    return [r, c, sorted(spans)]

def run():
    predictors = {}
    for model in ['hl16k','hl1k']:
        path = 'table_extract_hl/'+model+'.py'
        source = read(path, assets[path])
        ns = {'__name__': model}
        exec(compile(source, path, 'exec'), ns)
        predictors[model] = ns['predict']
    results = []
    for name in ['observations','ferry', *crops]:
        if name in crops:
            folder = 'demo/cases/'+name+'/'
            payload = read(folder+'input.png', crops[name])
            details = json.loads(read(folder+'predictions.json', answers[name]))
        else:
            path = 'examples/'+name+'.png'
            payload = read(path, assets[path])
            details = None
        with Image.open(BytesIO(payload),formats=('PNG',)) as img:
            gray = np.asarray(img.convert('L'))
        pixel_sha = sha256(gray).hexdigest()
        if details and pixel_sha != details['pixels']:
            raise ValueError('Wrong decoded input for '+name)
        for model, predict in predictors.items():
            k, y, x, spans = predict(gray.copy())
            geometry = [int(k), list(map(int,y)), list(map(int,x)), [list(map(int,s)) for s in spans]]
            summary = canonical([len(y)-1, len(x)-1, geometry[3]])
            metrics = {}
            if details:
                released = details['models'][model]
                exact = summary == canonical(details['truth'])
                if summary != canonical(released['structure']) or exact != bool(released['exact']):
                    raise ValueError('Predicted grid differs from the release for '+model+' on '+name)
                metrics = {'matchesRelease': True, 'matchesAnnotation': exact}
            results.append({'name':name, 'model':model, 'pixelSha256':pixel_sha,
                            'geometry':geometry, **metrics})
    json.dump({'sha':sha,'native':{'python':platform.python_version(),
              'numpy':np.__version__, 'pillow':PIL.__version__}, 'rows':results}, sys.stdout)

if __name__=='__main__':
    run()
