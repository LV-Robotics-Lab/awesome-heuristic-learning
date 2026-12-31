"""Check the frozen Go2 release, provision the original tests, or rebuild the score index."""
import argparse
import ast
from collections import Counter
from hashlib import sha256
import gzip
import json
from pathlib import Path
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[2] / 'docs/lab/go2/gerald'
PIN = json.loads((HERE / 'frozen.json').read_text())
TESTS = ['main', 'push', 'topple', 'sensor_dead', 'sensor_blink', 'slip', 'official2', 'official5']
TARGETS = [(1000,1000),(491,500),(188,200),(198,200),(200,200),(229,300),(100,100),(100,100)]
KEYS = ('seed','passed','walked','reasons','start_time_s','forward_m','max_sideways_m','max_yaw_deg',
        'moved_after_stop_m','torque_ratio','speed_ratio','max_tilt_deg','safety_delay_s',
        'max_body_speed_after_mps','torque_peak_time_s','first_failure_time_s')
PY_FILES = ['zou4.py','zou4_en.py','run.py','exam/go2.py','exam/kao.py','exam/kao2.py',
            'exam/kao3.py','exam/fang3.py']


def digest(data):
    return sha256(data).hexdigest()


def read(path, expected):
    data = path.read_bytes()
    if digest(data) != expected:
        raise ValueError(f'Unexpected SHA-256 at {path}')
    return data


def raw(project, path):
    d = project['directory']+'/' if not (project is PIN['unitree'] and path == 'LICENSE') else ''
    url = 'https://raw.githubusercontent.com/{repository}/{revision}/'.format(**project)+d+path
    for attempt in range(3):
        try:
            with urlopen(url, timeout=40) as stream:
                data = stream.read()
            break
        except OSError:
            if attempt == 2:
                raise
    if digest(data) != project['files'][path]:
        raise ValueError(f'Unexpected SHA-256 at {url}')
    return data


def provision(work, source):
    """Populate a fresh working directory. Never edit a supplied checkout."""
    if source and (source.resolve() == work.resolve() or source.resolve() in work.resolve().parents):
        raise ValueError('Choose a scratch directory outside the source tree')
    for project, root in [(PIN,work), (PIN['menagerie'], work/'exam/moxing'),
                          (PIN['unitree'], work/'third_party/unitree_mujoco/unitree_robots/go2')]:
        for key, expected in project['files'].items():
            path = root/key
            if not path.exists():
                data = read(source/key, expected) if project is PIN and source else raw(project,key)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
            read(path, expected)


def code(path):
    tree = ast.parse(path.read_text())
    for n in ast.walk(tree):
        if isinstance(n, (ast.Module, ast.FunctionDef, ast.ClassDef)) and ast.get_docstring(n) is not None:
            n.body = n.body[1:]
    return ast.dump(tree)


def archive(root):
    data = {'columns':KEYS,'exam':{},'check':json.loads(read(root/'expected.json',PIN['files']['expected.json']))}
    for test, target in zip(TESTS, TARGETS):
        path = f'results/exam4/zou4_{test}.jsonl'
        rows = [json.loads(line) for line in read(root/path, PIN['files'][path]).splitlines()]
        summary = (sum(row['passed'] for row in rows),len(rows))
        reasons = Counter(reason for row in rows for reason in row['reasons'])
        assert summary == target
        first = rows[0]['seed']
        assert [row['seed'] for row in rows] == list(range(first, first+len(rows)))
        print(test, str(summary[0])+'/'+str(summary[1]), first, dict(reasons))
        data['exam'][test] = [[row.get(k) for k in KEYS] for row in rows]
    return json.dumps(data,separators=(',',':'),allow_nan=False).encode()


def pinned():
    assets = {p: digest((PUBLIC/p).read_bytes()) for p in ('bridge.py','observe.py','unitree.xml','exam.bin')}
    assets['../go2.xml'] = PIN['menagerie']['files']['go2.xml']
    files = {k: PIN['files'][k] for k in PY_FILES}
    for name, expected in files.items():
        read(PUBLIC/'source'/(name+'.txt'),expected)
    read(PUBLIC/'source/LICENSE.txt',PIN['files']['LICENSE'])
    read(PUBLIC/'UNITREE-LICENSE.txt',PIN['unitree']['files']['LICENSE'])
    read(PUBLIC/'unitree.xml', PIN['unitree']['files']['go2.xml'])
    if (PUBLIC.parent/'go2.xml').exists():
        read(PUBLIC.parent/'go2.xml', PIN['menagerie']['files']['go2.xml'])
        read(PUBLIC.parent/'UNITREE-LICENSE.txt', PIN['menagerie']['files']['LICENSE'])
        # Check that both models really do share every display mesh.
        shared = json.loads((HERE.parent/'visuals.json').read_text())['files']
        for filename, expected in PIN['menagerie']['files'].items():
            assert shared[filename] == expected
            if filename.startswith('assets/'):
                assert PIN['unitree']['files'][filename] == expected
        parts = json.loads((PUBLIC.parent/'parts.json').read_text())
        assert digest(gzip.decompress((PUBLIC.parent/'parts.bin').read_bytes())) == parts['sha256']
    return 'export const pin='+json.dumps(dict(rev=PIN['revision'],files=files,assets=assets),indent=2)+';\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('work', type=Path, help='Scratch directory for the native exam')
    parser.add_argument('--source', type=Path, help='Optional local walk/ source cache')
    parser.add_argument('--write', action='store_true', help='Refresh scores and integrity manifest')
    parser.add_argument('--scores-only', action='store_true', help='Use local --source, skip native assets')
    a = parser.parse_args()
    root = a.source if a.scores_only else a.work
    if a.scores_only:
        if not a.source:
            parser.error('Supply --source for --scores-only')
    else:
        provision(a.work,a.source)
    assert code(root/'zou4.py') == code(root/'zou4_en.py')
    scores = archive(root)
    packed, pin = PUBLIC/'exam.bin', PUBLIC/'pin.js'
    if a.write:
        packed.write_bytes(gzip.compress(scores,mtime=0))
        pin.write_text(pinned())
    else:
        assert gzip.decompress(packed.read_bytes()) == scores and pin.read_text() == pinned()
    print('Original code and all 2,600 published rows checked.')


if __name__ == '__main__':
    main()
