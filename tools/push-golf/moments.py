"""Inspect only differing same-input actions. This diagnostic never runs on the site."""
import base64
import json
import sys
import zlib

import numpy as np


def first_moment_report(play, obs):
    # Read locals on the return of the real function. Capture u directly and
    # recompute the operand of **.33 from these arrays for diagnostics only.
    values = {}
    def observe(frame, event, arg):
        if frame.f_code is play.__code__ and event == "return":
            values.update(frame.f_locals)
        return observe
    old = sys.getprofile()
    sys.setprofile(observe)
    try:
        returned = play(obs)
    finally:
        sys.setprofile(old)
    d, v, u = (values[key] for key in ("d","v","u"))
    z = (d*d@d/v**3)
    pair = lambda x: [float(x.real),float(x.imag)]
    return {"pixels":len(d),"v":pair(v),"powerBase":pair(z),"axis":pair(u),
            "action":np.clip(np.asarray(returned,np.float32),0,512).tolist()}


def diagnose(play, x, y, frame):
    data = zlib.decompress(base64.b64decode(frame),31)
    obs = dict(pixels=np.frombuffer(data,np.uint8).reshape(96,96,3).copy(),
               agent_pos=np.asarray([x,y],dtype=np.float64))
    return json.dumps(first_moment_report(play,obs),allow_nan=False)


def main():
    import argparse
    import gzip
    import hashlib
    from pathlib import Path
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument("native",type=Path)
    cmd.add_argument("results",type=Path)
    args=cmd.parse_args()
    path = args.results/"same-input.json"
    data = json.loads(path.read_text())
    src = Path(__file__).resolve().parents[2]/'docs/lab/push-golf'
    program = (src/'pusht-pixels.py.txt').read_bytes()
    release = json.loads((src/'release.json').read_text())
    assert data['pin'] == release['pin']
    assert hashlib.sha256(program).hexdigest() == release['files']['tasks/pusht-pixels.py'][1]
    scope = {}
    exec(compile(program,'pusht-pixels.py','exec'),scope)
    different = [row for k,g in data['groups'].items() if k.startswith('360-') for row in g['differences']]
    inputs = {}
    for row in different:
        inputs.setdefault(row['seed'],[]).append(row)
    for group in ("360-300000","360-100000"):
        with (args.native/(group+'.jsonl')).open() as f:
            for line in f:
                task = json.loads(line)
                seed = task['seed']
                if seed not in inputs: continue
                with gzip.open(args.native/'rgb'/f'{seed}.gz') as fp:
                    rgb = fp.read()
                for row in inputs[seed]:
                    i = row['index']
                    frame = rgb[i*27648:(i+1)*27648]
                    x,y,sha = task['observations'][i]
                    assert hashlib.sha256(frame).hexdigest()==sha
                    payload = base64.b64encode(gzip.compress(frame)).decode()
                    row['input'] = [x,y,sha]
                    row['nativeMoment'] = json.loads(diagnose(scope['play'],x,y,payload))
                    assert row['nativeMoment']['action']==row['native']
                    assert row['browserMoment']['action']==row['chrome']
                del inputs[seed]
    assert not inputs
    path.write_text(json.dumps(data,indent=2)+'\n')


if __name__=='__main__':
    main()
