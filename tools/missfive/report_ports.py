"""Compare the live browser cycles and fresh OpenGL results, keeping all misses."""
from collections import Counter
import argparse
import csv
import hashlib
import json
from pathlib import Path
import struct


def action_digest(actions):
    # One unsigned arm ID followed by seven doubles. No host timestamps.
    digest = hashlib.sha256()
    for _,arm,*cmd in actions:
        digest.update(struct.pack('<B7d',arm,*cmd))
    return digest.hexdigest()


def read(path):
    return list(map(json.loads,path.read_text().splitlines()))


def compare(cases, native, browser):
    assert len(cases) == len(native) == len(browser) == 576
    outputs = []
    for test, a, b in zip(cases,native,browser):
        task,shift,seed,version,mode,index = test
        assert [a[k] for k in ['task','shifted','seed','revision','mode','pair']] == b['input'] == test
        c = b['result']
        assert (c['task'],c['shifted'],int(c['seed'])) == (task,shift,seed)
        assert c['camera_backend'] == 'webgl2'
        assert c['views'] == len(b['images']) and c['moves'] == len(b['actions'])
        assert a['views'] == len(a['frames']) and a['moves'] == len(a['actions'])
        assert bool(b['invalid']) == bool(c['error'])
        # move() observes the initial pose before taking its first step.
        # Immediate failures enter settle() directly, which ticks at +10 ms.
        assert b['checks'] == 5*(b['ticks'] - int(bool(c['moves'])))
        assert b['checks'] == round((c['seconds']+.6)/.002)
        assert action_digest(a['actions']) == a['action_sha256']
        outputs.append(dict(task=task,shifted=int(shift),seed=seed,policy=version,disks=mode if index>=0 else '',
                            pair=index+1 if index>=0 else '',native_pass=int(a['ok']),chrome_pass=int(c['ok']),
                            native_views=a['views'],chrome_views=c['views'],native_moves=a['moves'],chrome_moves=c['moves'],
                            native_changed_pixels=a.get('pixels',''),chrome_changed_pixels=b.get('pixels',''),
                            native_rejected=int(bool(a['error'])),chrome_rejected=b['invalid'],
                            native_actions=a['action_sha256'],chrome_actions=action_digest(b['actions'])))
    for runtime in ('native','chrome'):
        table = outputs[:512]
        wins=Counter((r['policy'],r['disks']) for r in table if r[runtime+'_pass'])
        changed=[r[runtime+'_changed_pixels'] for r in table if r['disks']=='shell']
        assert len(changed)==256 and all(changed)
        for name in ['next','frontier']:
            drift = []
            for a,b in zip(table[::2], table[1::2]):
                assert (a['seed'],a['pair'],a['policy']) == (b['seed'],b['pair'],b['policy'])
                if a['policy']==name and a[runtime+'_actions']!=b[runtime+'_actions']:
                    drift.append(a['pair'])
            print(runtime,name,'passes',wins[name,'native'],wins[name,'shell'],'action differences',len(drift),drift[:4])
        print(runtime,'changed pixels',min(changed),max(changed),'additional passes',sum(r[runtime+'_pass'] for r in outputs[512:]))
    for field in ('pass','moves','views','actions'):
        print('same',field,sum(r['native_'+field]==r['chrome_'+field] for r in outputs),'of',len(outputs))
    return outputs


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('cases','native','browser','out'):
        parser.add_argument(arg,type=Path)
    args=parser.parse_args()
    rows=compare(json.loads(args.cases.read_text()),read(args.native),read(args.browser))
    with args.out.open('w', newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
