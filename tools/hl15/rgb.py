"""Regenerate starts or run the external two-policy RGB comparison in private scratch."""
import argparse
import csv
import gzip
import zlib
import json
from pathlib import Path
import sys
import tempfile

import numpy as np

HERE = Path(__file__).resolve().parent
LAB = HERE.parents[1] / 'docs/lab/hl15'
sys.path[:0] = [str(HERE.parent / 'myjepa'), str(LAB)]
from starts import TASKS, checked, digest, pack, setup
from native_browser import prepare
checked(LAB / 'build_local_rgb_overlay.py', '151b4db00cd76c3f8799fc827999771e2947996cf03bbaa00e91bed3aab1ac1f')
import build_local_rgb_overlay as author

ROOT = 6318031787695314453156081849254190084
TRIALS = {
    'ref': ('pinned-reference', '6629865cf89790a5c9b1bf74840e84b3fa964a18b4e2194a1d74693fe9109a42'),
    'hl': ('rgb-heuristic', '3be9956026c7570883b0512f155ebc49492fb3a8f78de242fd02610bd1657e00'),
}

def seed(task, index):
    return (ROOT << 36) | ((index - 1) << 4) | (TASKS.index(task) << 1) | 1

def records(root):
    paired = {}
    for actor, (name, sha) in TRIALS.items():
        data = checked(root / 'data/original-quality' / (name + '.csv.gz'), sha)
        rows = csv.DictReader(gzip.decompress(data).decode().splitlines())
        for row in rows:
            s = int(row['seed'])
            i = ((s >> 4) & 0xffffffff) + 1
            t = row['task']
            assert 1 <= i <= 5000 and s == seed(t, i) and (t, i, actor) not in paired
            paired[t, i, actor] = row
    assert len(paired) == 50000
    assert all(r['success'] == 'True' for (t, i, a), r in paired.items() if a == 'hl')
    assert sum(r['success'] != 'True' for r in paired.values()) == 15
    return paired

def generate(source, output, pairs):
    """Only draw reset values. The model and its metadata already live in myjepa."""
    setup(source)
    from jointed.layout import sample
    output.mkdir(parents=True, exist_ok=True)
    hashes, misses = {}, {}
    for task in TASKS:
        blocks = []
        for i in range(1, 5001):
            init = sample(task, 'test', seed(task, i))
            blocks.append(pack(init))
        raw = b''.join(blocks)
        hashes[task] = digest(raw)
        with open(output / (task + '.bin'), 'wb') as out:
            with gzip.GzipFile(fileobj=out, filename='', mode='wb', mtime=0) as z:
                z.write(raw)
        misses[task] = [i for i in range(1, 5001) if pairs[task, i, 'ref']['success'] != 'True']
        print(task, len(blocks), hashes[task], misses[task], flush=True)
    (output / 'starts.js').write_text(f'export const root={ROOT}n;\n' +
        'export const hashes=' + json.dumps(hashes, indent=2) + ';\n' +
        'export const misses=' + json.dumps(misses, separators=(',', ':')) + ';\n')

def policies(source):
    data = checked(source / 'rgb/policy.py', author.UPSTREAM)
    strict = author.optimize_interpolation(data.decode()).encode()
    overlay = author.transform(data)
    assert digest(strict) == author.STRICT and digest(overlay) == author.RESULT
    for name, src in [('ref', strict), ('hl', overlay)]:
        env = dict(__name__='rgb.' + name, __package__='rgb')
        exec(compile(src, name + '.py', 'exec'), env)
        yield name, env['play']

def capture(task, i, actor, play, expected, scratch):
    from jointed.layout import sample
    from rgb.sim import run
    commands, shots, decisions, samples = [], [], [], []

    def drive(task):
        program, image = play(task), None
        while True:
            try:
                item = program.send(image)
            except StopIteration:
                return
            if not isinstance(item, str):
                commands.append(item)
            image = yield item

    def profile(frame, event, value):
        key = frame.f_code.co_name
        if event != 'return':
            return
        if key == 'present' and frame.f_globals.get('__name__') == 'rgb.vision':
            im, j = frame.f_locals['im'], frame.f_locals['i']
            y = np.linspace(-1, 1, 17) * (11 if j else 26) - 64
            v = 72 - 122 * (-.888 * y - 46.46) / (89.688 - .46 * y)
            lookup = im[v.astype(int), 94:98]
            samples.append([j, bool(value), digest(lookup.tobytes())])
        if frame.f_code.co_filename != actor + '.py':
            return
        if key in ('choose_yaws', 'assignment_margin', 'choose_lid'):
            decisions.append([key, value])

    def record(name, k, rgb):
        raw = rgb.tobytes()
        sha = digest(raw)
        shots.append([name, k, sha])
        # Lossless private check files. Chrome receives no reference pixels.
        path = scratch / (sha + '.z')
        if not path.exists():
            path.write_bytes(zlib.compress(raw, 1))

    init = sample(task, 'test', seed(task, i))
    sys.setprofile(profile)
    try:
        result = run(init, record=record, policy=drive)
    finally:
        sys.setprofile(None)
    raw = np.asarray(commands, dtype='<f8').tobytes()
    assert digest(raw) == result['actions']
    (scratch / f'{task}-{i}-{actor}.commands').write_bytes(raw)
    return dict(task=task, index=i, actor=actor, seed=str(seed(task, i)), shots=shots, decisions=decisions,
                votes=samples, commands=len(commands), ok=bool(result['ok']), errors=result['errors'],
                time=result['time'], actionHash=result['actions'], arms=result['arms'], lifted=result['lifted'],
                authorOK=expected['success'] == 'True', authorTime=float(expected['terminal_seconds']),
                authorHash=expected['actions_sha256'])

def native(source, output, pairs, indices):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work, (output / 'reference.jsonl').open('w') as log:
        work = Path(work)
        prepare(source, work)
        actors = list(policies(work))
        tests = [(task, i) for task in TASKS for i in range(1, 5001)
                 if i in indices or pairs[task, i, 'ref']['success'] != 'True']
        for task, i in tests:
            for actor, play in actors:
                result = capture(task, i, actor, play, pairs[task, i, actor], output)
                print(json.dumps(result, default=lambda s: s.item(), separators=(',', ':')), file=log, flush=True)
                print(task, i, actor, result['ok'], result['time'], 'published SHA',
                      result['actionHash'] == result['authorHash'], flush=True)

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('mode', choices=('starts', 'native'))
    cli.add_argument('myjepa', type=Path)
    cli.add_argument('hl15', type=Path)
    cli.add_argument('out', type=Path, help='Use a private temporary directory for native outputs')
    cli.add_argument('--indices', default='1,2,3,2500,5000')
    args = cli.parse_args()
    fn = generate if args.mode == 'starts' else native
    opts = {} if args.mode == 'starts' else dict(indices=set(map(int, args.indices.split(','))))
    fn(args.myjepa.resolve(), args.out.resolve(), records(args.hl15.resolve()), **opts)
