"""Run EnvPool 1.4.0 on Weng's v5 seed list and save numerical reference traces.

Only initial conditions, original model XML and code excerpts are needed by
the browser. All actions, rewards and later observations stay in a test folder.
"""
import argparse
from contextlib import closing
import csv
from hashlib import sha256
import importlib.metadata
import inspect
import json
from pathlib import Path
import envpool
from envpool.mujoco.gym import heuristic as control
import numpy as np
import mujoco as mj
from resets import double_reset, double_trace

OUT = Path(__file__).resolve().parents[2]/'docs/lab/envpool'
ASSETS = Path(envpool.__file__).resolve().parents[1]/'envpool_assets/mujoco/assets_gym'
START = 60_040_000
TASKS = dict(
    stand=('HumanoidStandup','humanoidstandup',1000,'5e9b070ce9b43cfec28f6934818f63331e323c9cad496d8392f7eb853db34978'),
    humanoid=('Humanoid','humanoid',1000,'46fcfbf3e9d28c2187d107a09f921f675a398acc3214905e8a76ff64db9fb9f7'),
    swim=('Swimmer','swimmer',1000,'c35fb1c9374b8107c40aa9c79ea1c6b0962405d02171e6b3041e0b0c62a8d2e6'),
    reach=('Reacher','reacher',50,'9c69af3228528995407be25e2df6641e50c338f9e3fa2b1f183289604a0b2827'),
    pole=('InvertedPendulum','inverted_pendulum',1000,'406c572eac7f88f94c123ffbfa297d4740b1fdc27c3f18ff605db9b0b8736033'),
    double=('InvertedDoublePendulum','inverted_double_pendulum',1000,'e94306a0a0c464f463d54bee364aa8d23ce032c7535883d30b7faf8f9127ebb0'),
)


def initial(key, obs, info, noise):
    # Each of these three environments draws positions with the same generator,
    # seed and range. Get the full precision angle before sin/cos from the
    # Swimmer reset. Check both trig components independently in every slot.
    if key == 'humanoid':
        return np.column_stack((info['x_position'],info['y_position'],obs[:,:45]))
    if key == 'swim':
        return np.column_stack((info['x_position'],info['y_position'],obs))
    if key == 'pole':
        return obs.copy()
    if key == 'reach':
        ab = noise[:,:2]
        np.testing.assert_allclose(np.cos(ab),obs[:,:2],atol=2e-16,rtol=0)
        np.testing.assert_allclose(np.sin(ab),obs[:,2:4],atol=2e-16,rtol=0)
        return np.column_stack((ab,obs[:,4:8],np.zeros_like(ab)))
    assert key == 'double' and np.array_equal(noise[:,0],obs[:,0])
    np.testing.assert_allclose(np.sin(noise[:,1:3]),obs[:,1:3],atol=2e-16,rtol=0)
    np.testing.assert_allclose(np.cos(noise[:,1:3]),obs[:,3:5],atol=2e-16,rtol=0)
    return np.column_stack((noise[:,:3],obs[:,5:8]))


