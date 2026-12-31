"""Run the frozen offline workbench. Never navigates to an external site."""
from pathlib import Path
import hashlib
import json
import sys
from playwright.sync_api import sync_playwright

folder = Path(sys.argv[1]).resolve()
dest = Path(sys.argv[2]).resolve()
e = folder/'evidence'
def load(file):
    return json.loads(file.read_text('utf8'))

manifest = load(e/'frozen.json')
for name, key in manifest['environment'].items():
    assert hashlib.sha256((folder/name).read_bytes()).hexdigest() == key
sys.path.insert(0, str(folder))
from browser import trial
from experiment import digest, environment
assert environment() == manifest['environment']
blocks = dict(frozen='policy.py', baseline='02/policy.py', before_compaction='03/policy.py')
plan = load(e/'holdout/plan.json')
assert len(plan)==len(set(s['seed'] for s in plan))==96
assert not set(s['seed'] for s in plan)&set(s['seed'] for s in manifest['dev'])
dest.mkdir(exist_ok=True,parents=True)

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--renderer-process-limit=1','--num-raster-threads=1','--disable-gpu'])
    print('Browser', b.version)
    for stage in sys.argv[3:] or blocks.keys():
        ref = e/'holdout'/stage
        text = (e/blocks[stage]).read_text('utf8')
        assert digest(text)==load(ref/'score.json')['policy_sha256']
        assert b.version == load(ref/'score.json')['chromium']
        out = dest/(stage+'.jsonl')
        ready = [json.loads(row) for row in out.read_text().splitlines()] if out.exists() else []
        assert [r['spec'] for r in ready]==plan[:len(ready)]
        with out.open('a',encoding='utf-8') as f:
            for n, spec in enumerate(plan[len(ready):],len(ready)):
                result, trace = trial(b, text, spec)
                result['moves'] = [[t['op'], *t['args']] for t in trace]
                f.write(json.dumps(result, ensure_ascii=False)+'\n')
                f.flush()
                if n%16==15 or result['error'] and stage!='baseline':
                    print(stage, n+1, spec['kind'], str(result['error'])[:80], flush=True)
    b.close()
