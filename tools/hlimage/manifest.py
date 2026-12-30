"""Pin the original HL-ImageNet runtime. The demo fetches these bytes from GitHub."""
import argparse
from pathlib import Path
import hashlib
import json
import subprocess

REVISION = '64cf016273a511edf1b89a8620b2c9dc996c7b11'
TARGET = Path(__file__).resolve().parents[2] / 'docs' / 'lab' / 'hlimage'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    opts = parser.parse_args()
    git = ['git', '-C', str(opts.source)]
    assert subprocess.check_output([*git, 'rev-parse', 'HEAD'], text=True).strip() == REVISION
    paths = subprocess.check_output([*git, 'ls-files', 'hlinet'], text=True).splitlines()
    subprocess.run([*git, 'diff', '--quiet', 'HEAD', '--', 'hlinet'], check=True)
    files = {}
    for path in paths:
        if path.split('/')[1] in {'agent', 'eval', 'proof', 'algebra'} or path.endswith('.gitkeep'):
            continue
        data = (opts.source / path).read_bytes()
        files[path] = hashlib.sha256(data).hexdigest()
    assert len(files) == 41
    TARGET.mkdir(exist_ok=True)
    (TARGET / 'source.json').write_text(json.dumps(dict(revision=REVISION, files=files), indent=2) + '\n')


if __name__ == '__main__':
    main()
