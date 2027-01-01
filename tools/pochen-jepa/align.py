"""Verify Wasm request timing and target values on each native closed loop.

Run native simulation and Node evaluation strictly in alternation. Only
the current trial's camera and motor buffers are held. No screenshots or
target vectors are saved. This diagnostic is never loaded by the gallery.
"""
from argparse import ArgumentParser
import csv
import json
from pathlib import Path
from struct import pack
import subprocess
import time

from source import HERE, SITE, environment, inputs, selection, sha
from native import Witness
from compare import load


def transfer(worker, key, w, np):
    meta = json.dumps([key, w.frames, len(w.actions)], separators=(',', ':')).encode()
    align = b'\0'*(-len(meta)%8)
    actions = np.asarray(w.actions, dtype='<f8')
    rgb = np.asarray(w.images, dtype='u1')
    assert actions.shape == (len(w.actions),14) and rgb.shape == (len(w.frames),240,320,3)
    n = 8+len(meta)+len(align)+actions.nbytes+rgb.nbytes
    worker.stdin.write(pack('<II', n, len(meta))+meta+align)
    worker.stdin.write(actions.data)
    worker.stdin.write(rgb.data)
    worker.stdin.flush()
    line = worker.stdout.readline()
    if not line:
        raise RuntimeError(f'Node exited before {key}')
    result = json.loads(line)
    assert result['case'] == key
    return result


def measure(opts):
    upstream = inputs(opts.checkout)
    logs = load(opts.baseline, upstream)
    done = load(opts.output) if opts.output.exists() else {}
    keys = [k for k in selection(upstream,opts.groups) if k not in done]
    if not keys:
        return
    scene, bridge = environment(opts.checkout)
    factory = bridge.make_policy(opts.library)
    start = time.monotonic()
    with subprocess.Popen(['node', '--single-threaded', HERE/'identical.mjs', '--pipe'],
            stdin=subprocess.PIPE,stdout=subprocess.PIPE) as worker, opts.output.open('a',buffering=1) as out:
        assert worker.stdout.readline().strip() == b'ready'
        for i,key in enumerate(keys,1):
            row = upstream[key][0]
            witness = Witness(camera_poses=False)
            native = scene.run(row, factory, witness)
            record = transfer(worker,key,witness,scene.np)
            record['same_native'] = dict(case=key, task=row['task'], seed=str(row['seed']), **native) == logs[key]
            record['task'] = row['task']
            record['ok'] = 'divergence' not in record and record['error'] <= 1e-11
            print(json.dumps(record,separators=(',',':'),allow_nan=False),file=out)
            if i<=2 or i%50==0 or i==len(keys) or not record['ok'] or not record['same_native']:
                print(i,key,record['same_native'],record['ok'],round(time.monotonic()-start,1),flush=True)
        worker.stdin.close()
        if worker.wait()!=0:
            raise RuntimeError('Wasm comparison failed')


def summarize(opts):
    upstream = inputs(opts.checkout)
    records = load(opts.output,upstream)
    rows = [records[k] for k in upstream]
    complete = [r for r in rows if 'divergence' not in r]
    assert complete
    summary = {
        'rust_sha256':sha((SITE/'lib.rs.txt').read_bytes()),
        'wasm_sha256':sha((SITE/'controller.wasm').read_bytes()),
        'n':len(rows),
        'native_repeats_equal':sum(r['same_native'] for r in rows),
        'native_repeat_differences':[r['case'] for r in rows if not r['same_native']],
        'within_1e_11':sum(r['ok'] for r in rows),
        'schedule_matches':len(complete),
        'camera_returns':sum(r['frame'] for r in complete),
        'commands':sum(r['step'] for r in complete),
        'scalars':sum(r['values'] for r in complete),
        'exact_scalars':sum(r['same'] for r in complete),
        'max_abs':max(r['error'] for r in complete),
        'differences':[r for r in rows if not r['ok']]
    }
    opts.out.mkdir(parents=True,exist_ok=True)
    (opts.out/'alignment.json').write_text(json.dumps(summary,indent=2)+'\n')
    with (opts.out/'alignment.csv').open('w',newline='') as out:
        writer=csv.writer(out,lineterminator='\n')
        writer.writerow(['case','task','repeat_equal','requests_aligned','camera_returns',
                         'commands','scalars','exact_scalars','max_abs','within_1e_11'])
        for r in rows:
            aligned='divergence' not in r
            detail=[r[k] for k in ('frame','step','values','same','error')] if aligned else ['']*5
            writer.writerow([r['case'],r['task'],int(r['same_native']),int(aligned),*detail,int(r['ok'])])
    print(json.dumps(summary,indent=2))


if __name__=='__main__':
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('checkout',type=Path)
    ap.add_argument('library',type=Path)
    ap.add_argument('baseline',type=Path,help='Native JSONL from native.py for all trials')
    ap.add_argument('output',type=Path,help='Resumable output JSONL')
    ap.add_argument('groups',nargs='*',default=['all'])
    ap.add_argument('--out',type=Path,help='If all trials are present, write alignment.json and alignment.csv here')
    opts=ap.parse_args()
    measure(opts)
    if opts.out:
        summarize(opts)
