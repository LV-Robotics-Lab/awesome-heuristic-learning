
"""Bridge the pinned arena to MuJoCo WASM without changing the evaluator."""
import ast
import json
import math
import sys
from dataclasses import replace
from types import SimpleNamespace, ModuleType

import js
import numpy as np


class MjModel:
    @classmethod
    def from_xml_string(cls, xml):
        data = json.loads(js.goModel(xml))
        m = cls()
        m.nq, m.nv, m.nu = data['nq'], data['nv'], data['nu']
        m.opt = SimpleNamespace(timestep=data['dt'])
        m.actuator_ctrlrange = np.asarray(data['range'], dtype=float).reshape(-1, 2)
        m.geom_friction = np.asarray(data['friction'], dtype=float).reshape(-1, 3)
        m.geoms = {s:SimpleNamespace(id=i) for i,s in enumerate(data['geoms']) if s}
        m.bodies = {s:SimpleNamespace(id=i) for i,s in enumerate(data['bodies']) if s}
        return m

    def geom(self, name):
        return self.geoms[name]

    def body(self, name):
        return self.bodies[name]


class MjData:
    def __init__(self, m):
        self.array = np.zeros(50+6*14, dtype='<f8')
        self.qpos, self.qvel = self.array[:19], self.array[19:37]
        self.ctrl = self.array[37:49]
        self.xfrc_applied = self.array[50:].reshape(14, 6)

    @property
    def time(self):
        return float(self.array[49])


def mj_forward(m, d):
    js.goExecute(True, d.array, m.geom_friction)


def mj_step(m, d, nstep=1):
    if nstep != 2:
        raise ValueError('Unexpected control period')
    js.goExecute(False, d.array, None)


binding = ModuleType('mujoco')
binding.MjModel, binding.MjData = MjModel, MjData
binding.mj_forward, binding.mj_step = mj_forward, mj_step
sys.modules['mujoco'] = binding


def encode(value):
    return json.dumps(value, separators=(',', ':'), allow_nan=False, default=lambda x:x.item())


def parse_program(files, observed):
    # Use the local run functions, without loading unrelated batch, file or
    # process-management code. The same controller and scoring files also run
    # without instrumentation for comparison.
    sources = {}
    for name in ['arena','policy','relative','offset','sensitivity']:
        file=name+'.py'
        mod=ModuleType(name)
        mod.__file__='/go2/'+file
        sources[name]=sys.modules[name]=mod
        tree=ast.parse(files[file], filename=file)
        if name in ('offset','sensitivity'):
            arena=sources['arena']
            mod.__dict__.update(draw=arena.draw,score=arena.score,replace=replace,
                                V3=sources['policy'].V3,V4=sources['relative'].V4)
            body=[]
            for item in tree.body:
                if isinstance(item,ast.Assign) and item.targets[0].id in ('CONDITIONS','MODELS'):
                    body.append(item)
                elif isinstance(item,ast.FunctionDef) and item.name in ('run','probe'):
                    body.append(item)
            tree.body=body
        if observed:
            mod.__dict__['_stop']=stop
            tree=instrument(tree,file)
        exec(compile(tree,file,'exec'),mod.__dict__)
    if observed:
        observe(sources)
    return SimpleNamespace(**sources)


def dispatch(src, cfg, directly=False):
    test, v, sensor, seed = cfg['test'], 'V'+str(cfg['version']), cfg['sensor'], cfg['seed']
    allowed={'main':('V0','V2','V3'),'stress':('V0','V2','V3'),
             'dev':('V0','V1','V2','V3'),'offset':('V3','V4'),'exploratory':('V3',)}
    if v not in allowed[test] or seed not in starts[test]:
        raise ValueError('Invalid release')
    if test=='offset':
        return src.offset.run((sensor,v,seed,True))
    if test=='exploratory':
        bias={'no_push':0.,'ahead_10cm':.1,'ahead_15cm':.15}[sensor]
        return src.sensitivity.probe((seed,sensor,bias))
    if sensor!='clean':
        raise ValueError('Sensor condition belongs to a different test')
    return src.arena.score(src.arena.draw(seed,test=='stress'),src.policy.POLICIES[v]())


def install(text,manifest,followup):
    global direct,traced,starts
    draws=json.loads(manifest)
    offsets=json.loads(followup)['seeds']
    starts={'main':draws['primary'],'stress':draws['stress'],'offset':offsets,
            'exploratory':draws['primary'],'dev':list(range(20))}
    assert len(set(starts['main']+starts['stress']+offsets+starts['dev']))==250
    files=json.loads(text)
    direct=parse_program(files,False)
    traced=parse_program(files,True)
    # Compile the author's physical model. No decorative geometry is added to it.
    model=direct.arena.make_model(direct.arena.draw(0))
    releases={}
    for key in ('main','stress','offset','dev'):
        for seed in starts[key]:
            c=direct.arena.draw(seed,key=='stress')
            a=math.radians(c.yaw_deg)/2
            # Rest-pose preview only. Actual initialization occurs inside rollout.
            initial=[c.x,c.y,.321,math.cos(a),0,0,math.sin(a)]+[0,.8,-1.6]*4
            releases[seed]=dict(q=initial,x=c.x,y=c.y,mu=c.mu,angle=c.yaw_deg)
    return encode(dict(starts=starts,releases=releases,python=sys.version.split()[0],numpy=np.__version__))


def direct_result(config):
    row=dispatch(direct,json.loads(config))[0]
    return encode(row)
