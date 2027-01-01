"""Repeat the no-action, 128 gray and stale-head controls in test_benchmark.py."""
from argparse import ArgumentParser
import json
from pathlib import Path
from unittest.mock import patch

from source import ORDER, environment, inputs


def check(args):
    rows = inputs(args.checkout)
    scene, bridge = environment(args.checkout)
    policy = bridge.make_policy(args.library)
    results = {}
    for task in ORDER:
        key = next(k for k,(r,_) in rows.items() if k.startswith('dev-') and r['task']==task)
        row = rows[key][0]
        results[key] = result = dict(task=task)
        result['still'] = scene.Scene(row).score()
        calls = []

        def gray(world, cam=0):
            calls.append(cam)
            return scene.np.full((240,320,3), 128, scene.np.uint8)

        with patch.object(scene.Scene,'see',gray):
            result['gray'] = dict(**scene.run(row,policy), requests=len(calls))
        if task=='jepa_perturbation':
            calls.clear()
            live = scene.Scene.see
            first = None

            def stale(world, cam=0):
                nonlocal first
                calls.append(cam)
                if cam:
                    return live(world,cam)
                if first is None:
                    first = live(world,0)
                return first

            with patch.object(scene.Scene,'see',stale):
                result['stale'] = dict(**scene.run(row,policy), requests=len(calls))
        assert all(not v['success'] for k,v in result.items() if k!='task')
    return results


if __name__=='__main__':
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('checkout',type=Path)
    ap.add_argument('library',type=Path)
    print(json.dumps(check(ap.parse_args()),indent=2))
