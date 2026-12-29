"""Run one pinned Learning Beyond Gradients experiment and report its score.

Execute from a trusted checkout only. All outputs go into a temporary directory.
The policy and evaluator are upstream code, including their environment setup.
"""
import argparse
import ast
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

REVISION = '7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15'
TRIALS = json.loads(Path(__file__).with_suffix('.json').read_text())
SINGLE_THREAD = '''
import cv2, envpool.registration as registry, functools, sys, runpy
cv2.setNumThreads(1)
registry.make_gym = functools.partial(registry.make_gym, num_threads=1)
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")
'''


def summarize(name, log):
    if name == 'montezuma':
        rec = json.loads(log)
        return {'points': rec['score'], 'steps': rec['env_steps'], 'macros': rec['macro_count']}
    if name == 'halfcheetah':
        return json.loads(log)['returns']
    if name.startswith('d'):
        return ast.literal_eval(re.search(r'reward (\[[^]]+\])', log)[1])
    rows = re.findall(r'^episode=\d+ score=([-.\d]+)(?: steps=(\d+))?', log, re.M)
    if not rows:
        raise ValueError('No episode reports found.')
    return [{'points': float(s), **({'steps': int(n)} if n else {})} for s,n in rows]


def run(source, name):
    with tempfile.TemporaryDirectory(prefix='lbg-') as tmp:
        command = [sys.executable]
        if name.startswith('d'):
            command += ['-c', SINGLE_THREAD]
        for item in TRIALS[name]:
            if item.startswith('/tmp/'):
                item = str(Path(tmp) / Path(item).name)
            elif item.endswith(('.py','.xml')):
                item = str(source / item)
            command.append(item)
        env = dict(os.environ, OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1', MKL_NUM_THREADS='1',
                   VECLIB_MAXIMUM_THREADS='1')
        result = subprocess.run(command, env=env, cwd=tmp, stdout=subprocess.PIPE,
                                check=True, text=True)
        return summarize(name, result.stdout)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('experiment', nargs='+', choices=list(TRIALS)+['all'])
    args = parser.parse_args()
    root = args.checkout.resolve()
    if subprocess.check_output(['git','-C',root,'rev-parse','HEAD'],text=True).strip() != REVISION:
        parser.error('Use checkout '+REVISION)
    for k in TRIALS if args.experiment == ['all'] else args.experiment:
        if k == 'all':
            parser.error('Use all by itself.')
        print(json.dumps({k: run(root,k)}), flush=True)
