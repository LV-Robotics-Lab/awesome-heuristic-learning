"""Repeat the selected browser trials with the two upstream evaluation paths."""
import argparse
import json
import os
import sys
import platform
from pathlib import Path
from prepare import verify

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source',type=Path)
args=parser.parse_args()
root=args.source.resolve()
fault,programs=verify(root)
os.chdir(root)
import bench
import five

results=[]
checks=json.loads(Path(__file__).with_name('checks.json').read_text())
for r in checks['trials']:
    ref=r['reference']
    if r['task']=='fault':
        seed,session,kind,val,push,sign,sha=fault[r['layout']-1]
        text=bench.base if r['revision']=='base' else programs[sha]
        actual=bench.episode(text,seed,(kind,val),push=push,sign=sign)[0]
    else:
        actual=five.run(({'pods':'airpods_insert','marker':'marker_insert','disturb':'jepa_perturb',
                         'cube':'rubiks_turn','jepa':'jepa_arrange'}[r['task']],r['seed']))
        del actual['task']
    assert ref['passed']==actual['passed'],(actual,ref)
    assert actual['seconds']==r['result']['seconds'],(actual,r['result'])
    results.append(dict(task=r['task'],revision=r['revision'],layout=r['layout'],result=actual))
    print(r['task'],r['revision'],r['seed'],actual['passed'],actual['seconds'],file=sys.stderr)
print(json.dumps(dict(commit=checks['commit'],python=platform.python_version(),mujoco=bench.mj.__version__,
                      numpy=bench.np.__version__,trials=results),indent=2))
