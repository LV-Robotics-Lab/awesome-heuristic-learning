"""Run the original full_cv loop on fresh states. Never controls any device."""
import argparse
import contextlib
import hashlib
import importlib
import json
from pathlib import Path
import tempfile
import time

import numpy as np

from settings import HERE, POLICIES, episodes, prepare
from models import load


@contextlib.contextmanager
def mirror(mj, raw):
    """Repeat the same controls on the model sent to the browser."""
    with tempfile.TemporaryDirectory() as work:
        target = Path(work) / 'world.mjb'
        target.write_bytes(raw)
        lean = mj.MjModel.from_binary_path(str(target))
    alt = mj.MjData(lean)
    names = ['mj_forward','mj_fwdPosition','mj_step']
    funcs = {name:getattr(mj, name) for name in names}
    count = {'steps':0,'peak':0.0}
    started = False
    def wrap(name):
        def op(m,d):
            nonlocal started
            if not started:
                started = True
                for key in ('body_pos','cam_pos','cam_quat','pair_solref','pair_solimp'):
                    getattr(lean,key)[:] = getattr(m,key)
                for key in ('qpos','qvel','qacc_warmstart','xfrc_applied','qfrc_applied'):
                    getattr(alt,key)[:] = getattr(d,key)
            if name != 'mj_fwdPosition':
                for key in ('actuator_gear','actuator_biasprm','actuator_forcerange','pair_friction'):
                    getattr(lean,key)[:] = getattr(m,key)
                alt.ctrl[:] = d.ctrl
            funcs[name](lean,alt)
            result = funcs[name](m,d)
            if name == 'mj_step':
                count['steps'] += 1
                for key in ('qpos','qvel','xpos','site_xpos'):
                    peak = np.max(np.abs(getattr(alt,key) - getattr(d,key))).item()
                    count['peak'] = max(count['peak'],peak)
                assert count['peak']==0 and alt.ncon == d.ncon, (count,name)
            return result
        return op
    for name in names:
        setattr(mj,name,wrap(name))
    try:
        yield count
    finally:
        for name,f in funcs.items():
            setattr(mj,name,f)


def run(args):
    mj = prepare(args.src)
    from hl import arena
    from hl.contract import ObservationMode, canonical_json
    from PIL import Image
    cases = episodes()
    if args.shadow:
        records, extract = load()
    out = args.output
    finished = set()
    if args.resume and out.exists():
        for line in out.read_text().splitlines():
            v = json.loads(line)
            finished.add((v['index'],v['version']))
    else:
        out.write_text('')
    if args.inputs:
        args.inputs.mkdir(exist_ok=True,parents=True)
    t0 = time.monotonic()
    for i in args.indices:
        name, spec = cases[i]
        if args.shadow:
            assert spec.to_dict() == type(spec).from_dict(records[i]['spec']).to_dict()
        for version in args.versions:
            if (i,version) in finished: continue
            policy = importlib.import_module(POLICIES[version]).HeuristicPolicy()
            act = policy.act
            commands, phases, reads = [], [], []
            first = None
            def track(obs):
                nonlocal first
                assert obs.privileged_geometry is None
                a = act(obs)
                if obs.cameras and first is None:
                    c = obs.cameras[0]
                    first = hashlib.sha256(c.rgb.tobytes()).hexdigest()
                    if args.inputs:
                        Image.fromarray(c.rgb).save(args.inputs/f'{i}-{version}.png')
                commands.append(a.to_dict())
                if not phases or phases[-1][1] != policy.phase:
                    phases.append([obs.step_index,policy.phase])
                if a.kind.value == 'look':
                    reads.append([obs.step_index,a.camera])
                return a
            policy.act = track
            shadow = args.shadow and (args.shadow=='all' or i in (2,12,33))
            with mirror(mj,extract(i)) if shadow else contextlib.nullcontext() as stats:
                try:
                    verdict, _ = arena.run_episode(policy,spec,mode=ObservationMode.FULL_CV)
                    r = verdict.to_dict()
                except KeyError as exc:
                    if version != 'v1' or exc.args != ('T_world_plate',):
                        raise
                    import traceback
                    frame = traceback.extract_tb(exc.__traceback__)[-1]
                    assert Path(frame.filename).name == 'primitives.py' and frame.lineno == 77
                    r = dict(error='KeyError', key=exc.args[0], source='primitives.py', line=frame.lineno,
                             seed=spec.seed, suite=spec.suite, mode='full_cv', passed=None, unsafe=None,
                             steps=len(commands), sim_steps=stats['steps'] if stats else None)
            r.pop('wall_s',None)
            assert len(commands)==r['steps']
            if shadow:
                assert stats['steps']==r['sim_steps']
            result = dict(index=i,version=version,label=name,first=first,phases=phases,looks=reads,
                          digest=hashlib.sha256(canonical_json(commands).encode()).hexdigest(),
                          shadow=stats,**r)
            with out.open('a') as f:
                f.write(json.dumps(result,allow_nan=False,separators=(',',':'))+'\n')
            print(i,version,r['passed'],r['unsafe'],r['steps'],r['sim_steps'],
                  r.get('error') or round(r['metrics']['lid_deg'],3),r.get('terminal_reason',''),
                  round(time.monotonic()-t0,1),flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('src',type=Path)
    p.add_argument('--shadow',choices=('three','all'))
    p.add_argument('--output',type=Path,default=HERE/'native.jsonl')
    p.add_argument('--inputs',type=Path,help='Private diagnostic images for the input comparison')
    p.add_argument('--versions',nargs='+',default=['r13','r12','v1'])
    p.add_argument('--indices',nargs='+',type=int,default=[2,12,33]+[k for k in range(38) if k not in (2,12,33)])
    p.add_argument('--resume',action='store_true')
    run(p.parse_args())
