"""Keep the official Pyodide wheels and their bundled license texts intact."""
import argparse
import hashlib
import json
from pathlib import Path
import urllib.request

from manifest import TARGET

BASE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-directory', type=Path, help='optional local wheel cache')
    options = parser.parse_args()
    lock = json.loads((TARGET.parent / 'pybot/python/pyodide-lock.json').read_bytes())
    packages = lock['packages']
    names = set()

    def visit(package):
        if package in names:
            return
        names.add(package)
        for dep in packages[package]['depends']:
            if package == 'networkx' and dep == 'matplotlib':
                continue  # Only used when plotting graphs.
            visit(dep.replace('_', '-'))

    visit('scikit-image')
    visit('opencv-python')
    visit('scikit-learn')  # Cheng’s 999-byte tabletop policy uses DBSCAN.
    dest = TARGET / 'wheels'
    dest.mkdir(parents=True, exist_ok=True)
    for name in sorted(names):
        wheel = packages[name]
        filename = wheel['file_name']
        if options.from_directory:
            data = (options.from_directory / filename).read_bytes()
        else:
            with urllib.request.urlopen(BASE + filename, timeout=90) as response:
                data = response.read()
        if hashlib.sha256(data).hexdigest() != wheel['sha256']:
            raise ValueError(filename)
        print(name, len(data))
        (dest / filename).write_bytes(data)


if __name__ == '__main__':
    main()
