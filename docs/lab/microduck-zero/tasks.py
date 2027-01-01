"""Trial selection. See the upstream batch(), rebuild() and push_replays() in lab/."""
from lab import experiments as E, rounds as R, policy as P
from lab.sim import HZ

# The additional three windows are specified in the table in GUIDE.md.
# Only the first has individual published trials.
WINDOWS = (360, 320, 400, 440)


def catalog():
    cases = {}
    entries = list(R.profiles())
    walk = P.default_gait()
    sprint = P.default_gait(sprint=True)
    selected, = (i for i, (_, _, gait) in enumerate(entries) if gait == walk)
    current, = (i for i, (_, _, gait) in enumerate(entries) if gait == sprint)
    assert (selected, current, R.SPRINT_BASELINE, len(entries)) == (52, 251, 203, 254)
    assert 100 * E.SPRINT_PUSH_TIME == WINDOWS[0]
    for family in ('sprint', 'zero', 'initial'):
        for key, (_, task, limit, force) in E.CASES.items():
            if family == 'sprint' and task != 'walk' or family == 'initial' and key != 'walk':
                continue
            fast = family == 'sprint'
            cases[family + '-' + key] = dict(
                task='sprint' if fast else task, push=force, limit=limit,
                push_start=E.SPRINT_PUSH_TIME if fast else 8, original=family == 'initial')
    for i, (_, _, gait) in enumerate(entries):
        cases[f'round-{i}'] = dict(task='walk', gait=gait, limit=50)
    for start in WINDOWS:
        prefix = 'push' if start == WINDOWS[0] else 'push' + str(start)
        for profile in (current, R.SPRINT_BASELINE):
            for direction in R.PUSH_DIRECTIONS:
                for i in range(R.PUSH_TICKS):
                    name = f'{prefix}-{profile}-{direction}-{i}'
                    cases[name] = dict(task='sprint' if profile == current else 'walk',
                                       gait=None if profile == current else entries[profile][2],
                                       push=E.CASES[direction][3],
                                       push_start=round(start / 100 + i / HZ, 2), limit=12)
    assert len(cases) == 717
    return cases
