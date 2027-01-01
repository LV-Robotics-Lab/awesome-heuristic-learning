"""Find a naturally occurring timing boundary beyond the two comparison sets.

The scan reads no outcomes and advances no physics. It selects the first real
release whose two cycles differ. Recheck the chosen input in both simulators.
"""
from argparse import ArgumentParser
import json
import math
from pathlib import Path
from runpy import run_path
import sys
import time
from noesis_native import cpu, world, phase, predict, VirtualMachine
from pins import verify, version

p = ArgumentParser(description=__doc__)
p.add_argument("checkout", type=Path)
p.add_argument("unitree", type=Path)
p.add_argument("library", type=Path)
p.add_argument("--first", type=int, default=9_000_000)
p.add_argument("--limit", type=int, default=2_000_000)
args = p.parse_args()
verify("unitree", args.unitree)
verify("noesis", args.checkout)
vm = VirtualMachine(args.checkout, args.library.resolve(), False)
play = run_path(str(args.unitree / "365b.py"))["play"]
ev = cpu(args.unitree)
m, d, fr = world(args.unitree, False)
start = time.monotonic()
try:
    for seed in range(args.first, args.first + args.limit):
        eye = ev.drop(m, d, seed)
        rough = -15.278875 * math.atan2(eye[4], eye[3]) - 139.94*eye[2] + 18.299
        if abs(rough - round(rough)) < 1.e-4:
            audit, _ = predict(play, vm, eye)
            if audit["changed"]:
                print(json.dumps(dict(version=version(), begin=args.first, seed=seed, eye=eye, plan=audit),
                                 indent=2))
                break
        if (seed - args.first + 1) % 100_000 == 0:
            print(seed, f"{time.monotonic()-start:.1f}s", file=sys.stderr, flush=True)
    else:
        raise SystemExit('No difference found in this range')
finally:
    vm.close()
