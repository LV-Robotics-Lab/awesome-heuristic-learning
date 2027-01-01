"""Run on the host with OpenCV 4.11, matching the gallery's library version."""
from pathlib import Path
import json
import sys

import cv2
import numpy as np

from paired import compare

cv2.setNumThreads(1)
assert cv2.__version__ == '4.11.0'
root = Path(sys.argv[1])
runs = []
for folder in sorted(root.glob('*/inputs.json')):
    host = json.loads(compare(folder.read_text(), lambda key: (folder.parent / (key + '.z')).read_bytes()))
    client = json.loads((folder.parent / 'browser.json').read_text())
    qs, qb = [q for q in host['waypoints'] if q], [q for q in client['waypoints'] if q]
    identical = host['plans'] == client['plans']
    diff = float(np.max(np.abs(np.asarray(qs) - np.asarray(qb)))) if identical else None
    runs.append(dict(seed=host['seed'], same=identical, paths=9*len(qs), max_rad=diff))
    print(host['seed'], identical, len(qs), diff, flush=True)
(root / 'aligned.json').write_text(json.dumps(dict(cv=cv2.__version__, numpy=np.__version__, runs=runs), indent=2) + '\n')
