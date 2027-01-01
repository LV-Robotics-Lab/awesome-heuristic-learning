"""Independently reproduce every negative tree and each positive witness with Gymnasium."""
import argparse
import gzip
import hashlib
import json
import sys
import tempfile
from collections import Counter
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('repro', type=Path, help="Pinned selected/menu/repro directory")
parser.add_argument('source', type=Path, help="Folder with base.py and lunar_lander.py")
parser.add_argument('trees', type=Path, help="JSONL file with complete failure trees")
parser.add_argument('witnesses', type=Path, help="JSON of per-seed search rows")
parser.add_argument('output', type=Path)
args = parser.parse_args()
sys.path.insert(0, str(args.repro.resolve()))
import check_menu
import replay

versions = dict(gymnasium=replay.gym.__version__, numpy=replay.np.__version__,
                Box2D=replay.Box2D.__version__)
assert tuple(versions.values()) == ("1.3.0", "1.26.4", "2.3.10")
rows = json.loads(args.witnesses.read_text())
if "verified" in rows:
    # The published compact summary omits open starts, which have no proof.
    rows = {k: (dict(seed=int(k), status="rescued", found=v) if 'prefix' in v
                else dict(seed=int(k), status="exhausted", leaves=v['leaves']))
            for k, v in rows["verified"].items()}
raw = args.trees.read_bytes()
if args.trees.suffix == ".gz":
    raw = gzip.decompress(raw)
verified = {}
summary = Counter()
with tempfile.TemporaryDirectory() as tmp:
    policies = replay.setup(Path(tmp), args.source)
    env = replay.gym.make("LunarLander-v3")
    try:
        for seed, r in rows.items():
            if r['status'] != 'rescued':
                continue
            assert seed == str(r['seed']) and seed not in verified
            f = r["found"]
            result = replay.run(env, policies, int(seed), "menu", f["prefix"], [])
            assert result[4] == 1 and result[10] == f['prefix']
            assert result[3] == f['ticks'] and abs(result[2] - f['score']) < 1e-8
            verified[seed] = dict(prefix=f['prefix'], ticks=result[3], score=result[2])
            summary['rescued'] += 1
        print("Witnesses", summary['rescued'], flush=True)
        for line in raw.splitlines():
            row = json.loads(line, object_pairs_hook=check_menu.unique)
            check_menu.structural(row)
            seed = str(row["seed"])
            assert seed not in verified
            assert rows[seed]['status'] == 'exhausted'
            assert rows[seed]['leaves'] == len(row['terminals'])
            check_menu.live(env, policies, row)
            summary['failed'] += 1
            summary['leaves'] += len(row['terminals'])
            verified[seed] = dict(leaves=len(row["terminals"]), nodes=len(row["branches"]),
                                  best=max(x[2] for x in row["terminals"].values()))
            if summary['failed'] % 10 == 0:
                print(dict(summary), seed, flush=True)
    finally:
        env.close()

assert set(verified) == {k for k,v in rows.items() if v['status'] != 'open'}
print(dict(summary), flush=True)
out = dict(versions=versions, summary=dict(summary), trees_sha256=hashlib.sha256(raw).hexdigest(),
           verified=verified)
args.output.write_text(json.dumps(out, sort_keys=True, indent=2, allow_nan=False)+"\n")
