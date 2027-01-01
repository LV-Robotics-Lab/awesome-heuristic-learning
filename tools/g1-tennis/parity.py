"""Evaluation-only Python run in a separate Pyodide worker by parity.mjs.

Variables from the same bridge as the site. No observations in this file are
used as inputs to the interactive simulation.
"""
import hashlib
import platform


def restore(d):
    if set(d) == {'nd', 'dtype'}:
        return np.asarray(d['nd'], dtype=d['dtype'])
    return d


def matched():
    replay = json.loads(reference, object_hook=restore)
    peak = ss = actions = above = 0
    worst = None
    first = None
    for i, player in enumerate(replay['players'], 1):
        policy = single.load_policy_latent(policyfile)
        policy.reset(player['initial'], player['info'])
        for tick, (obs, expected) in enumerate(player['turns']):
            actual = np.asarray(policy.act(obs, tick)).reshape(29)
            error = np.abs(actual - expected)
            assert np.isfinite(actual).all() and len(obs) == 12 and expected.shape == (29,)
            if error.max() > peak:
                j = int(np.argmax(error))
                peak = float(error[j])
                worst = [i, tick, j, float(expected[j]), float(actual[j])]
            if first is None and error.max() > 1e-6:
                first = [i, tick]
            actions += 1
            above += int((error > 1e-6).sum())
            ss += float(np.sum(error**2))
    return json.dumps(dict(n=actions*29, actions=actions, rms=(ss/(actions*29))**.5, peak=peak,
                           worst=worst, above=above, first=first, np=np.__version__,
                           python=platform.python_version()), allow_nan=False)


def trajectory():
    h = hashlib.sha256()
    while score is None:
        if watching:
            frame(True)
        else:
            one()
        for arr in (world.qpos, world.qvel, world.ctrl, world.xpos):
            h.update(arr.tobytes())
    return json.dumps(dict(st=step, digest=h.hexdigest(), grade=score),
                      default=float, allow_nan=False)
