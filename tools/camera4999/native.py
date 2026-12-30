"""Measure unmodified native hit rates. One process, no example data inputs."""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys
import time

import mujoco
import numpy as np

from inputs import check, PIN


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("results", type=Path)
    cli.add_argument("--tasks", nargs='+', default=['letters_push', 'earbuds', 'cube', 'markers', 'letters'])
    cli.add_argument("--start", type=int, default=500)
    cli.add_argument("--stop", type=int, default=1000)
    cli.add_argument("--limit", type=int, help='Maximum number of new rows')
    cli.add_argument("--stop-after-failure", action="store_true",
                     help="Stop after recording the next failed episode for paired diagnosis")
    args = cli.parse_args()
    root = args.source.resolve()
    check(root)
    sys.path.insert(0, str(root))
    import policy
    from arena.episode import Episode
    assert 500 <= args.start < args.stop <= 1000
    out = args.results
    out.mkdir(exist_ok=True, parents=True)
    meta = dict(commit=PIN, python=sys.version.split()[0], numpy=np.__version__, mujoco=mujoco.__version__)
    file = out/'native-versions.json'
    if file.is_file():
        assert json.loads(file.read_bytes()) == meta
    else:
        file.write_text(json.dumps(meta,indent=2)+'\n')
    log = out/'native.jsonl'
    done = {}
    if log.is_file():
        for line in log.read_text().splitlines():
            r = json.loads(line)
            key = r['task'], r['seed']
            assert key not in done
            done[key] = r
    start = time.monotonic()
    count = 0
    with log.open('a') as stream:
        for seed in range(args.start,args.stop):
            for task in args.tasks:
                if (task,seed) in done:
                    continue
                e = Episode(task,'test',seed)
                result = e.run(policy.play).as_dict()
                result['seconds'] = round(result['seconds'], 3)
                done[task,seed] = result
                print(json.dumps(result,separators=(',',':')),file=stream,flush=True)
                count += 1
                if count%20==0 or not result['success']:
                    print(count,len(done),round(time.monotonic()-start,2),result,flush=True)
                if (args.limit and count>=args.limit) or (args.stop_after_failure and not result["success"]):
                    return
    print('Total rows in file', len(done),Counter((t,r['success']) for (t,_),r in done.items()))


if __name__ == '__main__':
    main()
