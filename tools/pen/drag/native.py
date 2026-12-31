"""Re-run the pinned independent implementation on CPU, one thread."""
import csv
import hashlib
from pathlib import Path
from runpy import run_path
import sys

import mujoco
import numpy as np

checks = {
    'baseline/365b.py': '03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',
    'baseline/scene.npz': '04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc',
    'tools/sim.py': 'af056ba0a7eb57327156c1589d7e5534ca7f352d2be6a01a5812a49a8e7f02e0',
}
root = Path(sys.argv[1])
for file, digest in checks.items():
    if hashlib.sha256((root / file).read_bytes()).hexdigest() != digest:
        raise ValueError('Check the upstream version of ' + file)
assert mujoco.__version__ == '3.15.0' and np.__version__ == '2.2.6'
sim = run_path(str(root / 'tools/sim.py'))
play = run_path(str(root / 'baseline/365b.py'))['play']
plant = sim['Plant'](str(root / 'baseline/scene.npz'))
w = csv.writer(sys.stdout, lineterminator='\n')
w.writerow(['factor', 'seed', 'pass', 'turns', 'reason', 'end_tick'])
for tenth in (10, 6, 2, 9, 8, 7, 5, 4, 3):
    plant.friction_mod = tenth / 10
    wins = 0
    for seed in range(845230, 845358):
        t = sim['evaluate_play'](plant, play, seed)
        wins += int(t['passed'])
        w.writerow([f'{plant.friction_mod:.1f}', seed, int(t['passed']),
                    f"{t['turns']:.8f}", t['reason'], t['tick']])
        sys.stdout.flush()
    print('native', tenth / 10, wins, file=sys.stderr)
