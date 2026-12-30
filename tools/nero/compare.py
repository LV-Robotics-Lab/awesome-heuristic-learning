"""Compare the eight published scene types with independent local rollouts."""
import argparse
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from pack import POLICY, REV, SCENES, sha


def read(path):
    return json.loads(path.read_bytes())


def probe(root):
    from sim.cases import layout
    from sim.depth_port import DepthWorld
    with TemporaryDirectory() as tmp:
        world = DepthWorld(layout('impact'), Path(tmp), seed=12, log=False)
        try:
            world.tick(world.d.ctrl.copy(), 700)
            z = world.sense()[0]
            # Reverse the scorer's label permutation and sensor noise for a
            # like-for-like test of both depth buffers BEFORE adding noise.
            rng = np.random.default_rng(12)
            perm = np.r_[0, 1 + rng.permutation(4)]
            native = z - rng.normal(0, .0003, z.shape)
            depth = np.fromfile(root/'impact.bin', '<f4').reshape(z.shape)
            ids = np.fromfile(root/'impact-labels.bin', np.uint8).reshape(z.shape)
            truth = world.truth
            error = abs(depth-native)*1000
            data = dict(pixels=z.size, object_pixels=int(np.count_nonzero(truth)),
                        wrong_ids=int(np.count_nonzero(truth != perm[ids])),
                        object_max_mm=round(float(error[truth > 0].max()), 6),
                        over_0_3_mm=int((error > .3).sum()),
                        median_mm=round(float(np.median(error)), 7))
            print('Wrist sensor at 0.7 s', data)
            return data
        finally:
            world.close(save=False)


def run(args):
    sys.path.insert(0, str(args.source.resolve()))
    reference = read(args.source/'sim/reference.json')
    assert sha((args.source/'sim/policy.py').read_bytes()) == POLICY == reference['source_sha256']
    result = dict(revision=REV, policy_sha256=POLICY,
                  author_live_archive=reference['states_sha256'],
                  depth=probe(args.folder), scenes={})
    keys = ('seconds','first','carried','inside','closures','replans','two_pad_samples','all_samples')
    def stats(s):
        return {k: round(s[k], 4) for k in keys}
    for key, seed in SCENES:
        path = args.folder/key
        if key == 'live' and not path.is_dir():
            path = args.folder/'native'
        native = read(path/'score.json')
        assert native['source_sha256'] == POLICY and native['seed'] == seed
        assert native['scenario'] == key and native['mujoco'] == '4.2.0'
        assert native['perception'] == 'wrist_depth_only'
        for name in ['states.npz', 'run.json']:
            assert sha((path/name).read_bytes()) == native['record_sha256'][name]
        audit = read(path/'independent.json')
        assert not audit['welds'] and not audit['mocap'] and audit['controller'] == POLICY
        assert audit['steps'] == round(1000*native['seconds'])
        replay_max = max(audit['max_abs_error'].values())
        web = read(args.folder/'ui'/(key+'.json'))
        assert web['total'] == native['total']
        browser = {o['name']: o for o in web['objects']}
        assert browser.keys() == native['objects'].keys()
        differences = []
        for name, n in native['objects'].items():
            b = browser[name]
            for field in ['inside','first','delivered']:
                if n[field] != b[field]:
                    differences.append([name,field,n[field],b[field]])
        order = [a['name'] for a in native['attempts']] == [a['name'] for a in web['attempts']]
        row = dict(seed=seed, total=native['total'], noise_m=native['noise_m'],
                   native=stats(native), browser=stats(web),
                   native_replay_max_abs_error=replay_max,
                   same_closure_order=order, object_verdict_differences=differences,
                   native_states_sha256=native['record_sha256']['states.npz'])
        if differences:
            detail = {}
            for name in sorted({v[0] for v in differences}):
                detail[name] = {
                    'native': native['objects'][name],
                    'browser': browser[name],
                    'native_attempts': [a for a in native['attempts'] if a['name'] == name],
                    'browser_attempts': [a for a in web['attempts'] if a['name'] == name],
                }
            row['differences'] = detail
        result['scenes'][key] = row
        print(key, native['first'], web['first'], order, differences, replay_max)
    print('Native live run matches the author archive',
          result['scenes']['live']['native_states_sha256']==reference['states_sha256'])
    for domain in ('native','browser'):
        print(domain, {k: round(sum(row[domain][k] for row in result['scenes'].values()),4)
                       for k in keys})
    if args.output:
        args.output.write_text(json.dumps(result, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--output', type=Path)
    run(parser.parse_args())
