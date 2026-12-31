"""Single-process reference. Measure the released run.one without replacing its policy or judge."""
import argparse
import hashlib
import importlib
import json
import os
from pathlib import Path
import platform
import sys
import time

from prepare import PIN, TESTS, read

for variable in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','VECLIB_MAXIMUM_THREADS','BLIS_NUM_THREADS'):
    os.environ[variable] = '1'


def cases(work, mode):
    expected = json.loads((work/'expected.json').read_text())
    for t in TESTS:
        for offset, (passed,fwd,ratio,delay) in enumerate(expected[t]):
            if mode != 'published':
                yield t,5000000+offset,'check',dict(passed=passed,forward_m=fwd,torque_ratio=ratio,safety_delay_s=delay)
    if mode == 'checks':
        return
    for t in TESTS:
        path = work/f'results/exam4/zou4_{t}.jsonl'
        seen = set()
        for line in path.read_text().splitlines():
            r = json.loads(line)
            why = tuple(r['reasons'])
            if mode == 'published' or why not in seen:
                seen.add(why)
                r.pop('drawn',None)
                yield t,r['seed'],'exam4',r
    if mode == 'sample':
        # How do the corresponding nominal trials behave on four failed seeds?
        for s in (287266739, 437259662, 592760941, 69612941):
            yield 'main',s,'paired',None


def reference_measure(result, ref, kind):
    if not ref:
        return None
    if kind == 'check':
        keys = ('forward_m','torque_ratio','safety_delay_s')
        return result['passed']==ref['passed'] and all(
            result.get(k)==ref[k] or None not in (result.get(k),ref[k]) and abs(result[k]-ref[k]) < .02
            for k in keys)
    return result['passed']==ref['passed'] and result['reasons']==ref['reasons']


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('work', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--mode', choices=('checks','sample','published'), default='sample')
    p.add_argument('--models',type=Path,help='Optionally use the two XML strings exported by the browser')
    p.add_argument('--limit',type=int)
    args = p.parse_args()
    work = args.work.resolve()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    for project,base in [(PIN,work),(PIN['menagerie'],work/'exam/moxing'),
                        (PIN['unitree'],work/'third_party/unitree_mujoco/unitree_robots/go2')]:
        for rel, expected in project['files'].items():
            read(base/rel,expected)
    os.environ['HL_OTHERS'] = str(work/'third_party')
    import numpy as np
    import mujoco
    assert (mujoco.__version__,np.__version__)==('4.2.0','2.6.0')
    sys.path.insert(0,str(work))
    import run,kao,kao2,kao3,fang3,go2
    policy = str(work/'zou4.py')
    mj_step = mujoco.mj_step
    info = dict(revision=PIN['revision'],python=platform.python_version(),host=platform.system(),
                cpu=platform.machine(),mujoco=mujoco.__version__,numpy=np.__version__,
                models='browser' if args.models else 'original',mode=args.mode)
    print(info,flush=True)

    def observed(m,d,*a,**kw):
        nonlocal n,terrain,last
        out = mj_step(m,d,*a,**kw)
        n += 1
        if n == 1:
            terrain = hashlib.sha256(m.hfield_data.astype('<f4',copy=False).tobytes()).hexdigest()
        for v in (d.qpos,d.qvel,d.ctrl,d.sensordata,d.xfrc_applied):
            trace.update(v.astype('<f8',copy=False).tobytes())
        if n == 1 or n % 25 == 0:
            samples.append([n,*d.qpos.tolist(),*d.qvel.tolist(),*d.ctrl.tolist(),*d.sensordata.tolist()])
        last = d
        return out

    mujoco.mj_step = observed
    saved = set()
    with args.output.open('w') as dest:
        print(json.dumps(info),file=dest,flush=True)
        for index,(test,seed,kind,ref) in enumerate(cases(work,args.mode),1):
            if args.limit and index > args.limit:
                break
            assert (test,seed) not in saved
            saved.add((test,seed))
            # The original CLI uses isolated workers per test. Reload globals
            # so slip and the SDK clock cannot leak into the next invocation.
            for mod in (go2,kao,kao2,kao3,fang3):
                importlib.reload(mod)
            if args.models:
                if test.startswith('official'):
                    fang3.M = mujoco.MjModel.from_xml_string((args.models/'unitree.xml').read_text())
                else:
                    model = mujoco.MjModel.from_xml_string((args.models/'menagerie.xml').read_text())
                    def build():
                        return model
                    kao.build = kao3.B0 = build
            n,terrain,samples,last=0,None,[],None
            trace = hashlib.sha256()
            started = time.monotonic()
            run.init(policy,test)
            result = run.one((policy,test,seed))
            if n != samples[-1][0]:
                samples.append([n,*last.qpos.tolist(),*last.qvel.tolist(),*last.ctrl.tolist(),*last.sensordata.tolist()])
            ok = reference_measure(result,ref,kind)
            row = dict(test=test,seed=seed,kind=kind,reference=ref,result=result,referenceMatch=ok,
                       steps=n,digest=trace.hexdigest(),heightDigest=terrain,samples=samples)
            print(json.dumps(row,separators=(',',':'),allow_nan=False),file=dest,flush=True)
            print(index,test,seed,'match',ok,'steps',n,'s',round(time.monotonic()-started,2),
                  result['passed'],result['reasons'],flush=True)


if __name__ == '__main__':
    main()
