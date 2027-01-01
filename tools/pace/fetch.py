#!/usr/bin/env python3
"""Retrieve the Pace headers, official binary, robot, course and display meshes."""
import argparse
import hashlib
import json
import pathlib
import urllib.request
import zipfile

P = pathlib.Path(__file__).resolve().parent
ASSETS = json.loads((P.parents[1]/'docs/lab/pace/pins.json').read_text())
GIT = 'https://raw.githubusercontent.com/sri299792458/perceptive-humanoid-locomotion/' + ASSETS['rev'] + '/'
BASE = 'https://leggedrobotics.github.io/watch-your-step/assets/sim/'
ENGINE = 'https://raw.githubusercontent.com/RPM-lab-UMN/perceptive-locomotion/' + ASSETS['rpm'] + '/assets/engine.zip'
BCC = 'https://registry.npmjs.org/browsercc/-/browsercc-0.1.1.tgz'

def verify(raw, sha):
    if hashlib.sha256(raw).hexdigest() != sha:
        raise ValueError(sha)

def pull(folder):
    for name,sha in ASSETS['files'].items():
        path = folder/name
        url = {'engine.zip':ENGINE,'bcc.tgz':BCC}.get(name, BASE+('scenes/' if name=='assets/course.xml' else '')+path.name if name.startswith('assets/') else GIT+name)
        if name == 'pace24.wasm':
            raw = zipfile.ZipFile(folder/'engine.zip').read(name)
        elif path.exists():
            raw = path.read_bytes()
        else:
            with urllib.request.urlopen(url, timeout=90) as res:
                raw = res.read()
        verify(raw,sha)
        if not path.exists():
            path.parent.mkdir(exist_ok=True,parents=True)
            path.write_bytes(raw)
        print(name, len(raw))

if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('destination',type=pathlib.Path)
    pull(parser.parse_args().destination.resolve())
