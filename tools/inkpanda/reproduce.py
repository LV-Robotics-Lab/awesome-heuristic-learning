"""Rebuild the paired run report in a new, private output directory."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

from archive import DOCS, HERE, unpack


def reproduce(archive, dest, ui):
    if not __debug__:
        raise RuntimeError('Keep Python assertions enabled')
    dest.mkdir(parents=True, exist_ok=False)
    work, generated = dest / 'work', dest / 'manifest'
    unpack(archive, work, generated)
    if (generated / 'archive.json').read_bytes() != (DOCS / 'archive.json').read_bytes():
        raise RuntimeError('Reviewed source manifest differs from the site')
    targets = json.loads((work / 'targets.json').read_text())
    selected = [g['seeds'][0] for g in targets.values()]
    rest = [s for g in targets.values() for s in g['seeds'][1:]]
    assert len(selected) == 12 and len(rest) == 128
    env = os.environ.copy()
    for prefix in ('OMP', 'OPENBLAS', 'MKL', 'BLIS', 'NUMEXPR'):
        env[prefix + '_NUM_THREADS'] = '1'
    env.update(VECLIB_MAXIMUM_THREADS='1', OPENCV_FOR_THREADS_NUM='1',
               PYTHONDONTWRITEBYTECODE='1')
    env.pop('PANDA_REV', None)
    env.pop('PYTHONOPTIMIZE', None)

    def run(script, *args):
        command = 'node' if script.endswith('.mjs') else sys.executable
        subprocess.run([command, str(HERE / script), *map(str, args)], env=env, check=True)

    def compare(path, seeds, revision=None):
        native, browser = path / 'native', path / 'browser'
        flags = []
        if revision:
            env['PANDA_REV'] = revision
            flags = ['--revision', revision]
        try:
            run('reference.py', work, native, *seeds, '--log', *flags)
            run('check.mjs', archive, native, browser, 'compare', *seeds)
            run('calls.mjs', archive, native, browser, *seeds)
            if not revision:
                run('check.mjs', archive, native, browser, 'full', *rest)
        finally:
            env.pop('PANDA_REV', None)
            (native / 'session.zip').unlink(missing_ok=True)

    compare(dest, selected)
    for revision in ('early', 'revised'):
        compare(dest / revision, (810701, 810704), revision)
    run('summarize.py', work, dest, '--out', dest / 'pairs.json')
    if ui:
        for mode in ('smoke', 'pair'):
            run('ui.mjs', archive, dest / 'ui', mode)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('zip', type=Path)
    p.add_argument('output', type=Path, help='New scratch directory outside the checkout')
    p.add_argument('--ui', action='store_true', help='Also test the integrated gallery')
    a = p.parse_args()
    reproduce(a.zip.resolve(strict=True), a.output.resolve(), a.ui)
