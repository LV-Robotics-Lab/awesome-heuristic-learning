"""Run the pinned tank notebook with the validation channels from 4TU."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
from tanks import channels

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parents[1]/'docs/media/sources/small_ctsubnet.ipynb.txt'
DIGEST = '000081ffd91158ff71d74a1a510e1fb40bfdbe425425202d7c0618f3cdf70a55'


def native(archive):
    original = SOURCE.read_bytes()
    if sha256(original).hexdigest() != DIGEST:
        raise ValueError('Expected xchraf/small_ctsubnet at 747cfe1')
    cells = json.loads(original)['cells']
    values = dict(channels(archive))
    U, Y = (np.asarray(values[k]) for k in ['uVal', 'yVal'])
    ns = {'U': U, 'Y': Y, 'np': np}
    states, slopes = [], []

    def watch(frame, event, ret):
        if frame.f_code.co_filename != SOURCE.name or frame.f_code.co_name != 'F':
            return
        if event == 'return':
            if len(slopes) % 4 == 0:
                states.append(ns['x'].copy())
            slopes.append(ret.copy())
        return watch

    # Leave the notebook's entire model cell intact. Intercept the four
    # function returns only in the independent reference process.
    previous = sys.gettrace()
    try:
        sys.settrace(watch)
        exec(compile(''.join(cells[1]['source']), SOURCE.name, 'exec'), ns)
    finally:
        sys.settrace(previous)
    exec(compile(''.join(cells[3]['source']), SOURCE.name, 'exec'), ns)
    predictions = np.asarray(ns['pred'])
    assert predictions.shape == (974,) and len(slopes) == 4*974
    errors = (Y[50:]-predictions)**2
    rms = np.array([np.sqrt(np.mean(errors[:n])) for n in range(1, 975)])
    assert rms[-1] == ns['rmse']
    out = np.column_stack((states, predictions, np.reshape(slopes, (974, 8)),
                           states[1:]+[ns['x']], rms))
    assert out.shape == (974, 14)
    return np.concatenate((U, Y, ns['P'].ravel(), out.ravel())).astype('<f8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--browser', help='Also compare in Playwright at the supplied site root')
    args = parser.parse_args()
    values = native(args.archive)
    print('NumPy', np.__version__, 'RMSE', values[-1], 'SHA-256', sha256(values.tobytes()).hexdigest(), flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp)/'expected.f64'
        values.tofile(target)
        command = ['node', HERE/'check_tanks.mjs', target]
        if args.browser:
            command.append(args.browser)
        subprocess.run(command, check=True)


if __name__ == '__main__':
    main()