def record(key, seeds, noise):
    name, _, steps, _ = TASKS[key]
    rule = getattr(control,name)()
    with closing(envpool.make_gymnasium(rule.task, num_envs=len(seeds), seed=list(seeds),
                                        num_threads=1, **rule.options_with_limit(None))) as env:
        obs, info = env.reset()
        ids = np.arange(len(seeds))
        assert np.array_equal(ids,info['env_id'])
        if key == 'stand':
            with closing(envpool.make_gymnasium(rule.task, num_envs=len(seeds), seed=list(seeds),
                                                num_threads=1, exclude_current_positions_from_observation=False)) as complete:
                q = complete.reset()[0][:,:47].copy()
                np.testing.assert_array_equal(q[:,2:],obs[:,:45])
        else:
            q = initial(key,obs,info,noise)
        rows = []
        scores = np.zeros(len(seeds))
        lengths = np.zeros(len(seeds),dtype=int)
        flags = [None]*len(seeds)
        alive = np.ones(len(seeds),bool)
        for i in range(steps):
            action = rule(obs,i)
            obs, reward, terminated, truncated, info = env.step(action,info['env_id'])
            assert np.array_equal(ids,info['env_id'])
            assert np.all(truncated[alive]==(i+1==steps))
            scores[alive] += reward[alive]
            lengths[alive] += 1
            finished = (terminated | truncated) & alive
            for j in np.flatnonzero(finished):
                flags[j] = rule._outcome(obs[j],reward[j],terminated[j])
            alive[finished] = False
            # Humanoid reads only root pose, angles and velocities. Omit the
            # unused inertia, force and other channels from the comparison.
            inputs = obs[:,:45] if key in ('humanoid','stand') else obs
            rows.append(np.column_stack((action, reward, inputs)))
        assert not np.any(alive)
        return q, np.stack(rows,axis=1), scores, flags, lengths


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('bnn',type=Path)
    p.add_argument('folder',type=Path)
    p.add_argument('--batches',type=int,choices=range(1,9),default=8)
    p.add_argument('--publish-inputs',action='store_true')
    p.add_argument('--only', nargs='+', choices=TASKS)
    args = p.parse_args()
    assert importlib.metadata.version('envpool')=='1.4.0'
    assert mj.__version__=='3.15.0'
    assert sha256(Path(control.__file__).read_bytes()).hexdigest()=='bb5142081a8d59d766355d36c07f97336d39e6b452b141e9fa7f43c8ea235f03'
    with (args.bnn/'results/mujoco-episodes.csv').open() as f:
        reference = {(r['task'],int(r['seed'])):(float(r['score']),int(r['steps']),r['outcome'])
                     for r in csv.DictReader(f)}
    args.folder.mkdir(exist_ok=True,parents=True)
    if args.publish_inputs:
        assert args.batches==8
    first = {}
    for key, (name, prefix, length, digest) in TASKS.items():
        if args.only and key not in args.only and not (key == 'swim' and set(args.only) & {'double', 'reach'}):
            continue
        model = (ASSETS/(prefix+'_envpool.xml')).read_bytes()
        assert sha256(model).hexdigest()==digest
        resets, returns, flags, matches = [], [], [], 0
        if key=='double':
            double = mj.MjModel.from_xml_string(model.decode())
            controller = control.InvertedDoublePendulum()
        with (args.folder/(key+'.bin')).open('wb') as f:
            for b in range(args.batches):
                batch = range(START+b*32,START+(b+1)*32)
                q, block, scores, outcomes, lengths = record(key,batch,first.get(b))
                if key=='swim':
                    first[b]=q.copy()
                if key=='double':
                    # Check this independent runner on native EnvPool starts
                    # before changing the standard library's normal pair order.
                    test, total, flag = double_trace(double,controller,q[0],length)
                    np.testing.assert_allclose(test,block[0],atol=1e-11,rtol=0)
                    assert total==scores[0] and flag==outcomes[0]
                    for j,seed in enumerate(batch):
                        q[j] = double_reset(seed,q[j])
                        block[j],scores[j],outcomes[j] = double_trace(double,controller,q[j],length)
                for row,n in zip(block,lengths):
                    row[:n].astype('<f8',copy=False).tofile(f)
                flags.extend(outcomes)
                resets.extend(q.tolist())
                returns.extend(scores.tolist())
                matches += sum(reference[(name+'-v5',s)]==(score,n,outcome)
                               for s,score,n,outcome in zip(batch,scores,lengths,outcomes))
        archive = [reference[(name+'-v5',START+j)] for j in range(len(resets))]
        meta = dict(rows=block.shape[-1],steps=length,scores=returns,flags=flags,archive=archive,matched=matches)
        inputs = (json.dumps(resets,separators=(',',':'))+'\n').encode()
        (args.folder/(key+'.json')).write_bytes(inputs)
        (args.folder/(key+'-ref.json')).write_text(json.dumps(meta)+'\n')
        code = inspect.getsource(getattr(control,name).__call__)
        if key in ('humanoid','stand'):
            code = inspect.getsource(control._support_torque) + '\n\n' + inspect.getsource(getattr(control,name))
        if args.publish_inputs and (not args.only or key in args.only):
            if key=='stand':
                # Compare to the archive separately. One float32 step reward
                # at this height spans 2^-15 points between adjacent values.
                assert all(flag==r[2] and r[1]==length and
                           abs(score-r[0])<=(2**-15 if START+i==60_040_142 else 0)
                           for i,(flag,score,r) in enumerate(zip(flags,returns,archive)))
            else:
                assert matches==len(resets), (key,matches)
            (OUT/(key+'.json')).write_bytes(inputs)
            (OUT/('scene.xml.txt' if key=='double' else key+'.xml.txt')).write_bytes(model)
            (OUT/(key+'.py.txt')).write_text(code)
        print(key,len(resets),matches,np.mean(returns),block.shape[-1],flush=True)


if __name__ == '__main__':
    main()
