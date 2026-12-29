"""Check the original and adjusted 365-byte programs on the original 17.6 mm model.

Run python tools/pen/grips.py PATH_TO_UNITREE > /tmp/grips.csv in the
NumPy / MuJoCo environment described in README.md. For repeated comparisons
--logs DIR may be used to reuse unmodified stdout from each native run.
"""
from argparse import ArgumentParser
import csv
import json
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import sys
from runpy import run_path
from tempfile import TemporaryDirectory

import mujoco
import numpy as np

from prepare import PROGRAM, ADJUSTED, WIDE_MODEL, SCENE

HERE = Path(__file__).resolve().parent
EVAL = '9130a1f182bdc7e12cc4635c536236ebbe925ad14209e1d6a874ff2af6d86205'
SEEDS = range(845230,845358)
POLICIES = {'wide':'365b.py','adjusted':'365b-thick.py'}


def inputs(root):
    for name, digest in [('365b.py', PROGRAM), ('365b-thick.py', ADJUSTED),
                         ('scene.npz', SCENE), ('eval.py', EVAL)]:
        if sha256((root/name).read_bytes()).hexdigest() != digest:
            raise ValueError(f'Unexpected source {name}')
    with np.load(root/'scene.npz') as data:
        buf = data['mjb_thick'].tobytes()
        assert sha256(buf).hexdigest() == WIDE_MODEL
    model = mujoco.MjModel.from_binary_path('hand.mjb', {'hand.mjb':buf})
    state = mujoco.MjData(model)
    drop = run_path(str(root/'eval.py'))['drop']
    eyes = [list(map(float,drop(model,state,seed))) for seed in SEEDS]
    traces = {'eyes': eyes}
    for key, filename in POLICIES.items():
        play = run_path(str(root/filename))['play']
        digest = sha256()
        for e in eyes:
            intro, loop = play(e)
            assert not intro and np.shape(loop)==(48,22)
            integers = np.rint(np.asarray(loop)/.014)
            assert np.array_equal(integers*.014,loop)
            digest.update((integers+127).astype('u1').tobytes())
        traces[key] = digest.hexdigest()
    return traces


def native(root, filename, logs):
    log = logs/Path(filename).with_suffix('.log') if logs else None
    if log and log.exists():
        text = log.read_text()
    else:
        text = subprocess.check_output(
            [sys.executable,'-I',str(root/'eval.py'),'--seed',str(SEEDS.start),
             '--trials',str(len(SEEDS)),'--thick',str(root/filename)],text=True)
        if log:
            log.parent.mkdir(parents=True,exist_ok=True)
            log.write_text(text)
    rows = re.findall(r'^(\d+) +([\d.]+) effective turns +(PASS|FAIL)$',text,re.M)
    assert [int(k) for k,_,_ in rows] == list(SEEDS)
    return {int(k):(score,int(outcome=='PASS')) for k,score,outcome in rows}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--logs',type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    records = inputs(root)
    native_scores = {key:native(root,filename,args.logs) for key,filename in POLICIES.items()}
    with TemporaryDirectory() as temp:
        trace_file = Path(temp)/'traces.json'
        trace_file.write_text(json.dumps(records))
        wasm = json.loads(subprocess.check_output(
            ['node',str(HERE/'grips.mjs'),str(root),str(trace_file)],text=True))
    out = csv.writer(sys.stdout,lineterminator='\n')
    out.writerow(['grip','seed','tick','seconds','turns','pass','native_turns','native_pass'])
    with (HERE/'selection.csv').open() as f:
        phases = {int(row['seed']):int(row['observed_tick']) for row in csv.DictReader(f)}
    for key, rows in wasm.items():
        assert [row[0] for row in rows] == list(SEEDS)
        passed = agreed = identical = 0
        for seed,tick,seconds,turns,ok in rows:
            assert tick == phases[seed]
            nturns,nok = native_scores[key][seed]
            passed += ok
            agreed += ok == nok
            identical += turns == nturns
            out.writerow([key,seed,tick,seconds,turns,ok,nturns,nok])
        print(key,passed,'passes,',agreed,'pass flags and',identical,
              'rounded turn counts agree with native',file=sys.stderr)


if __name__ == '__main__':
    main()
