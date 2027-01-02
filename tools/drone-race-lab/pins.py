"""Pin official sources for browser verification and a local preview.
Run from the gallery root with the upstream checkout as the first argument.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

repo = 'heartxuxuxu/heuristic-learning-drone-racing-lab'
sha = 'c2acbd0d91960fc562a42e9ff39ddfb78eb89bbc'
deps = ['src/sim.js', 'src/geometry.js', 'src/planner.js', 'learning/layout.js', 'tracks/alpha.json', 'experiments/race1/sprint.json']
deps += ['src/vision/' + name + '.js' for name in ('camera', 'lens', 'pixels', 'policy', 'record', 'route', 'rules')]
args = argparse.ArgumentParser()
args.add_argument('source', type=Path)
args.add_argument('--cache', action='store_true')
args.add_argument('--update', action='store_true')
opt = args.parse_args()
pins = Path('docs/lab/drone-race-lab/pins.js')
if opt.update:
    def git(*cmd):
        return subprocess.check_output(['git', '-C', str(opt.source), *cmd]).decode().strip()
    assert git('rev-parse', 'HEAD') == sha
    assert not git('diff', 'HEAD', '--', *deps)
digests = {name: hashlib.sha256((opt.source / name).read_bytes()).hexdigest() for name in deps}
text = f"export const repo='{repo}',sha='{sha}';\nexport const files=" + json.dumps(digests, indent=2) + ';\n'
if opt.update:
    pins.write_text(text)
else:
    assert text == pins.read_text(), 'File fingerprint mismatch'
if opt.cache:
    for path in deps:
        dest = Path('docs/media/sources/fisheye') / path
        dest.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(opt.source / path, dest)
print('Checked', len(deps), 'source files')
