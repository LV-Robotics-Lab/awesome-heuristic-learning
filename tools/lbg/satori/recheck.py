"""Compare two traversals and replay sampled leaves from reset with the original API."""
from pathlib import Path
import argparse
import json
import sys
import tempfile

p = argparse.ArgumentParser()
p.add_argument('repro', type=Path)
p.add_argument('source', type=Path)
p.add_argument('native', type=Path)
p.add_argument('wasm', type=Path)
args = p.parse_args()
sys.path.insert(0, str(args.repro.resolve()))
import replay

native = json.loads(args.native.read_text())
wasm = json.loads(args.wasm.read_text())
assert native['complete'] and wasm['status'] == 'exhausted'
assert all(native[k] == wasm[k] for k in ('seed','nodes','leaves','steps','tree_sha256'))
assert native['landed'] == native['timeouts'] == 0 and wasm['found'] is None
assert max(map(int,native['depths'])) == wasm['maxDepth']
indices = [1] + list(range(16384, native['leaves']+1, 16384))
assert [r[0] for r in native['samples']] == indices
assert sum(native['durations'].values()) == sum(native['depths'].values()) == native['leaves']
assert sum(native['actions'].values()) == native['nodes']
assert sum((bin(int(k)).count('1') - 1) * v for k,v in native['actions'].items()) == native['leaves']-1
err = 0
with tempfile.TemporaryDirectory() as tmp:
    policies = replay.setup(Path(tmp), args.source.resolve())
    env = replay.gym.make('LunarLander-v3')
    try:
        for i, code, ticks, score, landed in native['samples']:
            pending = []
            res = replay.run(env, policies, native['seed'], 'menu', code, pending)
            assert res[10] == code and not pending and res[4] == landed == 0 and res[3] == ticks, i
            assert res[6] and not res[7]
            err = max(err, abs(res[2]-score))
            assert err < 1e-8, (i, err)
    finally:
        env.close()
print(native['tree_sha256'],len(indices),'fresh resets, maximum score difference',err)
