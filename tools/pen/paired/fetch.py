"""Download public, digest-pinned source files to a new private test folder.
Nothing is imported or executed here. Existing files must already match.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import URLError
from pins import PINS, verify

PUBLISHED = {
    'unitree': ('Trinkle23897/beating-neural-nets', 'bbf62bc062c414a93d293769867ca0a9adfae2ae', 'unitree/'),
    'conan': ('conanmathnotes/pen-spin-lab', '191941b9ecc132bc718a45fd7312597b56931762', ''),
    'noesis': ('nightwhite/noesis', '691b2eed4d5553798826ca21edefc5e112f3462a', ''),
}
ALTERNATE = 'e474aa969ba603e232554e2f2ac97b1f5824fb5d'


def download(repo, commit, path, expected):
    urls = [f'https://raw.githubusercontent.com/{repo}/{commit}/{path}',
            f'https://cdn.jsdelivr.net/gh/{repo}@{commit}/{path}']
    # The Git blobs at both Unitree revisions contain a 132 B LFS pointer.
    if path == 'unitree/scene.npz':
        urls.insert(0, f'https://media.githubusercontent.com/media/{repo}/{commit}/{path}')
    for url in urls:
        try:
            with urlopen(Request(url), timeout=60) as response:
                data = response.read(10_000_000)
            if sha256(data).hexdigest() == expected:
                return data
        except (URLError, TimeoutError):
            continue
    raise ValueError(f'Cannot verify {repo}@{commit}/{path}. Supply a local checkout including LFS content.')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--also-check-alternate', action='store_true',
                        help='check all four Unitree files against the revision in the regular pen demo')
    args = parser.parse_args()
    for name, (repo, commit, prefix) in PUBLISHED.items():
        folder = args.root / name
        for rel, sha in PINS[name].items():
            f = folder / rel
            if not f.exists():
                f.parent.mkdir(parents=True, exist_ok=True)
                data = download(repo, commit, prefix+rel, sha)
                f.write_bytes(data)
            if args.also_check_alternate and name == 'unitree':
                assert download(repo, ALTERNATE, prefix+rel, sha) == f.read_bytes()
        verify(name, folder)
        print(f'{name} {commit} · {len(PINS[name])} files')


if __name__ == '__main__':
    main()
