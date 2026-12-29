"""Reconstruct the libstdc++ normal-pair order used for the two-link cart.

EnvPool seeds std::mt19937 separately for each environment. NumPy's legacy
RandomState provides that exact integer stream. Consume low limb then high
limb as in generate_canonical<double>. Only the order of *accepted* normal
pairs varies here. All seeds use the same rule. No returns are read.
"""
import math
import numpy as np


def normals_after_uniforms(seed, count, n):
    rng = np.random.RandomState(seed)

    def uniform():
        a, b = rng.randint(0, 2**32, size=2, dtype=np.uint32)
        return (int(a) + int(b)*2**32)/2**64

    positions = [uniform() for _ in range(count)]
    xy = []
    while len(xy) < n:
        x, y = 2*uniform()-1, 2*uniform()-1
        r = x*x+y*y
        if 0 < r < 1:
            scale = math.sqrt(-2*math.log(r)/r)
            xy.extend((x*scale, y*scale))
    return positions, xy


def double_reset(seed, native):
    # The position components are available at full precision in a matching
    # EnvPool reset. Verify the draw count before using the normal samples.
    positions, xy = normals_after_uniforms(seed, 3, 3)
    np.testing.assert_allclose(native[:3], [.2*u-.1 for u in positions], atol=2e-16, rtol=0)
    first = np.array(xy[:3])*.1
    second = np.array([xy[1], xy[0], xy[3]])*.1
    if not any(np.allclose(native[3:], v, rtol=0, atol=1e-13) for v in [first, second]):
        raise ValueError(f'Unknown reset stream at {seed}')
    return [*native[:3], *second]


def double_trace(model, policy, initial, steps):
    """Independent native MuJoCo rollout with the pinned NumPy policy.

    EnvPool's normal generator cannot be swapped through its public API.
    This follows inverted_double_pendulum.h for observations and rewards.
    """
    import mujoco as mj
    d = mj.MjData(model)
    mj.mj_resetData(model, d)
    d.qpos[:] = initial[:3]
    d.qvel[:] = initial[3:]
    mj.mj_forward(model, d)

    def observe():
        a, b = d.qpos[1:]
        return np.array([d.qpos[0], math.sin(a), math.sin(b), math.cos(a), math.cos(b),
                         *(min(10., max(-10., x)) for x in d.qvel), min(10.,max(-10.,d.qfrc_constraint[0]))])

    obs = observe()
    block = np.empty((steps, 11))
    score = 0.
    for i in range(steps):
        force = policy(obs[None,:], i)[0,0]
        d.ctrl[0] = force
        mj.mj_step(model, d, nstep=5)
        mj.mj_rnePostConstraint(model, d)
        x, _, y = d.site_xpos[0]
        assert y > 1
        dist = .01*x*x+(y-2)*(y-2)
        a, b = d.qvel[1:]
        vel = .001*a*a+.005*b*b
        reward = float(np.float32(10.-dist-vel))
        obs = observe()
        block[i] = [force, reward, *obs]
        score += reward
    return block, score, policy._outcome(obs, reward, False)
