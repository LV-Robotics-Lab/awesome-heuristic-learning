"""Unscored pointer comparison on an independent world.

Recompute the policy to the inspected decision, then compare a single policy
command with a user target. No state or label from the main episode is used.
"""
def experiment(world, visits, seed, index, x, y, use_pointer):
    if not (0 <= index < 300 and 0 <= x <= 512 and 0 <= y <= 512):
        raise ValueError("Invalid trial")
    visits.probing = True
    def clipped(action):
        return np.clip(np.asarray(action, np.float32), 0, 512)
    try:
        env = Environment(world)
        obs, _ = env.reset(seed)
        for _ in range(index):
            obs, _, reached, _, _ = env.step(clipped(play(obs)))
            if reached and not hold:
                raise ValueError("Episode ended before this point")
        before = env.numbers
        original = clipped(play(obs))
        if not np.isfinite(original).all():
            raise ValueError("Non-finite policy command")
        target = clipped((x,y)) if use_pointer else original
        obs, _, reached, limit, info = env.step(target)
        following = None if limit or (reached and not hold) else clipped(play(obs))
        invalid = following is not None and not np.isfinite(following).all()
        return json.dumps(dict(start=before, original=original.tolist(), action=target.tolist(),
                               overlap=info["coverage"], invalidNext=invalid,
                               following=None if following is None or invalid else following.tolist()),
                          allow_nan=False)
    finally:
        visits.probing = False
