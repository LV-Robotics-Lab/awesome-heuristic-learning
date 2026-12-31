"""Package the verified Di Zhang programs plus the EnvPool camera scenes they use."""
import argparse
import ast
import csv
import gzip
import hashlib
import json
from pathlib import Path
import re
import struct
import xml.etree.ElementTree as ET

TASKS = {'Assembly': 0, 'Disassemble': 12, 'Basketball': 1, 'BinPicking': 2, 'BoxClose': 3,
         'PegInsertSide': 35, 'StickPush': 38, 'StickPull': 39, 'PickPlaceWall': 28, 'ShelfPlace': 45}
SHA = 'bfba8728e36c6d11a11ad30d0745a6d201a82c1a'
EP = '3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74'
BASE = 'quality_suite/runtimes/v3'
QUALITY = 'quality_latest'
SYNC = 'basketball_terminal_suite'

def sha(b):
    return hashlib.sha256(b).hexdigest()

def read(path):
    return json.loads(path.read_bytes())

def gather(project):
    refs = read(project / SYNC / 'FROZEN.json')['actor']
    latest = read(project / QUALITY / 'FROZEN.json')['runtime']['v3']
    assert latest == refs['reference']
    files = {}
    out = {}
    for phase in [BASE, QUALITY + '/overlay', SYNC + '/overlay']:
        for f in sorted((project / phase).glob('*')):
            if f.suffix not in ['.py', '.json']:
                continue
            rel = str(f.relative_to(project))
            files[rel] = f.read_bytes().decode()
            out[f.name] = rel
        if phase == BASE:
            continue
        hashes = {f: sha(files[p].encode()) for f, p in out.items()}
        expected = latest if phase.startswith(QUALITY) else refs['candidate']
        assert hashes == expected, (set(hashes) ^ set(expected), [k for k, v in hashes.items() if expected.get(k) != v])
        if expected == latest:
            quality = out.copy()
    scorer = (project / SYNC / 'terminal_eval.py').read_bytes()
    assert sha(scorer) == read(project / SYNC / 'FROZEN.json')['evaluator']
    return dict(source=files, quality=quality, timed=out, project=SHA, evaluator=scorer.decode())

def cohorts(project):
    for name, digest in [
        ('latest-quality-episodes/heuristic.csv.gz','393afbfd3894697bb37f6db254de0b1dbddaf471cb690aa1534313477b83410f'),
        ('basketball-terminal/reference.jsonl.gz','8eb915b0a4be065b047fb51fe81941ef170eee73dbeb2af61da73987f1ccb452'),
        ('basketball-terminal/candidate.jsonl.gz','5026103baee94ac1254820a582b1da7080c2ce3734ee7b89acadcbac6db77ace')
    ]:
        assert sha((project / 'data' / name).read_bytes()) == digest, name
    with gzip.open(project / 'data/latest-quality-episodes/heuristic.csv.gz', 'rt') as f:
        runs = list(csv.DictReader(f))
    seeds = {name: [int(x['seed']) for x in runs if x['task'] == name] for name in TASKS}
    common = seeds['Basketball']
    assert all(seq == common for seq in seeds.values()) and len(set(common)) == 500
    assert len(runs) == 5000 and sum(row['any'] == 'True' for row in runs) == 4994
    with gzip.open(project / 'data/basketball-terminal/candidate.jsonl.gz', 'rt') as f:
        synced = list(map(json.loads, f))
    with gzip.open(project / 'data/basketball-terminal/reference.jsonl.gz', 'rt') as f:
        reference = list(map(json.loads, f))
    second = [r['seed'] for r in synced]
    assert len(set(second)) == 500 and second == [r['seed'] for r in reference]
    return dict(quality=common, paired=second), runs, reference, synced

