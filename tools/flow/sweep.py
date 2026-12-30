"""Compare *every* constant dwell for the same two-wall policy over 100 actions."""
import argparse
import csv
import hashlib
import math
from pathlib import Path
import time

from reference import act, digest, load, SOURCE


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('module', type=Path, help=SOURCE)
    p.add_argument('out', type=Path)
    args = p.parse_args()
    env = load(args.module)
    assert env.n_act == 100 and env.ndt_act == 250
    with args.out.open('w', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(['dwell', 'switches', 'return', 'final_error', 'field_checkpoints_sha256'])
        start = time.monotonic()
        for dwell in range(1, 101):
            env.reset()
            total = 0.
            fields = hashlib.sha256()
            for step in range(100):
                _, reward, done, _, _ = env.step(act(step, dwell))
                assert done == (step == 99) and math.isfinite(reward)
                total += float(reward)
                fields.update(bytes.fromhex(digest(env.C, env.u, env.v, env.p)))
            writer.writerow([dwell, 99//dwell, total, -float(reward), fields.hexdigest()])
            f.flush()
            print(dwell, 'return', total, 'final error', -float(reward),
                  round(time.monotonic()-start, 1), 's', flush=True)
    env.close()


if __name__ == '__main__':
    main()
