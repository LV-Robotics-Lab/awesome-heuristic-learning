"""Compare two published PromptPO policies under fresh, paired resets."""
import csv
import hashlib
import json
import sys
import types
import runpy
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec
import numpy as np
import gymnasium as gym
import mujoco

REV='d025b783dd6d20cd31f84d42ce19b65388e855a6'
BASE="direct_policy_learning.observations"
ENVS=['hopper','ant','halfcheetah','swimmer','inverted_double_pendulum','reacher']

def register(src):
    pkg = types.ModuleType("direct_policy_learning")
    pkg.__path__ = []
    sys.modules[pkg.__name__] = pkg
    pkg.observations = types.ModuleType(BASE)
    pkg.observations.__path__ = []
    sys.modules[BASE] = pkg.observations
    return types.SimpleNamespace(**{k:v for k,v in runpy.run_path(str(src/'env_utils/mujoco_env_names.py')).items() if k.startswith('mujoco_')})

def setup(src, mod, name):
    key = name + '_v5'
    file = 'mujoco_' + name + '_observation'
    s = spec_from_file_location(BASE+'.'+file, src/'observations'/(file+'.py'))
    obs = module_from_spec(s)
    sys.modules[s.name] = obs
    s.loader.exec_module(obs)
    oc = mod.mujoco_feedback_obs_class_name(key)
    ob = getattr(obs, oc)
    setattr(sys.modules[BASE], oc, ob)
    rc = mod.mujoco_reward_function_name(key)
    reward = runpy.run_path(str(src/'reward_functions'/mod.mujoco_reward_fn_basename(key)))[rc]()
    def gen(i):
        path = src/'representitive_policies'/key/f'{key}_prompted_policy_generated_round_{i}_1_ng10.py'
        return runpy.run_path(str(path))[mod.mujoco_policy_class_base(key)+'Policy']
    env = gym.make(mod.mujoco_gym_make_id(key),**({'terminate_when_unhealthy':True}
                                                        if mod.mujoco_supports_terminate_when_unhealthy(key) else {}))
    return env, ob, reward, {r:gen(r) for r in (1,5)}

def play(env, ob, reward, action, seed):
    state, _ = env.reset(seed=seed)
    pose = hashlib.sha256(state.astype('<f8').tobytes()).hexdigest()
    ctrl = hashlib.sha256()
    total, score, n, high = 0., 0., 0, 0.
    b = ob()
    b.fill_from_env(env,state)
    while True:
        u=action(b)
        assert np.isfinite(u).all()
        ctrl.update(np.asarray(u,dtype='<f8').tobytes())
        state, value, end, limit, _ = env.step(u)
        nxt=ob()
        nxt.fill_from_env(env,state)
        m=float(reward.calculate_reward(b,u,nxt))
        score+=m
        total+=float(value)
        high=max(high,abs(m-float(value)))
        n+=1
        b=nxt
        if end or limit:
            return [n,int(end),int(limit),score,total,high,pose,ctrl.hexdigest()]

if __name__ == '__main__':
    src=Path(sys.argv[1])
    count=int(sys.argv[2])
    for name, expected in json.loads(Path(__file__).with_name('sources.json').read_text()).items():
        if hashlib.sha256((src/name).read_bytes()).hexdigest() != expected:
            raise ValueError('PromptPO input does not match '+REV+' at '+name)
    mod=register(src)
    assert (gym.__version__,mujoco.__version__,np.__version__)==('1.2.3','3.6.0','2.2.6')
    w=csv.writer(sys.stdout,lineterminator='\n')
    w.writerow('task round seed steps end limit score gym_score max_step_delta start_sha256 actions_sha256'.split())
    for task in sys.argv[3:] or ENVS:
        env, ob, reward, pc = setup(src, mod, task)
        for seed in range(count):
            for rr in [1,5]:
                out = play(env, ob, reward, pc[rr]().act, seed)
                if rr==1: pose = out[-2]
                assert out[-2]==pose
                w.writerow([task,rr,seed]+out)
        print(task, count, file=sys.stderr)
        env.close()
