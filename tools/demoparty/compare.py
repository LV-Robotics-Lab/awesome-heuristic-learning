"""Compare independently recorded native and browser measurements."""
from pathlib import Path
import json
import sys
import numpy as np


def read(path):
    rows = {}
    for line in Path(path).read_text().splitlines():
        r = json.loads(line)
        key = (r['task'], r['layout'])
        if key in rows:
            raise ValueError('Duplicate test ' + str(key))
        rows[key] = r
    return rows


def compare(original, port, native_dir, web_dir):
    native, browser = read(original), read(port)
    if native.keys() != browser.keys() or not native:
        raise ValueError('Missing pair')
    rows = []
    for (task, layout), a in native.items():
        b = browser[task, layout]
        r = b['result']
        stem = task + '-' + layout
        ref = np.load(Path(native_dir) / (stem + '.npy'), allow_pickle=False)
        test = np.fromfile(Path(web_dir) / (stem + '.f64'), dtype='<f8').reshape(-1, 14)
        assert ref.shape == (a['steps'], 14) and test.shape == (r['cycles'], 14)
        n = min(len(ref), len(test))
        delta = np.abs(ref[:n] - test[:n])
        assert np.isfinite(delta).all()
        rotary = np.delete(delta, [6, 13], axis=1)
        fingers = delta[:, [6, 13]]
        rows.append(dict(
            task=task, layout=layout, native=a['passed'], browser=r['ok'],
            cycles=[len(ref), len(test)], images=[a['frames'], r['frames']],
            retries=[a['retries'], r['retries']], camera_ticks_equal=a['requests'] == b['requests'],
            phase_ticks_equal=a['phases'] == b['phases'],
            phase_order_equal=[x[1] for x in a['phases']] == [x[1] for x in b['phases']],
            compared_ticks=n, max_rad=float(rotary.max()), max_finger_m=float(fingers.max()),
            browser_lines=sum(b['counts'].values()), browser_call_paths=b['paths'], msaa=b['msaa']))
    summary = dict(cases=len(rows), native_passes=sum(x['native'] for x in rows),
                   browser_passes=sum(x['browser'] for x in rows),
                   verdict_matches=sum(x['native'] == x['browser'] for x in rows),
                   cycles_equal=sum(x['cycles'][0] == x['cycles'][1] for x in rows),
                   images_equal=sum(x['images'][0] == x['images'][1] for x in rows),
                   camera_ticks_equal=sum(x['camera_ticks_equal'] for x in rows),
                   phase_ticks_equal=sum(x['phase_ticks_equal'] for x in rows),
                   phase_order_equal=sum(x['phase_order_equal'] for x in rows),
                   browser_images=sum(x['images'][1] for x in rows),
                   browser_cycles=sum(x['cycles'][1] for x in rows),
                   browser_lines=sum(x['browser_lines'] for x in rows))
    return dict(summary=summary, pairs=rows)


if __name__ == '__main__':
    print(json.dumps(compare(*sys.argv[1:]), indent=2))