def published(runs, reference, synced):
    # This separate, human-facing key never enters the simulation worker.
    def encode(any_step, first, final):
        n = int(first or 0)
        assert (n > 0) == any_step and 0 <= n <= 500 and (any_step or not final)
        return n if final else -n
    table = {task: [] for task in TASKS}
    for r in runs:
        table[r['task']].append(encode(r['any'] == 'True', r['first'], r['last'] == 'True'))
    for group, records in [('timed', synced), ('paired', reference)]:
        table[group] = [encode(r['any'], r['first'], r['final']) for r in records]
    assert all(len(rows) == 500 for rows in table.values())
    out = ['// UI only. Extracted by prepare.py from Di Zhang’s released records at '+SHA+'.',
           '// abs(value) is the first success step. Positive means step 500 passed. Zero means no success.',
           'export const published={']
    for name, rows in table.items():
        out.append('  '+name+':[')
        for k in range(0, 500, 25):
            out.append('    '+','.join(map(str, rows[k:k+25]))+',')
        out.append('  ],')
    return '\n'.join(out + ['};', ''])


def tasks(code):
    definitions = code / 'envpool/mujoco/metaworld/tasks.h'
    blocks = re.findall(r'TaskDef\{(.*?)\n    \}', definitions.read_text(), re.S)
    assert len(blocks) == 50
    meta = {}
    for name, i in TASKS.items():
        seq = ast.literal_eval('[' + blocks[i].replace('{', '[').replace('}', ']') + ']')
        assert len(seq) == 11 and name.lower() == seq[0].split('-v3')[0].replace('-', '')
        meta[name] = dict(zip(('id', 'xml', 'low', 'high', 'hand', 'obj', 'goal', 'min', 'max', 'dim', 'radius'), seq))
    return meta

def package(meta, assets):
    selected = {}
    base = assets / 'sawyer_xyz'
    def visit(path):
        path = path.resolve()
        rel = str(path.relative_to(assets))
        if rel in selected:
            return
        selected[rel] = path.read_bytes()
        if path.suffix == '.xml':
            for tag in ET.fromstring(selected[rel]).iter():
                if 'file' in tag.attrib:
                    visit(base / tag.attrib['file'])
    for item in meta.values():
        visit(assets / item['xml'])
    head = json.dumps([[k, len(v)] for k, v in selected.items()], separators=(',', ':')).encode()
    raw = struct.pack('<I', len(head)) + head + b''.join(selected.values())
    return raw, {k: sha(v) for k, v in selected.items()}

def main(a):
    project, source, assets, folder = [Path(getattr(a, k)).resolve() for k in ('hl15', 'envpool', 'assets', 'out')]
    meta, bundle = tasks(source), gather(project)
    seeds, *records = cohorts(project)
    raw, manifest = package(meta, assets)
    folder.mkdir(parents=True, exist_ok=True)
    with open(folder / 'world.bin', 'wb') as file, gzip.GzipFile(filename='', fileobj=file, mode='wb', mtime=0) as stream:
        stream.write(raw)
    program = json.dumps(bundle, separators=(',', ':'), ensure_ascii=False).encode()
    (folder / 'published.js').write_text(published(*records))
    (folder / 'programs.json').write_bytes(program)
    (folder / 'settings.js').write_text(''.join(
        'export const ' + k + '=' + json.dumps(v, separators=(',', ':')) + ';\n'
        for k, v in [('spec', meta), ('starts', seeds), ('codeHash', sha(program)), ('worldHash', sha(raw)), ('commit', SHA)]))
    (folder / 'files.json').write_text(json.dumps(manifest, indent=2) + '\n')
    for name in ['LICENSE', 'THIRD_PARTY.md', 'licenses/EnvPool-Apache-2.0.txt', 'licenses/MetaWorld-MIT.txt']:
        (folder / name).parent.mkdir(exist_ok=True)
        (folder / name).write_bytes((project / name).read_bytes())
    print(len(manifest), 'scene assets,', len(raw), 'bytes unpacked')
    print(len(bundle['quality']), 'files in the ordinary runtime,', len(bundle['timed']), 'in the timed-release runtime')

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ('hl15', 'envpool', 'assets', 'out'):
        cli.add_argument(name, type=Path)
    main(cli.parse_args())
