"""Run the 82,355-byte controller with the new evaluator, on common release conditions."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

# Import both source locks. Only the earlier controller goes into the newer evaluator.
HERE = Path(__file__).resolve().parent
from portable import check_sources
sys.path.insert(0, str(HERE.parent))
del sys.modules['portable']
from native import load_module, mujoco, np


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('original', type=Path)
    p.add_argument('current', type=Path)
    p.add_argument('out', type=Path)
    a = p.parse_args()
    original, current = a.original.resolve(), a.current.resolve()
    check_sources(current)
    sys.path.insert(0, str(current))
    from cbwbt import evaluate, motion, plant
    assert mujoco.__version__ == '3.11.0'
    assert evaluate.source_bytes(original/'controllers/x2') == 82355
    key = lambda r: (r['clip'], r['condition'], r['seed'])
    data = {key(r):r for r in csv.DictReader((HERE/'results.csv').open())}
    rows = []
    with TemporaryDirectory() as tmp:
        ctrl = load_module(original, Path(tmp), False).Controller(plant.build())
        nominal = plant.build()
        for old in csv.DictReader((HERE.parent/'results.csv').open()):
            clip, mode, seed = key(old)
            path = current/'examples'/(clip+'.npz')
            result, log = evaluate.episode(ctrl, nominal, motion.load(path), path, int(seed), mode, 50, False, trace=True)
            digest = hashlib.sha256(np.column_stack(tuple(map(np.asarray, zip(*log)))).astype('<f8').tobytes()).hexdigest()
            new = data[key(old)]
            assert int(old['lag_ms']) == result['lag_ms'] == int(new['lag_ms'])
            row = dict(clip=clip,condition=mode,seed=seed,delay_ms=result['lag_ms'],
                       old_done=int(result['done']), new_done=new['native_done'],
                       old_failure=result['fail'] or '', new_failure=new['native_fail'],
                       old_steps=result['steps'], new_steps=new['native_steps'],
                       old_return=result['normalized_return'],new_return=new['native_return'],
                       old_body_mm=result['errors']['body_position_m']*1000, new_body_mm=new['native_body_mm'],
                       identical_old_trajectory=int(digest==old['native_sha256']),old_on_new_sha256=digest)
            rows.append(row)
            print(clip,mode,seed,row['identical_old_trajectory'],flush=True)
    assert len(rows) == 30
    with a.out.open('w',newline='') as out:
        w=csv.DictWriter(out,fieldnames=rows[0],lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


if __name__ == '__main__':
    main()
