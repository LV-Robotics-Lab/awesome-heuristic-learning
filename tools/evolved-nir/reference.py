"""Run the author's unmodified Python predict() on the released JS export."""
from hashlib import sha256
from pathlib import Path
import json
import sys
import numpy as np
import scipy

from prepare import HASHES, DEST

def read(path, name):
    data = path.read_bytes()
    if sha256(data).hexdigest() != HASHES[name]:
        raise ValueError(name)
    return data


def restore(x, raw):
    """Read the little-endian, row-major arrays from the original manifest."""
    if isinstance(x,list):
        return [restore(v, raw) for v in x]
    if not isinstance(x,dict):
        return x
    if 'shape' not in x:
        return {key:restore(v, raw) for key,v in x.items()}
    def at(offset):
        return np.frombuffer(raw, dtype='<f4', count=np.prod(x['shape']),
                             offset=x[offset]).reshape(x['shape'])
    high = at('offset')
    if 'residual_offset' not in x:
        return high
    return high.astype(np.float64) + at('residual_offset')


def main():
    src = read(DEST/'best_candidate.py.txt','model/best_candidate.py')
    raw = read(DEST/'nir_v2_weights.bin','app/public/data/nir_v2_weights.bin')
    predictor = {'__name__':'best_candidate'}
    exec(compile(src, 'best_candidate.py', 'exec'), predictor)
    host = json.loads((DEST/'bundle.json').read_bytes())
    traces = json.load(sys.stdin)
    runs = {}
    for key, modes in traces.items():
        state = restore(host['weights_manifest']['models'][key],raw)
        # Run each spectrum alone, consistent with the single-spectrum JS.
        results = {}
        for mode, batch in modes.items():
            rows=[]
            for item in batch:
                x=np.asarray([item],dtype=np.float64)
                pred=predictor['predict'](x,state)[0]
                fixed=predictor['despike'](x,state)
                rough=predictor['roughness'](fixed)[0]
                z=predictor['rows'](fixed)
                slip=predictor['slip'](z,state['c'],state['Q'])[0]
                level=int(np.searchsorted(state['rough'],rough))
                route=f'noisy_{level}' if level else 'slipped' if abs(slip)>state['slip'] else 'clean'
                rows.append([float(pred),route,float(rough),float(slip)])
            results[mode]=rows
        runs[key]={'results': results, 'bands': predictor['explain_bands'](state)}
    print(json.dumps({'numpy':np.__version__,'scipy':scipy.__version__,
                      'python':sys.version.split()[0],'runs':runs},allow_nan=False))

if __name__ == '__main__':
    main()
