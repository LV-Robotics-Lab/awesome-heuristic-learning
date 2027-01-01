"""Get the two source revisions and the simulated robot inputs in a private folder."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[1] / 'docs' / 'lab' / 'novak101'
REPO = 'AidenNovak/so101-hl-sim2real'


def obtain(rev, name, digest, path):
    if not path.exists():
        failure = None
        for uri in (f'https://raw.githubusercontent.com/{REPO}/{rev}/{name}',
                    f'https://cdn.jsdelivr.net/gh/{REPO}@{rev}/{name}'):
            try:
                with urlopen(uri, timeout=40) as response:
                    data = response.read(32 << 20)
                if sha256(data).hexdigest() != digest:
                    raise ValueError(f'Unexpected digest for {name}')
                path.parent.mkdir(parents=True, exist_ok=True)
                with path.open('xb') as target:
                    target.write(data)
                break
            except (OSError, ValueError) as error:
                failure = error
        else:
            raise RuntimeError(f'Unable to verify {rev}/{name}') from failure
    if sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unexpected local file {path}. Choose a fresh directory.')
    print(f'{rev[:8]}  {name}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dest', type=Path)
    args = parser.parse_args()
    releases = json.loads((DOCS / 'pins.json').read_text())
    assets = json.loads((HERE / 'assets.json').read_text())
    for tag in ('v2', 'v1'):
        source = releases[tag]
        files = {**source['files'], **assets}
        for name, digest in files.items():
            if tag == 'v1' and name in assets and not name.startswith('model/'):
                continue
            obtain(source['revision'], name, digest, args.dest / tag / name)


if __name__ == '__main__':
    main()
