#!/usr/bin/env python3
"""Build the pinned native C++ controller interface on Linux or macOS."""
import argparse
import sys
import os
from pathlib import Path
import subprocess
import mujoco
from fetch import ASSETS,verify

def build(src):
    if mujoco.__version__!='3.16.0':
        raise RuntimeError('Use mujoco 3.16.0')
    for name,value in ASSETS['files'].items():
        verify((src/name).read_bytes(),value)
    lib=Path(mujoco.__file__).resolve().parent
    name='libmujoco.3.16.0.dylib' if sys.platform=='darwin' else 'libmujoco.so.3.16.0'
    flags='-std=c++17 -O3 -ffp-contract=off -fno-math-errno -fno-builtin-sin -fno-builtin-cos -fno-strict-aliasing -shared -fPIC -pthread'.split()
    for v in ['pace17','pace24']:
        subprocess.run([sys.executable,'fields.py',v],cwd=src,check=True)
        subprocess.run([os.environ.get('CXX','c++'),*flags,'-I'+v,'-I'+str(lib/'include'),
            'bindings.cpp',lib/name,'-Wl,-rpath,'+str(lib),'-o',v+'/walk.so'],cwd=src,check=True)
    subprocess.run([sys.executable,'-m','unittest','discover','-s','tests','-v'],cwd=src,check=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    build(parser.parse_args().source.resolve())
