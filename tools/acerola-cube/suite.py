"""Re-run the frozen three-move suite, serially. Use a private scratch path to resume."""
import hashlib
import json
import pathlib
import platform
import subprocess
import sys

import mujoco
import numpy as np

root=pathlib.Path(__file__).resolve().parent
source=pathlib.Path(sys.argv[1]).resolve()
sys.path.insert(0,str(source))
import evaluate as e

assert mujoco.__version__=='4.1.0' and np.__version__=='2.5.5'
assert hashlib.sha256((source/'810b.py').read_bytes()).hexdigest()=='8b42fe27d4f9a27697b5958ab59e29e2573ef418b2e35b7475caec8ac4cce9ea'
cases=['none','late','push1','push2']
jobs={c:e.jobs(source/'810b.py',c,10000,44) for c in cases}
authors=json.loads((source/'results/disturbed.json').read_text())
journal=pathlib.Path(sys.argv[2])
previous=[json.loads(row) for row in journal.read_text().splitlines()] if journal.exists() else []
done={(r['case'],r['seed']) for r in previous}
records=previous[:]
with subprocess.Popen(['node',str(root/'suite.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as node:
    runtime=json.loads(node.stdout.readline())
    with journal.open('a') as f:
        for i in range(44):
            for case in cases:
                job=jobs[case][i]
                seed=job[3]
                if (case,seed) in done:
                    continue
                native=e.run(*job)
                node.stdin.write(json.dumps([seed,case])+'\n')
                node.stdin.flush()
                wasm=json.loads(node.stdout.readline())
                author=authors[case][i]
                assert author['seed']==native['seed']==wasm['seed']==seed
                row=dict(case=case,seed=seed,moves=e.shuffle(seed,3),author=author,native=native,wasm=wasm)
                records.append(row)
                print(json.dumps(row,separators=(',',':')),file=f,flush=True)
    node.stdin.close()
assert len(records)==176
counts={}
for case in cases:
    subset=[r for r in records if r['case']==case]
    assert len(subset)==44
    counts[case]={key:sum(row[key]['ok'] for row in subset) for key in ('author','native','wasm')}
    counts[case]['differentNativeWasm']=[r['seed'] for r in subset if r['native']['ok']!=r['wasm']['ok']]
    counts[case]['differentAuthorWasm']=[r['seed'] for r in subset if r['author']['ok']!=r['wasm']['ok']]
result=dict(mujoco=mujoco.__version__,numpy=np.__version__,python=platform.python_version(),
            host=platform.system()+' '+platform.machine(),**runtime,successesOutOf44=counts,cases=records)
(root/'suite.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(counts))
