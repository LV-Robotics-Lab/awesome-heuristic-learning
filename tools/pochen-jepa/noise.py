"""Emit independent camera noise/lighting test vectors without rendering."""
from argparse import ArgumentParser
from random import Random
import json
import numpy as np

from source import inputs,sha

ap = ArgumentParser(description=__doc__)
ap.add_argument('checkout')
args = ap.parse_args()
trials = inputs(args.checkout)
keys = ['standard-0', 'standard-10', 'perturbed-0', 'perturbed-13', 'dev-0', 'dev-14']
rows = {}
for key in keys:
    row = trials[key][0]
    perturbed = row['regime'] == 'perturbed'
    n = 2 if perturbed else 1
    camera = Random(row['seed'] ^ 0xcab1e)
    ambient, diffuse = ((.42,.62),(.32,.44)) if perturbed else ((.45,.58),(.34,.41))
    rng = np.random.default_rng(row['seed'])
    values = []
    # Fixed gradient exercises low and high clipping along with both RNG ranges.
    image = np.arange(320*240*3, dtype='u1').astype('<i2')
    for _ in range(100):
        light = [camera.uniform(*ambient) for _ in range(3)] + [camera.uniform(*diffuse)]
        noise = rng.integers(-n, n+1, image.shape, dtype=np.int16)
        values.append([light, sha(np.clip(image+noise,0,255).astype('u1').tobytes())])
    rows[key] = [row['task'],values]
print(json.dumps(rows))
