"""Shared source identities and paired trial selection for the three Fetch tasks."""
import csv
from hashlib import sha256
from importlib import metadata
from pathlib import Path

COMMIT = '1eee18e784b768a96a762386da5f245502f4fa72'
VERSIONS = {'gymnasium': '1.4.0', 'gymnasium-robotics': '1.4.3', 'mujoco': '4.2.0', 'numpy': '2.3.5'}
FILES = {
    'arm.py': '29b009e23dad9ef2038ed0be2847d1dad6a86afc123419a99d13aea46f30ac0e',
    'scores.csv': 'bc0db5aef9a2e0e3ebaeae4934f6299a042b8c34aaeecb8d0c5d0b7367d3b226',
    'single.csv': 'ae84e6f3f715129c1eb225b657e0dd39ea8ef7d0dc74fb6fd238f1a36e4e83a4',
}
# task -> environment, XML basename, first seed, number of starts, versions
TASKS = {
    'slide': ('FetchSlide-v4', 'slide', 60000, 512, (1, 8)),
    'push': ('FetchPush-v4', 'push', 20000, 128, (0, 1, 3)),
    'pick': ('FetchPickAndPlace-v4', 'pick_and_place', 20000, 128, (0, 1)),
}
DEST = Path(__file__).resolve().parents[2] / 'docs/lab/fetch'


def digest(blob):
    return sha256(blob).hexdigest()


def verify(checkout):
    for name, version in VERSIONS.items():
        if metadata.version(name) != version:
            raise ValueError(f'Expected {name} {version}')
    src = Path(checkout).resolve() / 'extensions/fetch'
    for name, sha in FILES.items():
        if digest((src / name).read_bytes()) != sha:
            raise ValueError(f'Source mismatch in {name}')
    return src


def reference(src):
    with (src / 'scores.csv').open(newline='') as f:
        rows = list(csv.DictReader(f))
    index = {(r['task'], int(r['version']), int(r['seed'])): r for r in rows}
    expected = {(task, version, seed)
                for task, (name, xml, start, count, versions) in TASKS.items()
                for version in versions for seed in range(start, start + count)}
    if len(rows) != 1664 or set(index) != expected:
        raise ValueError('Expected 1,664 trials')
    for (task, version, seed), r in index.items():
        name, _, _, _, versions = TASKS[task]
        if r['env'] != name or r['start'] != index[task, versions[0], seed]['start']:
            raise ValueError('Unpaired starts')
    with (src / 'single.csv').open(newline='') as f:
        subset = list(csv.DictReader(f))
    if len(subset) != len({r['seed'] for r in subset}) or len(subset) != 52:
        raise ValueError('Invalid 52-start subset')
    for r in subset:
        paired = index['slide', 8, int(r['seed'])]
        if (r['start'], r['paired_final'], r['paired_distance']) != (
                paired['start'], paired['final'], paired['distance']):
            raise ValueError('Single-shot comparison does not match the main panel')
    return index
