"""Runs in both CPython and the browser, in a namespace with __file__ and example_text."""
import json
import sys

source = []


def capture(f, event, value):
    if event == 'call' and f.f_code.co_name == 'observe' and f.f_code.co_filename == __file__:
        source.append([f.f_locals[k].tolist() for k in ('q', 'v', 'last')])


def plain():
    scope = dict(__file__=__file__, __name__='__main__')
    sys.setprofile(capture)
    try:
        exec(compile(example_text, __file__, 'exec'), scope)
    finally:
        sys.setprofile(None)
    source.append([scope[k].tolist() for k in ('q', 'v', 'u')])
    return source


def measured(side):
    from collections import Counter
    info = json.loads(reset(side))
    events, calls = Counter(), Counter()
    frames = []
    gains = []
    delays = []
    feet = float(env['world'].state(env['q']).points()[:, 2].min())
    for tick_index in range(info['n']):
        row = json.loads(tick())
        order = [v[0] for v in row['events']]
        for p, name, paths, raw in row['events']:
            events[p] += 1
            for path, count in paths:
                calls[path.split(' → ')[-1]] += count
            if p == 16:
                gains.append(raw[0])
        if 10 in order:
            delays.append(tick_index)
            order.remove(10)
        assert order == [1, *([2, 3, 4, 5] if tick_index == 0 else [6, 7, 8, 9]), *range(11, 19)]
        f = row['frame']
        assert row['kick'] == (side if tick_index == 125 else 0.0)
        assert f['i'] == tick_index + 1
        assert row['last'] == (tick_index == 399)
        assert row['events'][-2][3][0] == f['u']
        assert abs(f['q'][2]-row['events'][-1][3][0]) < 1e-14
        frames.append([f['q'], env['v'].tolist(), f['u']])
    assert len(frames) == len(source)-1 == 400
    if side:
        assert frames[:125] == source[1:126] and frames[125] != source[126]
    else:
        assert frames == source[1:]
    errors = np.array(env['err']) * 1000
    assert np.isclose(f['peak']*1000, errors.max())
    assert calls['Tracker.act'] == 400
    assert calls['Tracker._simulate'] == 800
    assert calls['Tracker._cost'] == 800
    assert calls['Tracker._row'] == 445
    assert calls['Tracker._knot'] == 442
    if 'pyodide' in sys.modules:
        assert calls['g1_roll'] >= 1200
    summary = dict(firstFootHeight=feet,
                   worstAxisMm=float(errors.max()), endAxisMm=float(errors[-1].max()),
                   smallestPelvisHeight=float(min(row[0][2] for row in frames)),
                   shortUpdates=gains.count(0.3), delayCount=len(delays),
                   stops=sum(events.values()), calls={key:calls[key] for key in (
                       'Tracker.act','Tracker._simulate','Tracker._row','Tracker._knot',
                       'Tracker._cost','Body.step','Body.roll','riccati')})
    if 'pyodide' in sys.modules:
        summary['calls']['g1_roll'] = calls['g1_roll']
    return {'summary':summary, 'rows':frames}


# Use the complete source as an independent reference, then exercise the exact viewer adapter.
plain()
payload = {'example':measured(0.), 'lateral':measured(.15), 'traceUnchanged':True}
json.dumps(payload, allow_nan=False)
