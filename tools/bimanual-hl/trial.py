"""Read-only Trial 14 verifier and native/browser input checks.

This runs only the frozen policy over recorded observations. It never uses
a live adapter, the Rust harness, a socket, or an actuation endpoint.
"""
from collections import Counter
from pathlib import Path
import argparse
import hashlib
import json
import os
import sys
from PIL import Image

from settings import HERE


def sha(b):
    return hashlib.sha256(b).hexdigest()


def write(path, value):
    path.write_text(json.dumps(value, indent=2, allow_nan=False)+'\n')


def main(src, out, native_only=False):
    sys.path.insert(0, str(src))
    from hl.scripts import verify_provenance as vp
    import cv2
    cv2.setNumThreads(1)
    folder = src/'data/provenance_samples/trial_14'
    policy = src/'releases/release_r12'
    run = vp.verify_trial_provenance(folder, policy_dir=policy)
    result = {**run.to_dict(), 'trial_dir': str(folder.relative_to(src))}
    print(result)
    assert result['passed'] and result['steps_replayed']==result['exact_matches']==65
    assert result['rust_log_entries']==1253
    write(out/'provenance.json', result)
    if native_only:
        return
    log = folder/'policy_trace.jsonl'
    lines = [json.loads(s) for s in log.read_text().splitlines()]
    photos = {}
    for line in lines:
        for camera in line['obs']['cameras']:
            name = camera['sha256']
            if name and name not in photos:
                image, = (folder/'world/frames').glob(name+'.*')
                assert sha(image.read_bytes())==name
                with Image.open(image) as raw:
                    photos[name]=sha(raw.convert('RGB').tobytes())
    assert len(photos)==10
    summary=dict(steps=len(lines), input_photos=len(photos),
                 frames_in_folder=len(list((folder/'world/frames').glob('*.jpeg'))),
                 trace_sha256=sha(log.read_bytes()),
                 calls=sum(len(s['harness_call_ids']) for s in lines),
                 kinds=dict(Counter(s['action']['kind'] for s in lines)))
    assert summary['calls']==156 and summary['frames_in_folder']==250
    native=result
    baseline=None
    variants=('', '-413', '-turbo', '-413-turbo')
    for filename in (tag+mode for mode in variants for tag in ('recorded','ledger')):
        if filename.startswith('recorded'):
            baseline=None
        test=json.loads((out/(filename+'.json')).read_text())
        assert test['rect']==('-413' in filename) and test.get('turbo',False)==('-turbo' in filename)
        r=test['result']
        n=r['steps_replayed']
        assert r['policy_sha256']==native['policy_sha256'] and r['calibration_sha256']==native['calibration_sha256']
        assert n==len(test['rows'])==len(lines)==r['detail']['checked']
        assert r['rust_log_entries']==(0 if filename.startswith('recorded') else native['rust_log_entries'])
        assert r['detail']['images'].keys()==photos.keys()
        images=sum(x==photos[k] for k,x in r['detail']['images'].items())
        chain=vp.TRACE_GENESIS
        counts=Counter()
        by_field={}
        first=None
        for i,(a,b) in enumerate(zip(lines,test['rows'])):
            assert i==a['step_index']==b['n']-1
            assert a['action_sha256']==b['expected']
            assert len(a['harness_call_ids'])==b['count']
            chain=vp.chain_command_hash(chain,b['actual'])
            assert chain==b['chain']
            assert b['exact']==(b['actual']==b['expected'])
            counts['exact']+=int(b['exact'])
            counts['kind']+=int(b['kind']==a['action']['kind'])
            counts['within_1e_minus_6']+=int(b['tolerant'])
            if not b['exact'] and first is None:
                first=i
            for key,delta in zip(b['fields'],b['deltas']):
                if delta is not None:
                    field=key.split('[')[0]
                    by_field[field]=max(by_field.get(field,0),delta)
        if baseline is None:
            baseline=test['rows']
        else:
            assert baseline==test['rows'], 'Adding an inert device log changed policy actions'
        assert chain==r['final_rolling_cmd_hash']
        assert counts['exact']==r['exact_matches']
        assert counts['within_1e_minus_6']==r['detail']['within_1e_minus_6']
        assert first==r['detail']['first']
        if filename.endswith('-413-turbo'):
            assert r['passed'] and r['errors']==[] and images==10 and counts['exact']==65
            assert r['final_rolling_cmd_hash']==native['final_rolling_cmd_hash']
        summary[filename]=dict(browser=test['browser'],passed=r['passed'],**counts,
                               first_different_index=first,decoded_rgb_exact=images,
                               categorical=r['detail']['categorical'],max_abs_by_field=by_field)
    print(json.dumps(summary,indent=2))
    write(out/'trial.json',summary)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('src',type=Path)
    parser.add_argument('--out',type=Path,default=HERE)
    parser.add_argument('--native-only',action='store_true')
    args=parser.parse_args()
    main(args.src.resolve(),args.out,args.native_only)
