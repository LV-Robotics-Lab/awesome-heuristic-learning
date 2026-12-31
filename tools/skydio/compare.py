"""Verify all 3,600 decisions and physics updates against native MuJoCo."""
import argparse
import json
from pathlib import Path

import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument('native', type=Path)
parser.add_argument('browser', type=Path)
parser.add_argument('out', type=Path)
args = parser.parse_args()
report = {k: json.loads((getattr(args, k) / (k+'.json')).read_text()) for k in ['native', 'browser']}
report['differences'] = {}
for height in ['10', '30', '100']:
    native, chrome = [np.fromfile(folder / f'flight-{height}.f64', dtype='<f8').reshape(1200,37)
                      for folder in [args.native, args.browser]]
    delta = np.abs(native-chrome)
    names = {'time':(0,1), 'position_in':(1,8), 'velocity_in':(8,14), 'request':(14,18),
             'force':(18,22), 'position_out':(22,29), 'velocity_out':(29,35),
             'rotations':(35,36), 'contacts':(36,37)}
    worst = {key: float(delta[:,a:b].max()) for key,(a,b) in names.items()}
    print(height, sum(np.any(delta[:,14:18],axis=1)), max(worst.values()))
    np.testing.assert_allclose(native, chrome, atol=1.e-9, rtol=0)
    np.testing.assert_array_equal(chrome[:,36], 0.)
    report['differences'][height] = dict(max_abs=worst, identical_command_frames=int(np.all(delta[:,14:18]==0,axis=1).sum()))
args.out.write_text(json.dumps(report,indent=2)+'\n')
